// Sincronia com o Google Drive: login, chamadas à API do Drive e a barra de status.
//
// As receitas e os valores da tela continuam sendo lidos e gravados no celular,
// nas mesmas chaves de sempre — é o que deixa o app abrir sem rede. Este módulo
// mantém uma cópia num BrewCalc.json visível no Meu Drive, e as regras de quem
// ganha quando os dois lados mudam moram em sincronia.js, que é puro.
//
// Login sem script do Google: a página manda o usuário para a tela de login e o
// Google devolve um token de acesso no fragmento do endereço (fluxo de token do
// OAuth para aplicativo sem servidor). Assim o app segue sem CDN e sem
// dependência; o preço é que o token vale uma hora e não há como renová-lo sem
// passar de novo pelo Google — por isso a renovação silenciosa ao abrir o app.

import {
    ARQUIVO_DRIVE, montarConteudo, serializar, montarArquivo, lerArquivo, decidir, mesclar,
    lerRetornoLogin,
} from './sincronia.js';

// ID do cliente OAuth criado no Google Cloud Console. É público por natureza (vai
// no endereço do login); o que protege a conta é a lista de endereços de retorno
// cadastrada lá. Vazio = sincronia desligada e barra escondida.
const CLIENT_ID = '816520225310-t5dufmcejgk209gonpg0pr4etfsh4c88.apps.googleusercontent.com';

// drive.file: o app só enxerga os arquivos que ele mesmo criou, nunca o resto do Drive
const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const API_ENVIO = 'https://www.googleapis.com/upload/drive/v3';

const CHAVE = 'brewcalc-drive';
const CHAVE_CONFIG = 'brewcalc-settings';
const CHAVE_RECEITAS = 'brewcalc-custom-recipes';
const SESSAO_ESTADO = 'brewcalc-drive-state';
const SESSAO_SILENCIOSO = 'brewcalc-drive-silencioso';

// Os valores da tela são gravados a cada toque num stepper; esperar o usuário
// parar evita uma ida ao Drive por clique.
const ESPERA_ENVIO = 4000;

let aoReceberDados = () => {};
let situacao = { tipo: 'conectado' };
let emAndamento = null;
let deNovo = false;
let temporizador = null;

class ErroDrive extends Error {
    constructor(status, mensagem) {
        super(mensagem);
        this.status = status;
    }
}

// ---------- Estado guardado no aparelho ----------
// { entrou, token, expiraEm, email, base }. `base` é o conteúdo da última
// sincronia, contra o qual sincronia.js decide quem mudou.
function lerEstado() {
    try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; }
}

function gravarEstado(mudancas) {
    try { localStorage.setItem(CHAVE, JSON.stringify({ ...lerEstado(), ...mudancas })); } catch (e) { /* sem armazenamento, sem sincronia */ }
}

function tokenValido(estado) {
    return Boolean(estado.token && estado.expiraEm > Date.now());
}

function sessao(chave, valor) {
    try {
        if (valor === undefined) return sessionStorage.getItem(chave);
        if (valor === null) sessionStorage.removeItem(chave); else sessionStorage.setItem(chave, valor);
    } catch (e) { /* sessionStorage indisponível */ }
    return null;
}

function aleatorio() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Login ----------
// O endereço de retorno precisa bater letra por letra com o cadastrado no
// Console; tirar o index.html cobre quem abriu o app pelo nome do arquivo.
function enderecoDeRetorno() {
    return location.origin + location.pathname.replace(/index\.html$/, '');
}

function irParaLogin(silencioso) {
    const estado = aleatorio();
    sessao(SESSAO_ESTADO, estado);
    const p = new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: enderecoDeRetorno(),
        response_type: 'token',
        scope: ESCOPO,
        include_granted_scopes: 'true',
        state: estado,
    });
    const { email } = lerEstado();
    if (email) p.set('login_hint', email);
    if (silencioso) {
        p.set('prompt', 'none');
        sessao(SESSAO_SILENCIOSO, '1');
    }
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + p.toString());
}

function tratarRetornoLogin() {
    const retorno = lerRetornoLogin(location.hash, sessao(SESSAO_ESTADO));
    if (!retorno) return;
    // O token não pode ficar no endereço: iria para o histórico e para um print
    history.replaceState(null, '', location.pathname + location.search);
    sessao(SESSAO_ESTADO, null);
    if (retorno.token) {
        sessao(SESSAO_SILENCIOSO, null);
        gravarEstado({ entrou: true, token: retorno.token, expiraEm: retorno.expiraEm });
    } else if (retorno.erro !== 'state_invalido' && lerEstado().entrou) {
        // Renovação silenciosa recusada (sessão do Google expirou, outra conta...):
        // fica conectado, à espera de um toque em "Entrar de novo"
        gravarEstado({ token: null });
    }
}

function sair() {
    if (!confirm('Desconectar do Google Drive? As receitas continuam neste aparelho e no Drive.')) return;
    if (temporizador) clearTimeout(temporizador);
    temporizador = null;
    try { localStorage.removeItem(CHAVE); } catch (e) { /* nada a remover */ }
    situacao = { tipo: 'conectado' };
    desenhar();
}

function acaoDrive() {
    if (document.getElementById('drive-btn').dataset.modo === 'entrar') irParaLogin(false);
    else sair();
}

// ---------- API do Drive ----------
async function chamar(token, url, opcoes = {}) {
    let resposta;
    try {
        resposta = await fetch(url, {
            ...opcoes,
            headers: { Authorization: `Bearer ${token}`, ...(opcoes.headers || {}) },
        });
    } catch (e) {
        throw new ErroDrive(0, 'sem conexão com o Drive');
    }
    if (!resposta.ok) throw new ErroDrive(resposta.status, `o Drive respondeu ${resposta.status}`);
    return resposta;
}

async function lerEmail(token) {
    const r = await chamar(token, `${API}/about?fields=${encodeURIComponent('user(emailAddress)')}`);
    const dados = await r.json();
    return (dados.user && dados.user.emailAddress) || '';
}

// Procura em vez de guardar o id: se o usuário mandou o arquivo para a lixeira,
// o próximo envio cria outro em vez de continuar gravando na lixeira. Havendo
// dois (dois aparelhos criando ao mesmo tempo), vale o mais recente.
async function procurarArquivo(token) {
    const p = new URLSearchParams({
        q: `name = '${ARQUIVO_DRIVE}' and trashed = false`,
        spaces: 'drive',
        fields: 'files(id)',
        orderBy: 'modifiedTime desc',
        pageSize: '1',
    });
    const r = await chamar(token, `${API}/files?${p.toString()}`);
    const dados = await r.json();
    return (dados.files && dados.files[0]) || null;
}

async function baixar(token, id) {
    const r = await chamar(token, `${API}/files/${encodeURIComponent(id)}?alt=media`);
    return r.text();
}

async function criar(token, conteudo) {
    const fronteira = 'brewcalc-' + aleatorio();
    const meta = JSON.stringify({ name: ARQUIVO_DRIVE, mimeType: 'application/json' });
    const corpo = [
        `--${fronteira}`, 'Content-Type: application/json; charset=UTF-8', '', meta,
        `--${fronteira}`, 'Content-Type: application/json; charset=UTF-8', '', montarArquivo(conteudo),
        `--${fronteira}--`,
    ].join('\r\n');
    await chamar(token, `${API_ENVIO}/files?uploadType=multipart&fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${fronteira}` },
        body: corpo,
    });
}

async function atualizar(token, id, conteudo) {
    await chamar(token, `${API_ENVIO}/files/${encodeURIComponent(id)}?uploadType=media`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: montarArquivo(conteudo),
    });
}

// ---------- Sincronia ----------
function conteudoLocal() {
    try {
        return montarConteudo(localStorage.getItem(CHAVE_CONFIG), localStorage.getItem(CHAVE_RECEITAS));
    } catch (e) {
        return montarConteudo(null, null);
    }
}

function aplicar(conteudo) {
    localStorage.setItem(CHAVE_RECEITAS, JSON.stringify(conteudo.receitas));
    if (conteudo.config) localStorage.setItem(CHAVE_CONFIG, JSON.stringify(conteudo.config));
    aoReceberDados();
}

async function ciclo() {
    const estado = lerEstado();
    if (!estado.entrou) return;
    if (!tokenValido(estado)) { situacao = { tipo: 'entrar' }; return; }
    if (!navigator.onLine) { situacao = { tipo: 'semRede' }; return; }

    situacao = { tipo: 'sincronizando' };
    desenhar();
    try {
        const { token } = estado;
        if (!estado.email) gravarEstado({ email: await lerEmail(token) });

        const local = conteudoLocal();
        const sLocal = serializar(local);
        const arquivo = await procurarArquivo(token);
        const remoto = arquivo ? lerArquivo(await baixar(token, arquivo.id)) : null;
        const sRemoto = remoto ? serializar(remoto) : null;

        // O usuário pode ter mexido na tela enquanto o Drive respondia. Aplicar o
        // remoto agora apagaria essa mudança; melhor recomeçar com ela incluída.
        if (serializar(conteudoLocal()) !== sLocal) { deNovo = true; situacao = { tipo: 'conectado' }; return; }

        const base = estado.base ?? null;
        let final = local;
        switch (decidir({ base, local: sLocal, remoto: sRemoto })) {
        case 'criar': await criar(token, local); break;
        case 'subir': await atualizar(token, arquivo.id, local); break;
        case 'baixar': final = remoto; aplicar(remoto); break;
        case 'mesclar':
            final = mesclar(local, remoto, base === null);
            if (serializar(final) !== sLocal) aplicar(final);
            if (serializar(final) !== sRemoto) await atualizar(token, arquivo.id, final);
            break;
        default: break; // 'igualar' e 'nada': só registrar a base
        }
        gravarEstado({ base: serializar(final) });
        situacao = { tipo: 'ok', quando: new Date() };
    } catch (e) {
        if (e.status === 401) {
            gravarEstado({ token: null });
            situacao = { tipo: 'entrar' };
        } else {
            situacao = { tipo: 'erro', detalhe: e.message };
        }
    }
}

// Uma sincronia de cada vez: um pedido no meio de outra vira uma rodada a mais
// no fim, com o que tiver mudado nesse intervalo.
function sincronizarDrive() {
    if (emAndamento) { deNovo = true; return emAndamento; }
    emAndamento = ciclo()
        .catch(e => { situacao = { tipo: 'erro', detalhe: e.message }; })
        .then(() => {
            emAndamento = null;
            desenhar();
            if (deNovo) { deNovo = false; return sincronizarDrive(); }
            return undefined;
        });
    return emAndamento;
}

// Chamado por quem grava no celular (valores da tela, receitas customizadas)
function avisarMudancaLocal() {
    if (!CLIENT_ID || !lerEstado().entrou) return;
    if (temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(() => { temporizador = null; sincronizarDrive(); }, ESPERA_ENVIO);
}

// ---------- Barra de status ----------
function desenhar() {
    const texto = document.getElementById('drive-status');
    const botao = document.getElementById('drive-btn');
    if (!texto || !botao) return;
    const estado = lerEstado();
    if (!estado.entrou) {
        texto.textContent = 'Suas receitas ficam só neste aparelho.';
        botao.textContent = 'Entrar com Google';
        botao.dataset.modo = 'entrar';
        return;
    }
    const hora = d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const frases = {
        conectado: 'conectado',
        sincronizando: 'sincronizando…',
        semRede: 'sem rede, envia quando voltar',
        entrar: 'entre de novo para sincronizar',
        erro: `falhou (${situacao.detalhe})`,
        ok: situacao.quando ? `sincronizado às ${hora(situacao.quando)}` : 'sincronizado',
    };
    texto.textContent = `Drive${estado.email ? ` · ${estado.email}` : ''} · ${frases[situacao.tipo]}`;
    const entrar = situacao.tipo === 'entrar';
    botao.textContent = entrar ? 'Entrar de novo' : 'Sair';
    botao.dataset.modo = entrar ? 'entrar' : 'sair';
}

// ---------- Inicialização ----------
// `aoReceber` é chamado depois que dados do Drive foram gravados no celular,
// para o app recarregar receitas e valores da tela — mesma inversão de
// dependência do registrarRedesenho em receitas-custom.js.
function iniciarDrive(aoReceber) {
    aoReceberDados = aoReceber;
    tratarRetornoLogin();
    if (!CLIENT_ID) return;
    document.getElementById('drive-bar').classList.remove('hidden');

    const estado = lerEstado();
    // Token vencido ao abrir: volta ao Google sem pedir nada (prompt=none) e o
    // Google devolve um token novo se o navegador ainda está logado. Não tenta
    // sem rede, nem com um link de receita no endereço (a ida ao Google perderia
    // o #r=), nem duas vezes na mesma sessão (recusa vira laço de redirecionamento).
    if (estado.entrou && !tokenValido(estado) && navigator.onLine
        && !location.hash.startsWith('#r=') && !sessao(SESSAO_SILENCIOSO)) {
        irParaLogin(true);
        return;
    }

    window.addEventListener('online', () => sincronizarDrive());
    // Voltar ao app traz o que outro aparelho mudou; sair dele envia o que estava
    // esperando os segundos de ESPERA_ENVIO, antes que o sistema congele a aba.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') { sincronizarDrive(); return; }
        if (temporizador) { clearTimeout(temporizador); temporizador = null; sincronizarDrive(); }
    });
    desenhar();
    sincronizarDrive();
}

export { CLIENT_ID, iniciarDrive, sincronizarDrive, avisarMudancaLocal, acaoDrive };
