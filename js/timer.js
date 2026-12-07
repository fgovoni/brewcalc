// Assistente de extração: contagem regressiva, beep, vibração e tela acesa.
//
// O estado do timer (passo atual, âncora de tempo, contexto de áudio) vive só aqui.
// O timer marca o tempo por timestamp e não por soma de ticks: setInterval atrasa
// quando a aba perde o foco, e num preparo de 3 minutos o desvio seria visível.

import { formatTime, parseTimeToSeconds } from './formato.js';

// ---------- Timer de preparo ----------
let timerSteps = [];

let timerInterval = null;

let timerElapsed = 0;

// Instante (Date.now) correspondente a timerElapsed = 0. O tempo decorrido é sempre
// DERIVADO do relógio, nunca contado somando ticks: setInterval acumula deriva e é
// estrangulado pelo Android/iOS em segundo plano, o que atrasava o preparo inteiro.
let timerAnchor = null;

let timerAudioCtx = null;

// Os bipes também existem como <audio>, um elemento por tom. O oscilador do Web Audio
// sozinho não pede audio focus ao Android, e os navegadores de celular restringiram
// esse som: ele saía mudo no aparelho enquanto a vibração continuava funcionando, em
// Chrome e Samsung Internet, com o mesmo celular tocando vídeo normalmente. Um elemento
// de mídia pede o foco como qualquer app de música.
const tons = new Map();

// Os três tons do timer: passo, tique da contagem e largada.
const TONS = [[880, 0.5], [600, 0.15], [1046, 0.35]];

let countdownInterval = null;

let isCountingDown = false;

// Número que a contagem regressiva está mostrando (3, 2, 1); o modo foco lê daqui
let contagem = 0;

let wakeLock = null;

// Envoltória do bipe, a mesma nos dois caminhos: sobe de quase nada até o pico em
// 20 ms e decai de volta até o fim. Exponencial dos dois lados, porque é assim que o
// exponentialRampToValueAtTime do oscilador sempre soou.
const ATAQUE = 0.02;
const PICO = 0.3;
const SILENCIO = 0.0001;

function amplitudeEm(t, duration) {
    if (t < ATAQUE) return SILENCIO * Math.pow(PICO / SILENCIO, t / ATAQUE);
    return PICO * Math.pow(SILENCIO / PICO, (t - ATAQUE) / (duration - ATAQUE));
}

// Monta o WAV do tom em memória e devolve como data URI. É data URI, e não arquivo,
// porque o app não ganha recurso externo nem entrada nova na lista offline do sw.js.
function wavDoTom(freq, duration) {
    const taxa = 22050;
    const amostras = Math.floor(taxa * duration);
    const buf = new ArrayBuffer(44 + amostras * 2);
    const dv = new DataView(buf);
    const texto = (pos, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(pos + i, s.charCodeAt(i)); };
    texto(0, 'RIFF');
    dv.setUint32(4, 36 + amostras * 2, true);
    texto(8, 'WAVE');
    texto(12, 'fmt ');
    dv.setUint32(16, 16, true);      // tamanho do bloco fmt
    dv.setUint16(20, 1, true);       // PCM
    dv.setUint16(22, 1, true);       // mono
    dv.setUint32(24, taxa, true);
    dv.setUint32(28, taxa * 2, true); // bytes por segundo
    dv.setUint16(32, 2, true);       // bytes por amostra
    dv.setUint16(34, 16, true);      // bits por amostra
    texto(36, 'data');
    dv.setUint32(40, amostras * 2, true);
    for (let i = 0; i < amostras; i++) {
        const t = i / taxa;
        const v = amplitudeEm(t, duration) * Math.sin(2 * Math.PI * freq * t);
        dv.setInt16(44 + i * 2, Math.round(v * 32767), true);
    }
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'data:audio/wav;base64,' + btoa(bin);
}

function tomDe(freq, duration) {
    const chave = `${freq}:${duration}`;
    if (!tons.has(chave)) {
        const el = new Audio(wavDoTom(freq, duration));
        el.preload = 'auto';
        tons.set(chave, el);
    }
    return tons.get(chave);
}

// Android só libera um <audio> para tocar sozinho depois de um play() dentro de um
// gesto. Os bipes saem de um setInterval, então o destravamento tem que acontecer
// aqui, em silêncio, enquanto ainda estamos dentro do toque.
function destravarTons() {
    for (const [freq, duration] of TONS) {
        try {
            const el = tomDe(freq, duration);
            if (el.dataset.destravado) continue;
            const volume = el.volume;
            el.volume = 0;
            const voltar = () => { el.pause(); el.currentTime = 0; el.volume = volume; };
            const p = el.play();
            if (p && p.then) p.then(() => { el.dataset.destravado = '1'; voltar(); }, voltar);
            else { el.dataset.destravado = '1'; voltar(); }
        } catch (e) { /* o navegador recusou o destravamento — o oscilador cobre */ }
    }
}

// Android e iOS entregam o AudioContext suspenso: sem um resume() dentro
// de um gesto do usuário, os beeps ficam mudos (a vibração ainda funciona).
function ensureAudioReady() {
    try {
        if (!timerAudioCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            timerAudioCtx = new Ctx();
            // Buffer mudo de 1 sample: destrava a saída de áudio no celular
            const src = timerAudioCtx.createBufferSource();
            src.buffer = timerAudioCtx.createBuffer(1, 1, 22050);
            src.connect(timerAudioCtx.destination);
            src.start(0);
        }
        if (timerAudioCtx.state === 'suspended') timerAudioCtx.resume();
    } catch (e) { /* Web Audio indisponível neste navegador — ignora */ }
    destravarTons();
}

function tocarPeloOscilador(freq, duration) {
    try {
        ensureAudioReady();
        if (!timerAudioCtx) throw new Error('sem Web Audio');
        const osc = timerAudioCtx.createOscillator();
        const gain = timerAudioCtx.createGain();
        osc.frequency.value = freq;
        osc.connect(gain);
        gain.connect(timerAudioCtx.destination);
        const now = timerAudioCtx.currentTime;
        gain.gain.setValueAtTime(SILENCIO, now);
        gain.gain.exponentialRampToValueAtTime(PICO, now + ATAQUE);
        gain.gain.exponentialRampToValueAtTime(SILENCIO, now + duration);
        osc.start(now);
        osc.stop(now + duration + 0.05);
    } catch (e) { /* Web Audio indisponível neste navegador — ignora */ }
}

// Tenta primeiro o elemento de mídia, que é o caminho que o celular deixa soar, e só
// cai no oscilador se o navegador recusar o play().
function tocarTom(freq, duration) {
    try {
        const el = tomDe(freq, duration);
        el.currentTime = 0;
        const p = el.play();
        if (p && p.catch) p.catch(() => tocarPeloOscilador(freq, duration));
        return;
    } catch (e) { /* sem elemento de mídia neste navegador — cai no oscilador */ }
    tocarPeloOscilador(freq, duration);
}

function playBeep(freq, duration, vibratePattern) {
    tocarTom(freq, duration);
    if (navigator.vibrate && vibratePattern) navigator.vibrate(vibratePattern);
}

function playTimerBeep() {
    playBeep(880, 0.5, [200, 100, 200]);
}

function playCountdownTick() {
    playBeep(600, 0.15, [80]);
}

function playCountdownGo() {
    playBeep(1046, 0.35, [200]);
}

// ---------- Wake Lock (mantém a tela ligada durante o timer) ----------
async function requestWakeLock() {
    try {
        if ('wakeLock' in navigator) {
            wakeLock = await navigator.wakeLock.request('screen');
            wakeLock.addEventListener('release', () => { wakeLock = null; });
        }
    } catch (e) { /* Wake Lock indisponível ou negado pelo navegador — ignora */ }
}

function releaseWakeLock() {
    if (wakeLock) {
        wakeLock.release().catch(() => {});
        wakeLock = null;
    }
}

function initTimerForSteps(steps) {
    timerSteps = steps.map(s => ({ ...s, seconds: parseTimeToSeconds(s.time) }));
    document.getElementById('timer-panel').classList.remove('hidden');
    resetTimer();
}

// O botão Iniciar/Pausar existe duas vezes: no painel e no modo foco. Os dois
// mostram sempre o mesmo estado.
function botoesIniciar() {
    return ['timer-start-btn', 'foco-start-btn']
        .map(id => document.getElementById(id))
        .filter(Boolean);
}

function marcarBotoes(texto, desabilitado) {
    botoesIniciar().forEach(b => {
        if (texto !== undefined) b.textContent = texto;
        if (desabilitado !== undefined) b.disabled = desabilitado;
    });
}

// Passo em andamento: o último cujo horário já chegou. Antes de iniciar, o primeiro.
function indicePassoAtual() {
    let idx = -1;
    timerSteps.forEach((s, i) => { if (s.seconds <= timerElapsed) idx = i; });
    return idx;
}

// ---------- Modo foco ----------
// Tela cheia com só o que importa com a chaleira na mão: o passo atual em letra
// grande (quanto despejar e o alvo na balança), quanto falta para o próximo e qual
// é ele. Lê o mesmo estado do painel e é redesenhado no mesmo tique, então os dois
// nunca discordam.
function focoAberto() {
    const el = document.getElementById('foco-overlay');
    return !!el && !el.classList.contains('hidden');
}

function renderFoco() {
    if (!focoAberto() || timerSteps.length === 0) return;
    const $ = id => document.getElementById(id);
    const idx = Math.max(0, indicePassoAtual());
    const passo = timerSteps[idx];
    const proximo = timerSteps[idx + 1];
    const ultimo = timerSteps[timerSteps.length - 1];

    $('foco-etapa').textContent = `Passo ${idx + 1} de ${timerSteps.length}`;
    if (passo.pour !== undefined) {
        // label e hint já chegam em HTML seguro (receitas.js escapa o texto do usuário)
        $('foco-titulo').innerHTML = passo.label;
        $('foco-principal').textContent = `${passo.pour}g`;
        $('foco-alvo').textContent = `até ${passo.target}g na balança`;
        $('foco-dica').innerHTML = passo.hint || '';
    } else {
        $('foco-titulo').textContent = 'Agora';
        $('foco-principal').textContent = '';
        $('foco-alvo').textContent = '';
        $('foco-dica').innerHTML = passo.desc;
    }

    const relogio = $('foco-relogio');
    const legenda = $('foco-relogio-legenda');
    const barra = $('foco-progresso');
    if (isCountingDown) {
        relogio.textContent = String(contagem);
        legenda.textContent = 'prepare-se';
        barra.style.width = '0%';
    } else if (proximo) {
        relogio.textContent = formatTime(proximo.seconds - timerElapsed);
        if (timerInterval) legenda.textContent = 'para o próximo passo';
        else legenda.textContent = timerElapsed === 0 ? 'toque em Iniciar' : 'pausado';
        const duracao = Math.max(1, proximo.seconds - passo.seconds);
        const feito = Math.min(1, Math.max(0, (timerElapsed - passo.seconds) / duracao));
        barra.style.width = `${Math.round(feito * 100)}%`;
    } else {
        relogio.textContent = formatTime(timerElapsed);
        legenda.textContent = 'último passo';
        barra.style.width = '100%';
    }

    $('foco-total').textContent = `${formatTime(timerElapsed)} de ${ultimo.time}`;
    if (proximo) {
        const resumo = proximo.pour !== undefined
            ? `${proximo.label} · ${proximo.pour}g até ${proximo.target}g`
            : proximo.desc;
        $('foco-proximo').innerHTML = `<span>Depois, em ${proximo.time}:</span> ${resumo}`;
    } else {
        $('foco-proximo').innerHTML = '<span>Fim do preparo.</span> Depois de provar, conte como ficou.';
    }
}

let focoAnterior = null;

function abrirFoco() {
    if (timerSteps.length === 0) return;
    focoAnterior = document.activeElement;
    document.getElementById('foco-overlay').classList.remove('hidden');
    document.body.classList.add('sem-rolagem');
    document.addEventListener('keydown', onFocoKeydown);
    renderFoco();
    const btn = document.getElementById('foco-start-btn');
    if (btn) btn.focus();
    // Já aberto com o preparo rodando, a tela precisa ficar acesa do mesmo jeito
    if (timerInterval) requestWakeLock();
}

function fecharFoco() {
    const el = document.getElementById('foco-overlay');
    if (!el || el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    document.body.classList.remove('sem-rolagem');
    document.removeEventListener('keydown', onFocoKeydown);
    if (focoAnterior && focoAnterior.focus) focoAnterior.focus();
    focoAnterior = null;
}

// Esc sai; espaço inicia ou pausa, como num player
function onFocoKeydown(e) {
    if (e.key === 'Escape') { e.preventDefault(); fecharFoco(); return; }
    if (e.key === ' ' && document.activeElement && document.activeElement.tagName !== 'BUTTON') {
        e.preventDefault();
        toggleTimer();
    }
}

function updateTimerHighlight() {
    const activeIdx = indicePassoAtual();
    document.querySelectorAll('.step-timed').forEach(el => {
        const idx = parseInt(el.dataset.stepIndex);
        el.classList.toggle('step-active', idx === activeIdx);
    });
    const hintEl = document.getElementById('timer-next-hint');
    if (!hintEl) return;
    const next = timerSteps.find(s => s.seconds > timerElapsed);
    if (timerInterval === null && timerElapsed === 0) {
        hintEl.textContent = 'Toque em Iniciar para começar';
    } else if (next) {
        hintEl.textContent = `Próximo passo em ${formatTime(next.seconds - timerElapsed)}`;
    } else {
        hintEl.textContent = 'Última etapa — bom café!';
    }
    renderFoco();
}

function updateTimerDisplay() {
    document.getElementById('timer-display').textContent = formatTime(timerElapsed);
    updateTimerHighlight();
}

function tickTimer() {
    if (timerAnchor === null) return;
    const anterior = timerElapsed;
    timerElapsed = Math.max(0, Math.floor((Date.now() - timerAnchor) / 1000));
    if (timerElapsed !== anterior) {
        // Beepa por TODO passo cruzado desde o tick anterior, não só pelo que casa
        // exatamente com o segundo atual: com a aba em segundo plano um tick perdido
        // fazia aquele aviso sumir para sempre. Um beep só, mesmo cruzando vários.
        const cruzouPasso = timerSteps.some((s, i) =>
            i > 0 && s.seconds > anterior && s.seconds <= timerElapsed
        );
        if (cruzouPasso) playTimerBeep();
        updateTimerDisplay();
    }
}

function startTimer() {
    if (timerInterval || timerSteps.length === 0 || isCountingDown) return;
    ensureAudioReady(); // ainda dentro do clique — é aqui que o celular libera o áudio
    isCountingDown = true;
    const displayEl = document.getElementById('timer-display');
    const hintEl = document.getElementById('timer-next-hint');
    marcarBotoes(undefined, true);
    contagem = 3;
    if (displayEl) displayEl.textContent = String(contagem);
    if (hintEl) hintEl.textContent = 'Prepare-se...';
    renderFoco();
    playCountdownTick();
    countdownInterval = setInterval(() => {
        contagem--;
        if (contagem > 0) {
            if (displayEl) displayEl.textContent = String(contagem);
            renderFoco();
            playCountdownTick();
        } else {
            clearInterval(countdownInterval);
            countdownInterval = null;
            isCountingDown = false;
            marcarBotoes('Pausar', false);
            if (displayEl) displayEl.textContent = formatTime(timerElapsed);
            playCountdownGo();
            requestWakeLock();
            // Âncora recuada pelo tempo já decorrido, para o "Continuar" retomar
            // exatamente de onde parou
            timerAnchor = Date.now() - timerElapsed * 1000;
            timerInterval = setInterval(tickTimer, 250);
            updateTimerHighlight();
        }
    }, 1000);
}

function pauseTimer() {
    tickTimer(); // congela no tempo real do instante da pausa
    clearInterval(timerInterval);
    timerInterval = null;
    timerAnchor = null;
    releaseWakeLock();
    marcarBotoes('Continuar');
    renderFoco();
}

function toggleTimer() {
    if (timerInterval) { pauseTimer(); return; }
    if (isCountingDown) return;
    startTimer();
}

function resetTimer() {
    clearInterval(timerInterval);
    clearInterval(countdownInterval);
    timerInterval = null;
    countdownInterval = null;
    isCountingDown = false;
    timerElapsed = 0;
    timerAnchor = null;
    releaseWakeLock();
    marcarBotoes('Iniciar', false);
    const displayEl = document.getElementById('timer-display');
    if (displayEl) displayEl.textContent = '0:00';
    document.querySelectorAll('.step-timed').forEach(el => el.classList.remove('step-active'));
    updateTimerHighlight();
}

document.addEventListener('visibilitychange', () => {
    // Reconquista o wake lock e o áudio se o app voltar a ficar visível
    // com o timer rodando — o Android suspende os dois em segundo plano
    if (document.visibilityState === 'visible' && timerInterval) {
        requestWakeLock();
        ensureAudioReady();
        // Ressincroniza na hora: enquanto a aba esteve escondida o navegador pode
        // ter congelado os ticks, mas o café continuou extraindo
        tickTimer();
    }
});

// Encerra o preparo em andamento: esconde a receita já calculada e zera o timer.
// Mora aqui, e não no app, porque quem sabe o que é um preparo em curso é este
// módulo — e assim o construtor de receitas pode cancelar um preparo sem depender
// do app.js.
function clearRecipe() {
    document.getElementById('recipe-container').classList.add('hidden');
    fecharFoco();
    resetTimer();
}

export {
    initTimerForSteps, toggleTimer, resetTimer, ensureAudioReady, clearRecipe, wavDoTom,
    abrirFoco, fecharFoco,
};
