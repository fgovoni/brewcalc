// Entrada do BrewCalc: liga os controles da tela aos módulos e inicializa.
//
// Este arquivo é a única parte que conhece o HTML por inteiro. Os módulos que ele
// importa não se conhecem entre si mais do que o necessário — quando um precisava
// avisar o app de uma mudança (salvar receita customizada), a dependência foi
// invertida com um callback em vez de virar import circular.

import { qrcode } from './qr.js';
import {
    escapeHtml, clicksToGrindLevel, formatTime, parseTimeToSeconds,
    formatRatio, clampToInput, formatDateBR, dataPorExtenso, numeroValido, textoValido,
} from './formato.js';
import { VERSAO, DATA, MUDANCAS_URL, versaoNoTexto } from './versao.js';
import {
    passosComBypass, posicaoAdaptada, construtorNaPosicao,
    getDefaultClicks, getRecipeTemp, getDefaultTemp,
    buildCustomRecipeObject, temMeta, normalizeCustomRecipe,
} from './receitas.js';
import { KASUYA_BALANCE, deviceData } from './receitas-dados.js';
import {
    toBase64Url, buildRecipeShareUrl, decodeRecipeFromParam,
    generateRecipeQR, roundRectPath, qrDrawSize, drawQRCodeOnCanvas,
} from './compartilhar.js';
import {
    initTimerForSteps, toggleTimer, resetTimer, ensureAudioReady, clearRecipe, abrirFoco, fecharFoco,
} from './timer.js';
import { SINTOMAS, ESCOAMENTOS, SEM_ESCOAMENTO, diagnosticar } from './diagnostico.js';
import {
    MOEDORES, REFERENCIA, FONTE as FONTE_MOEDORES, micronsEm, formatarRegulagem,
    unidadesDoC2, c2DasUnidades, lerRegulagem, regulagemCurta,
} from './moedores.js';
import {
    registrarRedesenho, customRecipes, loadCustomRecipes, openRecipeBuilder,
    closeRecipeBuilder, addCustomStepRow, onCustomClicksInput, cancelCustomRecipeBuilder,
    saveCustomRecipe, editCustomRecipe, deleteCustomRecipe, getCurrentCustomRawData,
    guardarReceitaImportada,
} from './receitas-custom.js';
import {
    getActiveClicks, getActiveTemp, getActiveRatio, getCurrentRecipe, getBrewSummary,
    razaoFoiTocada, marcarRazaoTocada,
    getActivePosicao, posicaoFoiTocada, marcarPosicaoTocada,
    moedorEscolhido, moedorAlvo, textoCliques,
} from './estado.js';
import { ratingLabels, buildRatingSliders, onRatingInput, getRatings } from './avaliacao.js';
import { drawRadarChart, generateShareImage, downloadShareImage, shareImage } from './cartao.js';
import { toggleTheme, syncThemeToggleIcon } from './tema.js';
import { iniciarDrive, sincronizarDrive, avisarMudancaLocal, acaoDrive } from './drive.js';








// O − e o + andam um passo do moedor da pessoa: um clique no C3, uma marca no JX.
// O valor guardado continua em cliques do C2, a unidade das receitas.
function adjustClicks(amount) {
    const input = document.getElementById('clicks-input');
    const current = parseFloat(input.value);
    const base = isNaN(current) ? 18 : current;
    const alvo = moedorAlvo();
    if (alvo) {
        const m = MOEDORES[alvo];
        const u = Math.min(m.max, Math.max(m.min, unidadesDoC2(base, alvo) + amount));
        input.value = clampToInput(input, c2DasUnidades(u, alvo));
    } else {
        input.value = clampToInput(input, Math.round(base) + amount);
    }
    onClicksInput();
}

// Digitado no campo do moedor da pessoa ("15", "2.1.0"): vale assim que for uma
// regulagem que o moedor tem; enquanto não for, não mexe no valor guardado
function onClicksMoedorInput() {
    const alvo = moedorAlvo();
    if (!alvo) return;
    const u = lerRegulagem(alvo, document.getElementById('clicks-moedor').value);
    if (u === null) return;
    const input = document.getElementById('clicks-input');
    input.value = clampToInput(input, c2DasUnidades(u, alvo));
    onClicksInput(false);
}

function adjustTemp(amount) {
    const input = document.getElementById('temp-input');
    const current = parseInt(input.value);
    input.value = clampToInput(input, (isNaN(current) ? 92 : current) + amount);
    saveSettings();
}

function onClicksInput(redesenharCampo = true) {
    document.getElementById('grind-derived').textContent = `(${clicksToGrindLevel(document.getElementById('clicks-input').value)})`;
    atualizarConversao(redesenharCampo);
    saveSettings();
}

// ---------- Seu moedor ----------
// O app é público: ninguém é presumido dono de um C2. A lista começa sem escolha,
// e o C2 é só mais uma opção. Escolhido outro moedor, o campo de cliques passa a
// mostrar e ajustar no moedor da pessoa; por baixo, #clicks-input segue em C2.
function popularMoedores() {
    const select = document.getElementById('moedor-alvo');
    const opcoes = ['<option value="">Escolha o seu</option>'];
    Object.entries(MOEDORES).forEach(([id, m]) => opcoes.push(`<option value="${id}">${m.nome}</option>`));
    select.innerHTML = opcoes.join('');
}

// Deixa o campo de cliques no moedor escolhido: rótulo, qual dos dois campos
// aparece e o valor dele. `redesenharCampo` é false enquanto a pessoa digita no
// campo do moedor, para não reescrever o que ela está digitando.
function atualizarConversao(redesenharCampo = true) {
    const nota = document.getElementById('moedor-equivalente');
    const c2 = document.getElementById('clicks-input');
    const campo = document.getElementById('clicks-moedor');
    const escolhido = moedorEscolhido();
    const alvo = moedorAlvo();

    const m = MOEDORES[alvo || REFERENCIA];
    document.getElementById('clicks-label').textContent = `${m.rotulo} (${m.curto})`;
    c2.classList.toggle('hidden', !!alvo);
    campo.classList.toggle('hidden', !alvo);

    if (!alvo) {
        // De volta ao C2, o campo visível é o próprio valor guardado: sem casas
        const v = parseFloat(c2.value);
        if (!isNaN(v) && v !== Math.round(v)) c2.value = Math.round(v);
        nota.classList.toggle('hidden', escolhido === REFERENCIA);
        nota.textContent = escolhido ? '' :
            `As receitas contam cliques no ${MOEDORES[REFERENCIA].nome}. Escolha o seu moedor e os cliques passam a ser os dele.`;
        return;
    }

    const u = unidadesDoC2(c2.value, alvo);
    if (redesenharCampo) campo.value = regulagemCurta(alvo, u);
    campo.setAttribute('aria-label', `${m.rotulo} no ${m.nome}`);
    const microns = Math.round(micronsEm(alvo, u));
    const equivalenteC2 = Math.round(parseFloat(c2.value));
    nota.classList.remove('hidden');
    nota.innerHTML = `${escapeHtml(formatarRegulagem(alvo, u))} no ${escapeHtml(m.nome)} ≈ ${microns} µm, ` +
        `o mesmo que ${equivalenteC2} cliques no ${MOEDORES[REFERENCIA].nome} das receitas. ` +
        `Aproximado: comece por aí e ajuste no paladar. <a href="${FONTE_MOEDORES}" target="_blank" rel="noopener">Fonte</a>`;
}

function trocarMoedor() {
    // O valor já digitado na aba Avaliação estava no moedor anterior
    document.getElementById('review-clicks').value = '';
    atualizarConversao();
    saveSettings();
}

// A aba Avaliação também fala no moedor da pessoa: o campo guarda a regulagem dele
// ("15", "2.1.0"), e o nível de moagem sai do equivalente em C2.
function cliquesC2DaAvaliacao() {
    const val = document.getElementById('review-clicks').value;
    const alvo = moedorAlvo();
    if (!alvo) { const n = parseFloat(val); return isNaN(n) ? null : n; }
    const u = lerRegulagem(alvo, val);
    return u === null ? null : c2DasUnidades(u, alvo);
}

function onReviewClicksInput() {
    const c2 = cliquesC2DaAvaliacao();
    if (c2 === null) return;
    document.getElementById('review-grind').value = clicksToGrindLevel(c2);
}

function adjustReviewClicks(amount) {
    const input = document.getElementById('review-clicks');
    const alvo = moedorAlvo();
    if (alvo) {
        const m = MOEDORES[alvo];
        const atual = lerRegulagem(alvo, input.value);
        const base = atual === null ? unidadesDoC2(document.getElementById('clicks-input').value, alvo) : atual;
        input.value = regulagemCurta(alvo, Math.min(m.max, Math.max(m.min, base + amount)));
    } else {
        const current = parseInt(input.value);
        input.value = clampToInput(input, (isNaN(current) ? 18 : current) + amount);
    }
    onReviewClicksInput();
}
























function populateRecipeSelect(deviceKey, selectRecipeKey) {
    const recipeSelect = document.getElementById('recipe');
    recipeSelect.innerHTML = '';
    const recipes = deviceData[deviceKey].recipes;
    Object.keys(recipes).forEach(key => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = recipes[key].label;
        recipeSelect.appendChild(opt);
    });
    customRecipes.filter(r => r.device === deviceKey).forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = `⭐ ${r.name}`;
        recipeSelect.appendChild(opt);
    });
    const createOpt = document.createElement('option');
    createOpt.value = '__custom_new__';
    createOpt.textContent = '➕ Criar minha receita';
    recipeSelect.appendChild(createOpt);

    const customMatch = customRecipes.some(r => r.id === selectRecipeKey);
    if (selectRecipeKey && (recipes[selectRecipeKey] || customMatch)) {
        recipeSelect.value = selectRecipeKey;
    }
}

function onRecipeSelectChange() {
    const val = document.getElementById('recipe').value;
    if (val === '__custom_new__') {
        openRecipeBuilder();
        return;
    }
    closeRecipeBuilder();
    update('recipe');
}

function onDeviceChange() {
    populateRecipeSelect(document.getElementById('device').value);
    closeRecipeBuilder();
    update('device');
}

function adjust(field, amount) {
    const input = document.getElementById(field);
    const current = parseFloat(input.value);
    input.value = Math.max(0, (isNaN(current) ? 0 : current) + amount);
    update(field);
}

function adjustRatio(amount) {
    const input = document.getElementById('ratio-input');
    const current = parseFloat(input.value);
    // Passo de 0,5 preservando o decimal — arredondar para inteiro tornava
    // impossível representar proporções oficiais como 1:16.7 ou 1:15.8
    input.value = formatRatio(clampToInput(input, (isNaN(current) ? 15 : current) + amount));
    marcarRazaoTocada(true);
    update('ratio');
}




function saveSettings() {
    try {
        localStorage.setItem('brewcalc-settings', JSON.stringify({
            device: document.getElementById('device').value,
            recipe: document.getElementById('recipe').value,
            roast: document.getElementById('roast').value,
            ratio: document.getElementById('ratio-input').value,
            clicks: document.getElementById('clicks-input').value,
            temp: document.getElementById('temp-input').value,
            water: document.getElementById('water').value,
            coffee: document.getElementById('coffee').value,
            balance: document.getElementById('balance-slider').value,
            strength: document.getElementById('strength-slider').value,
            camara: document.getElementById('camara-input').value,
            posicao: document.getElementById('posicao').value,
            posicaoTocada: posicaoFoiTocada(),
            ratioTouched: razaoFoiTocada(),
            moedor: moedorEscolhido()
        }));
    } catch (e) { /* localStorage indisponível (ex: modo privado) — ignora silenciosamente */ }
    avisarMudancaLocal();
}

function loadSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem('brewcalc-settings'));
        if (!saved) { populateRecipeSelect('v60'); return; }
        if (saved.device) document.getElementById('device').value = saved.device;
        populateRecipeSelect(document.getElementById('device').value, saved.recipe);
        if (saved.roast) document.getElementById('roast').value = saved.roast;
        if (saved.ratio) document.getElementById('ratio-input').value = saved.ratio;
        if (saved.clicks) document.getElementById('clicks-input').value = saved.clicks;
        if (saved.temp) document.getElementById('temp-input').value = saved.temp;
        if (saved.water) document.getElementById('water').value = saved.water;
        if (saved.coffee) document.getElementById('coffee').value = saved.coffee;
        if (saved.balance) document.getElementById('balance-slider').value = saved.balance;
        if (saved.strength) document.getElementById('strength-slider').value = saved.strength;
        if (saved.camara) document.getElementById('camara-input').value = saved.camara;
        if (saved.posicao) document.getElementById('posicao').value = saved.posicao;
        document.getElementById('moedor-alvo').value = MOEDORES[saved.moedor] ? saved.moedor : '';
        marcarPosicaoTocada(saved.posicaoTocada);
        marcarRazaoTocada(saved.ratioTouched);
    } catch (e) {
        populateRecipeSelect('v60');
    }
}

function updateSliders() {
    const balSlider = document.getElementById('balance-slider');
    const strSlider = document.getElementById('strength-slider');

    document.getElementById('balance-label').innerText = balanceTexts[balSlider.value - 1];
    document.getElementById('strength-label').innerText = strengthTexts[strSlider.value - 1];

    balSlider.style.setProperty('--value', ((balSlider.value - 1) / 4) * 100 + '%');
    strSlider.style.setProperty('--value', ((strSlider.value - 1) / 3) * 100 + '%');

    saveSettings();
}

const balanceTexts = ["Muito Doce", "Mais Doce", "Equilibrado", "Mais Ácido", "Muito Ácido"];
const strengthTexts = ["Baixa (1 Despejo)", "Média-Baixa (2 Despejos)", "Padrão (3 Despejos)", "Alta (4 Despejos)"];

// ---------- Proporção ----------
function onRatioInput() {
    marcarRazaoTocada(true);
    update('ratio');
}

// Trava nos limites só quando o campo perde o foco / é confirmado, para não
// atrapalhar quem está digitando "1" antes de chegar em "16.7"
function onRatioCommit() {
    const input = document.getElementById('ratio-input');
    const val = parseFloat(input.value);
    if (isNaN(val)) return;
    input.value = formatRatio(clampToInput(input, val));
    update('ratio');
}

function restoreOfficialRatio() {
    const recipe = getCurrentRecipe();
    if (!recipe) return;
    document.getElementById('ratio-input').value = formatRatio(recipe.ratio);
    marcarRazaoTocada(false);
    update('ratio');
}

// Mostra a proporção oficial da receita sempre que a ativa divergir dela,
// funcionando ao mesmo tempo como referência visível e botão de restaurar
function updateOfficialRatioButton(recipe) {
    const btn = document.getElementById('ratio-official-btn');
    const oficial = formatRatio(recipe.ratio);
    const ativa = formatRatio(getActiveRatio(recipe));
    const diverge = oficial !== ativa;
    btn.classList.toggle('hidden', !diverge);
    if (diverge) {
        btn.textContent = `oficial 1:${oficial}`;
        btn.setAttribute('aria-label', `Restaurar a proporção oficial da receita, 1 para ${oficial}`);
    }
}

// Deixa visível a dose em que o autor especificou a receita, para o usuário ver
// o número original enquanto escala para o próprio volume
function updateRefDoseLine(recipe, roast) {
    const el = document.getElementById('recipe-ref-dose');
    const partes = [];
    if (recipe.refDose) {
        partes.push(`Dose original: <b>${recipe.refDose.coffee}g / ${recipe.refDose.water}ml</b> (1:${formatRatio(recipe.ratio)})`);
    }
    const temp = getRecipeTemp(recipe, roast);
    if (temp.adjusted) {
        partes.push(`temperatura ajustada pelo app para esta torra`);
    } else if (temp.label.includes('–')) {
        partes.push(`faixa de temperatura da receita: <b>${temp.label}</b>`);
    }
    const posicao = getActivePosicao(recipe);
    if (posicaoAdaptada(recipe, posicao)) {
        partes.push(`posição ${posicao} adaptada pelo app`);
    }
    el.innerHTML = partes.join(' · ');
    el.classList.toggle('hidden', partes.length === 0);
}

// Capacidade da câmara só existe para aparelho marcado como camaraLimitada; nos
// demais (e com o campo vazio ou inválido) não há limite e não há bypass.
function capacidadeDaCamara() {
    if (!deviceData[document.getElementById('device').value].camaraLimitada) return null;
    const v = parseInt(document.getElementById('camara-input').value);
    return v > 0 ? v : null;
}

function adjustCamara(amount) {
    const input = document.getElementById('camara-input');
    const current = parseInt(input.value);
    input.value = clampToInput(input, (isNaN(current) ? 180 : current) + amount);
    update('camara');
}

// O seletor só existe para receita que registra a posição do autor. Enquanto o
// usuário não escolher, ele mostra a do autor; divergindo, o botão ao lado traz a
// oficial de volta, como o da proporção.
function updatePosicao(recipe) {
    const campo = document.getElementById('posicao-campo');
    campo.classList.toggle('hidden', !recipe.posicao);
    if (!recipe.posicao) return;
    const select = document.getElementById('posicao');
    if (!posicaoFoiTocada()) select.value = recipe.posicao;
    const btn = document.getElementById('posicao-oficial-btn');
    const diverge = getActivePosicao(recipe) !== recipe.posicao;
    btn.classList.toggle('hidden', !diverge);
    if (diverge) {
        btn.textContent = `oficial: ${recipe.posicao}`;
        btn.setAttribute('aria-label', `Voltar para a posição oficial da receita, ${recipe.posicao}`);
    }
}

function restaurarPosicaoOficial() {
    marcarPosicaoTocada(false);
    update('posicao');
}

// Diz antes de calcular quanto vai virar bypass, para ninguém ser surpreendido no
// último passo do timer
function updateCamara() {
    const limitada = !!deviceData[document.getElementById('device').value].camaraLimitada;
    document.getElementById('camara-campo').classList.toggle('hidden', !limitada);
    if (!limitada) return;
    const cap = capacidadeDaCamara();
    const agua = Math.round(parseFloat(document.getElementById('water').value) || 0);
    document.getElementById('camara-aviso').textContent = cap && agua > cap
        ? `${cap}ml na câmara e ${agua - cap}ml de bypass: água quente direto na xícara, depois de prensar.`
        : 'Se a água passar disso, o excedente vira bypass, direto na xícara depois de prensar.';
}

function update(source) {
    if (document.getElementById('recipe').value === '__custom_new__') return;
    clearRecipe();

    const recipe = getCurrentRecipe();
    if (!recipe) return;
    const roast = document.getElementById('roast').value;
    const coffeeInput = document.getElementById('coffee');
    const waterInput = document.getElementById('water');
    const ratioInput = document.getElementById('ratio-input');
    const clicksInput = document.getElementById('clicks-input');
    const tempInput = document.getElementById('temp-input');

    document.getElementById('custom-recipe-actions').classList.toggle('hidden', !recipe.isCustom);

    // Evita valores negativos digitados manualmente no campo
    if (parseFloat(coffeeInput.value) < 0) coffeeInput.value = 0;
    if (parseFloat(waterInput.value) < 0) waterInput.value = 0;

    if (source === 'device' || source === 'recipe') {
        // A proporção ajustada pelo usuário sobrevive à troca de aparelho/receita —
        // antes era descartada em silêncio. O botão "oficial" ao lado restaura.
        if (!razaoFoiTocada()) ratioInput.value = formatRatio(recipe.ratio);
        // A água sai da proporção ATIVA, não de recipe.ratio: usar as duas fontes
        // fazia a receita saltar de 500ml para 510ml ao primeiro clique no café.
        const activeRatio = getActiveRatio(recipe);
        const coffeeVal = parseFloat(coffeeInput.value) || 0;
        waterInput.value = Math.round(coffeeVal * activeRatio);
    } else if (source === 'coffee' || source === 'ratio') {
        const activeRatio = getActiveRatio(recipe);
        const coffeeVal = parseFloat(coffeeInput.value) || 0;
        waterInput.value = Math.round(coffeeVal * activeRatio);
    } else if (source === 'water') {
        const activeRatio = getActiveRatio(recipe);
        const waterVal = parseFloat(waterInput.value) || 0;
        coffeeInput.value = (waterVal / activeRatio).toFixed(1);
    }
    // 'roast' e 'load': não mexem em proporção/água/café, só atualizam os textos abaixo

    // Cliques e temperatura voltam para a sugestão da receita ao trocar aparelho/receita/torra;
    // se o usuário digitou um valor próprio, ele fica intocado nos demais casos.
    if (source === 'device' || source === 'recipe' || source === 'roast') {
        clicksInput.value = getDefaultClicks(recipe, roast);
        tempInput.value = getDefaultTemp(recipe, roast);
    }
    // O sufixo "estimado" existia nos dados (clicksEstimated) mas nunca chegava à
    // tela: o app mostrava palpite e medição com a mesma cara
    const estimado = recipe.clicksEstimated ? ' estimado' : '';
    document.getElementById('grind-derived').textContent = `(${clicksToGrindLevel(clicksInput.value)}${estimado})`;
    atualizarConversao();

    const activeRatio = getActiveRatio(recipe);

    document.getElementById('ratio-text').innerText = `Proporção: 1:${formatRatio(activeRatio)}`;
    document.getElementById('recipe-note').innerText = recipe.note;
    // Antes da linha da dose: é ela que diz se a posição foi adaptada, e lê o seletor
    updatePosicao(recipe);
    updateRefDoseLine(recipe, roast);
    updateOfficialRatioButton(recipe);
    updateCamara();

    const kasuyaPanel = document.getElementById('kasuya-controls');
    if (recipe.hasKasuyaControls) {
        kasuyaPanel.classList.remove('hidden');
        updateSliders();
    } else {
        kasuyaPanel.classList.add('hidden');
    }

    saveSettings();
}




// Destrava no primeiro toque em qualquer lugar, antes mesmo de iniciar o timer
document.addEventListener('pointerdown', ensureAudioReady, { once: true, capture: true });
















function generateRecipe() {
    const recipe = getCurrentRecipe();
    const coffee = parseFloat(document.getElementById('coffee').value);
    const water = parseFloat(document.getElementById('water').value);
    const stepsContainer = document.getElementById('steps');
    const errorEl = document.getElementById('form-error');

    if (!recipe) {
        errorEl.textContent = 'Selecione uma receita antes de calcular.';
        errorEl.classList.remove('hidden');
        document.getElementById('recipe-container').classList.add('hidden');
        return;
    }

    if (!coffee || !water || coffee <= 0 || water <= 0) {
        errorEl.textContent = 'Informe valores de café e água maiores que zero.';
        errorEl.classList.remove('hidden');
        document.getElementById('recipe-container').classList.add('hidden');
        return;
    }
    errorEl.classList.add('hidden');

    stepsContainer.innerHTML = '';
    document.getElementById('recipe-container').classList.remove('hidden');

    const activeClicks = document.getElementById('clicks-input').value;
    const activeGrindLevel = clicksToGrindLevel(activeClicks);
    const activeTemp = document.getElementById('temp-input').value;
    const summaryEl = document.createElement('div');
    summaryEl.className = 'step';
    summaryEl.style.borderLeftColor = '#6b7280';
    summaryEl.innerHTML = `
        <div class="step-time">⚙️</div>
        <div class="step-desc">${escapeHtml(textoCliques(activeClicks))} <b>(${activeGrindLevel})</b> · ${activeTemp}°C</div>
    `;
    stepsContainer.appendChild(summaryEl);

    // buildSteps devolve DESCRITORES (alvos acumulados); renderRecipeSteps (dentro de
    // passosComBypass) faz o arredondamento num lugar só, garantindo que os despejos
    // somem o alvo final. A água passada a buildSteps é a da câmara quando há bypass.
    // Na AeroPress, a posição escolhida decide entre os passos do autor e a adaptação.
    const construtor = construtorNaPosicao(recipe, getActivePosicao(recipe));
    let montar;
    if (recipe.hasKasuyaControls) {
        const balVal = parseInt(document.getElementById('balance-slider').value);
        const strVal = parseInt(document.getElementById('strength-slider').value);
        montar = agua => construtor.call(recipe, coffee, agua, balVal, strVal);
    } else {
        montar = agua => construtor.call(recipe, coffee, agua);
    }
    const steps = passosComBypass(montar, coffee, water, capacidadeDaCamara());

    steps.forEach((s, i) => {
        const el = document.createElement('div');
        el.className = 'step step-timed';
        el.dataset.stepIndex = i;
        el.innerHTML = `
            <div class="step-time">${s.time}</div>
            <div class="step-desc">${s.desc}</div>
        `;
        stepsContainer.appendChild(el);
    });

    initTimerForSteps(steps);
    iniciarDiagnostico(steps);
}

// ---------- Diagnóstico do sabor ----------
// Mora dentro do cartão da receita: some junto com ela quando algo muda, e volta
// zerado a cada cálculo. A lógica (o que fazer com azedo + rápido) está toda no
// diagnostico.js; aqui só se lê a tela, desenha e aplica o ajuste escolhido.
const diag = { sintoma: null, escoamento: null, ajustes: [], aplicado: '' };

function iniciarDiagnostico(steps) {
    const ultimo = steps.length ? steps[steps.length - 1].time : '—';
    document.getElementById('diag-previsto').textContent = ultimo;
    diag.sintoma = null;
    diag.escoamento = null;
    diag.ajustes = [];
    diag.aplicado = '';
    renderDiagnostico();
}

function chipHtml(acao, valor, rotulo, detalhe, ativo) {
    const sub = detalhe ? `<span>${detalhe}</span>` : '';
    return `<button type="button" class="chip${ativo ? ' ativo' : ''}" data-acao="${acao}" data-valor="${valor}" aria-pressed="${ativo}">${rotulo}${sub}</button>`;
}

function semEscoamento() {
    return SEM_ESCOAMENTO.includes(document.getElementById('device').value);
}

function renderDiagnostico() {
    document.getElementById('diag-sintomas').innerHTML = Object.entries(SINTOMAS)
        .map(([k, v]) => chipHtml('diagSintoma', k, v.rotulo, v.detalhe, diag.sintoma === k))
        .join('');
    document.getElementById('diag-escoamentos').innerHTML = Object.entries(ESCOAMENTOS)
        .map(([k, rotulo]) => chipHtml('diagEscoamento', k, rotulo, '', diag.escoamento === k))
        .join('');
    document.getElementById('diag-escoamento-bloco')
        .classList.toggle('hidden', !diag.sintoma || semEscoamento());

    const resultado = document.getElementById('diag-resultado');
    const pronto = diag.sintoma && (diag.escoamento || semEscoamento());
    if (!pronto) {
        diag.ajustes = [];
        resultado.innerHTML = diag.aplicado ? `<p class="diag-aplicado" role="status">${diag.aplicado}</p>` : '';
        resultado.classList.toggle('hidden', !diag.aplicado);
        return;
    }
    diag.aplicado = '';

    const recipe = getCurrentRecipe();
    const atual = {
        cliques: parseFloat(document.getElementById('clicks-input').value),
        temp: parseInt(document.getElementById('temp-input').value),
        // A proporção como aparece na tela: 16.7, não 16.666…
        razao: parseFloat(formatRatio(getActiveRatio(recipe))),
    };
    const kasuya = recipe.hasKasuyaControls ? {
        balanco: parseInt(document.getElementById('balance-slider').value),
        forca: parseInt(document.getElementById('strength-slider').value),
    } : null;
    const r = diagnosticar(diag.sintoma, diag.escoamento || 'no_tempo', atual, kasuya);
    diag.ajustes = r.ajustes;

    // Em outro moedor, o ajuste de moagem é dito e aplicado em passos dele. Num
    // moedor de passo largo (Skerton) a sugestão em C2 pode nem mudar de entalhe:
    // aí vale um passo dele, na mesma direção.
    const alvo = moedorAlvo();
    if (alvo) diag.ajustes.forEach(a => {
        if (a.campo !== 'cliques') return;
        const m = MOEDORES[alvo];
        const de = unidadesDoC2(a.de, alvo);
        let para = unidadesDoC2(a.para, alvo);
        if (para === de) para = Math.min(m.max, Math.max(m.min, de + Math.sign(a.para - a.de)));
        if (para === de) return;
        a.para = c2DasUnidades(para, alvo);
        const fino = para < de;
        const sufixo = m.formato === 'cliques' ? ' cliques' : '';
        const valor = u => m.formato === 'entalhe' ? `entalhe ${u}` : regulagemCurta(alvo, u);
        a.texto = `${fino ? 'Moa mais fino' : 'Moa mais grosso'}: de ${valor(de)} para ${valor(para)}${sufixo} no ${m.curto}`;
    });
    const ajustes = r.ajustes.map((a, i) => `
        <div class="diag-ajuste${i === 0 ? ' recomendado' : ''}">
            <div>
                <span class="diag-tag">${i === 0 ? 'Mude isto' : 'Se não resolver'}</span>
                <b>${a.texto}</b>
                <small>${a.motivo}</small>
            </div>
            <button type="button" class="copy-btn" data-acao="diagAplicar" data-indice="${i}">Aplicar</button>
        </div>`).join('');
    const vazio = r.ajustes.length ? '' :
        '<p class="diag-dica">Os campos já estão no limite para este ajuste.</p>';
    const dica = r.dica ? `<p class="diag-dica">💡 ${r.dica}</p>` : '';
    resultado.innerHTML = `<p class="diag-causa"><b>O que aconteceu:</b> ${r.causa}</p>${ajustes}${vazio}${dica}`;
    resultado.classList.remove('hidden');
}

function escolherSintoma(el) {
    const v = el.dataset.valor;
    diag.sintoma = diag.sintoma === v ? null : v;
    diag.aplicado = '';
    renderDiagnostico();
}

function escolherEscoamento(el) {
    const v = el.dataset.valor;
    diag.escoamento = diag.escoamento === v ? null : v;
    renderDiagnostico();
}

// Põe o número sugerido no campo certo, pelo mesmo caminho que um toque no − ou
// no + percorreria, e recalcula a receita para ele já ver os despejos novos.
function aplicarAjuste(el) {
    const a = diag.ajustes[parseInt(el.dataset.indice)];
    if (!a) return;
    const $ = id => document.getElementById(id);
    switch (a.campo) {
        case 'cliques':
            $('clicks-input').value = a.para;
            onClicksInput();
            break;
        case 'temp':
            $('temp-input').value = a.para;
            saveSettings();
            break;
        case 'razao':
            // "Mais café na mesma água": a água fica, o café acompanha a proporção
            $('ratio-input').value = formatRatio(a.para);
            marcarRazaoTocada(true);
            update('water');
            break;
        case 'balanco':
            $('balance-slider').value = a.para;
            updateSliders();
            break;
        case 'forca':
            $('strength-slider').value = a.para;
            updateSliders();
            break;
    }
    generateRecipe();
    const dose = a.campo === 'razao' ? ` Agora são ${$('coffee').value}g de café para ${$('water').value}ml.` : '';
    diag.aplicado = `✓ Aplicado — ${a.texto}.${dose} A receita acima já foi refeita: prepare, prove e, se precisar, volte aqui.`;
    renderDiagnostico();
}

function copyRecipe() {
    const recipe = getCurrentRecipe();
    if (!recipe) return;
    const btn = document.querySelector('[aria-label="Copiar receita"]');
    const stepsContainer = document.getElementById('steps');
    const lines = Array.from(stepsContainer.children).map(el => {
        const time = el.querySelector('.step-time').innerText;
        const desc = el.querySelector('.step-desc').innerText;
        return `${time}  ${desc}`;
    });
    const text = `BrewCalc — ${recipe.label}\n${lines.join('\n')}`;

    // Antes, sem clipboard API ou com a promessa rejeitada o botão não fazia
    // absolutamente nada — o usuário não tinha como saber que falhou
    const feedback = msg => {
        if (!btn) return;
        const original = btn.dataset.rotulo || btn.textContent;
        btn.dataset.rotulo = original;
        btn.textContent = msg;
        setTimeout(() => { btn.textContent = btn.dataset.rotulo; }, 1800);
    };

    if (!navigator.clipboard) {
        feedback('Indisponível');
        return;
    }
    navigator.clipboard.writeText(text)
        .then(() => feedback('Copiado!'))
        .catch(() => feedback('Falhou'));
}

// ---------- Abas ----------
const ABAS = ['calc', 'review', 'sobre'];

function switchTab(tab) {
    ABAS.forEach(nome => {
        const ativa = nome === tab;
        const btn = document.getElementById(`tab-btn-${nome}`);
        const painel = document.getElementById(`tab-${nome}`);
        btn.classList.toggle('active', ativa);
        btn.setAttribute('aria-selected', String(ativa));
        painel.classList.toggle('hidden', !ativa);
    });

    if (tab === 'review') {
        // Preenche temperatura/cliques com o que está na calculadora, só se estiver vazio
        const tempField = document.getElementById('review-temp');
        if (!tempField.value) tempField.value = document.getElementById('temp-input').value;
        const clicksField = document.getElementById('review-clicks');
        if (!clicksField.value) {
            const c2 = document.getElementById('clicks-input').value;
            const alvo = moedorAlvo();
            clicksField.value = alvo ? regulagemCurta(alvo, unidadesDoC2(c2, alvo)) : Math.round(parseFloat(c2));
        }
        const alvoAval = MOEDORES[moedorAlvo() || REFERENCIA];
        document.getElementById('review-clicks-unidade').textContent = `${alvoAval.rotulo.toLowerCase()} no ${alvoAval.curto}`;
        onReviewClicksInput();
        updateBrewSummary();
    }
}

// A aba Sobre não depende de nada da tela: monta uma vez na abertura, a partir do
// js/versao.js. O histórico de mudanças mora no CHANGELOG.md do repositório.
function renderSobre() {
    document.getElementById('sobre-versao').textContent =
        `Versão ${VERSAO} · ${dataPorExtenso(DATA)}`;
    document.getElementById('sobre-historico').href = MUDANCAS_URL;
}

// Diz se a versão aberta é a que está no ar. Busca o versao.js publicado com um
// parâmetro único: o navegador não tem cópia dele, e o service worker também não —
// sem rede o pedido falha em vez de responder com a versão guardada, que diria
// "está atualizado" sem ter conferido nada.
async function conferirAtualizacao() {
    const el = document.getElementById('sobre-atualizacao');
    el.className = 'sobre-atualizacao';
    el.textContent = 'Conferindo se há versão nova…';
    try {
        const resp = await fetch(`js/versao.js?conferir=${Date.now()}`, { cache: 'no-store' });
        if (!resp.ok) throw new Error(String(resp.status));
        const noAr = versaoNoTexto(await resp.text());
        if (noAr === null) throw new Error('sem número');
        if (noAr > VERSAO) {
            el.classList.add('desatualizado');
            el.textContent = `Há uma versão nova no ar (${noAr}). Feche e abra o app com internet para atualizar.`;
        } else {
            el.classList.add('atualizado');
            el.textContent = '✓ É a versão mais recente.';
        }
    } catch (e) {
        el.textContent = 'Sem internet agora: não deu para conferir se há versão nova.';
    }
}

function updateBrewSummary() {
    const { method, dose, settings } = getBrewSummary();
    // `method` carrega o nome da receita, que em receita importada é texto de terceiro
    document.getElementById('brew-summary').innerHTML =
        `Preparado com: <b>${escapeHtml(method)}</b><br>${escapeHtml(dose)} · ${escapeHtml(settings)}`;
}






function onRoastDateChange() {
    const input = document.getElementById('roast-date');
    const display = document.getElementById('roast-date-display');
    const formatted = formatDateBR(input.value);
    if (formatted) {
        display.textContent = formatted;
        display.classList.remove('placeholder');
    } else {
        display.textContent = 'dd/mm/aaaa';
        display.classList.add('placeholder');
    }
}








// ---------- Importar receita recebida via QR / link ----------
let pendingImportData = null;

function checkImportFromUrl() {
    const hash = location.hash;
    if (!hash || hash.indexOf('#r=') !== 0) return;
    const param = hash.slice(3);
    let data;
    try {
        data = decodeRecipeFromParam(param);
    } catch (e) {
        history.replaceState(null, '', location.pathname + location.search);
        return;
    }
    if (!deviceData[data.device]) {
        history.replaceState(null, '', location.pathname + location.search);
        return;
    }
    pendingImportData = data;
    const deviceLabel = deviceData[data.device].label;

    // Montado por DOM com textContent: este bloco recebe o nome da receita vindo
    // do link e rodava ANTES de qualquer clique do usuário, então um innerHTML
    // aqui executava JS só por abrir o QR.
    const descEl = document.getElementById('import-recipe-desc');
    descEl.textContent = '';
    const nome = document.createElement('b');
    nome.textContent = data.name;
    descEl.appendChild(nome);
    descEl.appendChild(document.createElement('br'));
    descEl.appendChild(document.createTextNode(`${deviceLabel} · ${data.steps.length} passo(s) de despejo`));

    openImportOverlay();
}

// ---------- Diálogo de importação (modal acessível) ----------
let importFocoAnterior = null;

function openImportOverlay() {
    importFocoAnterior = document.activeElement;
    document.getElementById('import-overlay').classList.remove('hidden');
    const btn = document.getElementById('import-confirm-btn');
    if (btn) btn.focus();
    document.addEventListener('keydown', onImportKeydown);
}

function closeImportOverlay() {
    document.getElementById('import-overlay').classList.add('hidden');
    document.removeEventListener('keydown', onImportKeydown);
    if (importFocoAnterior && importFocoAnterior.focus) importFocoAnterior.focus();
    importFocoAnterior = null;
}

// Esc fecha e Tab fica preso dentro do diálogo — sem isso o teclado passeia
// pela página atrás do overlay, que continua visível e clicável
function onImportKeydown(e) {
    if (e.key === 'Escape') { e.preventDefault(); dismissImport(); return; }
    if (e.key !== 'Tab') return;
    const foco = document.getElementById('import-overlay').querySelectorAll('button');
    if (foco.length === 0) return;
    const primeiro = foco[0];
    const ultimo = foco[foco.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
    }
}

function dismissImport() {
    pendingImportData = null;
    closeImportOverlay();
    history.replaceState(null, '', location.pathname + location.search);
}

function confirmImport() {
    if (!pendingImportData) return;
    const data = pendingImportData;
    guardarReceitaImportada(data);

    closeImportOverlay();
    history.replaceState(null, '', location.pathname + location.search);

    document.getElementById('device').value = data.device;
    populateRecipeSelect(data.device, data.id);
    closeRecipeBuilder();
    update('recipe');

    pendingImportData = null;
}
















// ---------- Ligação dos controles ----------
// Cada controle do HTML declara o nome de uma ação (data-acao / data-entrada /
// data-mudanca) e três listeners delegados no document resolvem esse nome aqui.
// Duas razões para não usar onclick inline: handler em atributo não sobrevive a
// módulo ES (o escopo do módulo não é visível pelo HTML), e não dá para enumerar
// — com o mapa, um teste percorre todo [data-acao] do HTML e confirma que existe
// função correspondente, cobrindo os ~40 controles de uma vez.
//
// Cada ação recebe o elemento que disparou, o que atende os controles criados
// dinamicamente: a linha de passo customizado e os sete sliders de avaliação,
// que nascem de template string e antes precisavam carregar o handler embutido.
const ACOES = {
    // Cabeçalho e abas
    alternarTema: () => toggleTheme(),
    drive: () => acaoDrive(),
    abaCalculadora: () => switchTab('calc'),
    abaAvaliacao: () => switchTab('review'),
    abaSobre: () => { switchTab('sobre'); conferirAtualizacao(); },

    // Seleção de receita
    aparelho: () => onDeviceChange(),
    receita: () => onRecipeSelectChange(),
    torra: () => update('roast'),
    editarReceita: () => editCustomRecipe(),
    excluirReceita: () => deleteCustomRecipe(),

    // Temperatura e moagem
    tempMenos: () => adjustTemp(-1),
    tempMais: () => adjustTemp(1),
    tempManual: () => saveSettings(),
    cliquesMenos: () => adjustClicks(-1),
    cliquesMais: () => adjustClicks(1),
    cliquesManual: () => onClicksInput(),
    moedor: () => trocarMoedor(),
    cliquesMoedor: () => onClicksMoedorInput(),
    cliquesMoedorConfirmado: () => atualizarConversao(),

    // Proporção, água e café
    razaoMenos: () => adjustRatio(-0.5),
    razaoMais: () => adjustRatio(0.5),
    razaoOficial: () => restoreOfficialRatio(),
    razaoDigitada: () => onRatioInput(),
    razaoConfirmada: () => onRatioCommit(),
    aguaMenos: () => adjust('water', -10),
    aguaMais: () => adjust('water', 10),
    aguaDigitada: () => update('water'),
    cafeMenos: () => adjust('coffee', -1),
    cafeMais: () => adjust('coffee', 1),
    cafeDigitado: () => update('coffee'),

    // Câmara da AeroPress (bypass acima da capacidade)
    camaraMenos: () => adjustCamara(-10),
    camaraMais: () => adjustCamara(10),
    camaraDigitada: () => update('camara'),
    posicao: () => { marcarPosicaoTocada(true); update('posicao'); },
    posicaoOficial: () => restaurarPosicaoOficial(),

    // Construtor de receita customizada
    adicionarPasso: () => addCustomStepRow(),
    removerPasso: el => el.closest('.custom-step-row').remove(),
    cliquesReceitaCustom: () => onCustomClicksInput(),
    cancelarReceita: () => cancelCustomRecipeBuilder(),
    salvarReceita: () => saveCustomRecipe(),

    // Kasuya: força e balanço. Mexer nos sliders muda os despejos, mas esconder a
    // receita já calculada encolhia a página no meio do arrasto: a rolagem era presa
    // no novo fim e a tela voltava para o peso de água e grãos. Com a receita na tela,
    // recalcula no lugar, e ele vê os despejos mudarem enquanto arrasta.
    kasuyaSlider: () => {
        updateSliders();
        if (document.getElementById('recipe-container').classList.contains('hidden')) clearRecipe();
        else generateRecipe();
    },

    // Receita e timer
    calcularReceita: () => generateRecipe(),
    copiarReceita: () => copyRecipe(),
    alternarTimer: () => toggleTimer(),
    zerarTimer: () => resetTimer(),
    abrirFoco: () => abrirFoco(),
    fecharFoco: () => fecharFoco(),

    // Diagnóstico do sabor (os chips e os botões nascem em renderDiagnostico)
    diagSintoma: el => escolherSintoma(el),
    diagEscoamento: el => escolherEscoamento(el),
    diagAplicar: el => aplicarAjuste(el),

    // Avaliação sensorial
    dataTorra: () => onRoastDateChange(),
    avaliacaoCliquesMenos: () => adjustReviewClicks(-1),
    avaliacaoCliquesMais: () => adjustReviewClicks(1),
    avaliacaoCliquesManual: () => onReviewClicksInput(),
    avaliacaoNota: el => onRatingInput(el.id),

    // Compartilhamento e overlays
    gerarImagem: () => generateShareImage(),
    baixarImagem: () => downloadShareImage(),
    compartilharImagem: () => shareImage(),
    ignorarImportacao: () => dismissImport(),
    confirmarImportacao: () => confirmImport(),
};

// click precisa de closest (o alvo pode ser um filho do botão); input e change
// nascem no próprio campo, então basta olhar o alvo.
document.addEventListener('click', e => {
    const el = e.target.closest('[data-acao]');
    if (el) ACOES[el.dataset.acao](el, e);
});
document.addEventListener('input', e => {
    const nome = e.target.dataset.entrada;
    if (nome) ACOES[nome](e.target, e);
});
document.addEventListener('change', e => {
    const nome = e.target.dataset.mudanca;
    if (nome) ACOES[nome](e.target, e);
});

// Superfície declarada para os testes alcançarem o app de dentro do iframe.
// Necessária porque escopo de módulo não é acessível de fora.
//
// Só o que precisa da tela viva entra aqui: a lógica pura o tests.html importa
// direto dos módulos, que é onde ela deve ser exercitada. ACOES é o que permite
// varrer todo [data-acao] do HTML e conferir que cada controle resolve.
window.BrewCalc = { ACOES, onDeviceChange, sincronizarDrive };

// ---------- Service worker: faz o app abrir sem rede ----------
// Só registra em contexto seguro (https ou localhost); em file:// os navegadores
// recusam, então a ausência de service worker é esperada e não é erro.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {
            /* sem service worker o app funciona igual, só não abre offline */
        });
    });
}

// Salvar, excluir ou cancelar uma receita customizada muda o que a tela precisa
// mostrar, mas quem sabe redesenhar é este arquivo. Sem este registro o módulo de
// receitas fica com o callback vazio: a receita é gravada no localStorage e não
// aparece no seletor até recarregar a página.
registrarRedesenho((deviceKey, recipeKey) => {
    // Cancelar não mexeu na lista, só na seleção — aí não há o que repopular.
    if (deviceKey) populateRecipeSelect(deviceKey, recipeKey);
    update('recipe');
});

syncThemeToggleIcon();
popularMoedores();
renderSobre();
buildRatingSliders();
loadCustomRecipes();
loadSettings();
update('load');
// Antes do checkImportFromUrl: o retorno do login também chega no fragmento do
// endereço, e o drive.js o tira de lá antes que alguém o leia como outra coisa.
// Quando o Drive traz dados de outro aparelho, a tela recarrega como na abertura.
iniciarDrive(() => {
    loadCustomRecipes();
    loadSettings();
    update('load');
});
checkImportFromUrl();

// A URL do QR muda só o fragmento (#r=...). Se o app já estiver aberto na aba que
// o navegador reaproveita — o caso comum no Android, em que o leitor de QR manda o
// link para uma aba existente — a página NÃO recarrega, e a importação, que só
// rodava na inicialização, nunca acontecia: o app abria e ignorava a receita.
window.addEventListener('hashchange', checkImportFromUrl);
