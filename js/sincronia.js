// Regras da sincronia com o Google Drive. Puro: não toca em rede, DOM nem
// localStorage, para o tests.html exercitar cada caso direto.
//
// O celular continua sendo onde o app lê e grava (é o que o deixa abrir sem rede);
// o Drive guarda uma cópia que outros aparelhos da mesma conta enxergam. Para
// saber quem mudou, a decisão compara CONTEÚDO contra a "base" — o conteúdo do
// momento da última sincronia, quando os dois lados eram iguais. Horário não
// entra na conta: o relógio de dois celulares não é confiável o bastante para
// decidir qual receita sobrevive.

const ARQUIVO_DRIVE = 'BrewCalc.json';

// Conteúdo canônico: o que é sincronizado, já interpretado. `config` são os
// últimos valores da tela (brewcalc-settings); `receitas`, as customizadas.
function montarConteudo(configJson, receitasJson) {
    let config = null;
    let receitas = [];
    try { config = JSON.parse(configJson) || null; } catch (e) { config = null; }
    try {
        const lidas = JSON.parse(receitasJson);
        if (Array.isArray(lidas)) receitas = lidas;
    } catch (e) { receitas = []; }
    return { config, receitas };
}

// Forma única de comparar dois conteúdos: a mesma ordem de campos sempre.
function serializar(conteudo) {
    return JSON.stringify({ config: conteudo.config ?? null, receitas: conteudo.receitas ?? [] });
}

// O que vai para o Drive. Indentado de propósito: o arquivo fica visível no Meu
// Drive e deve dar para abrir e ler. `alteradoEm` é só informativo.
function montarArquivo(conteudo, agora = new Date()) {
    return JSON.stringify({
        app: 'BrewCalc',
        versao: 1,
        alteradoEm: agora.toISOString(),
        config: conteudo.config ?? null,
        receitas: conteudo.receitas ?? [],
    }, null, 2);
}

// Lê o arquivo baixado. Recusa o que não tem a forma esperada em vez de
// sobrescrever as receitas do celular com lixo: quem chama trata o erro e não
// sincroniza.
function lerArquivo(texto) {
    const dados = JSON.parse(texto);
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
        throw new Error('o arquivo do Drive não é um objeto');
    }
    if (!Array.isArray(dados.receitas)) throw new Error('o arquivo do Drive não tem a lista de receitas');
    const invalida = dados.receitas.find(r => !r || typeof r !== 'object'
        || typeof r.id !== 'string' || typeof r.device !== 'string' || typeof r.name !== 'string');
    if (invalida !== undefined) throw new Error('o arquivo do Drive tem uma receita sem id, aparelho ou nome');
    const config = dados.config && typeof dados.config === 'object' && !Array.isArray(dados.config)
        ? dados.config : null;
    return { config, receitas: dados.receitas };
}

// Decide o que fazer. Recebe conteúdos serializados: `base` (null = este aparelho
// nunca sincronizou), `local` e `remoto` (null = não há arquivo no Drive).
//   criar   → não há arquivo: envia o local
//   igualar → os dois lados já são iguais: só registra a base
//   subir   → só o celular mudou
//   baixar  → só o Drive mudou
//   mesclar → os dois mudaram, ou é a primeira vez deste aparelho
function decidir({ base, local, remoto }) {
    if (remoto === null) return 'criar';
    if (local === remoto) return local === base ? 'nada' : 'igualar';
    if (base === null) return 'mesclar';
    const mudouLocal = local !== base;
    const mudouRemoto = remoto !== base;
    if (mudouLocal && mudouRemoto) return 'mesclar';
    if (mudouLocal) return 'subir';
    if (mudouRemoto) return 'baixar';
    return 'nada';
}

// Junta os dois lados sem perder receita: vale a união por id e, quando a mesma
// receita existe nos dois, a do celular — é a última coisa que o usuário viu e
// editou na mão. O custo é que uma receita excluída num aparelho enquanto o
// outro também mudava volta a aparecer; perder receita seria pior.
//
// Nos valores da tela, na primeira sincronia do aparelho vale o do Drive (é o
// aparelho novo chegando numa conta que já tem histórico); depois, o do celular.
function mesclar(local, remoto, primeiraVez) {
    const porId = new Map();
    remoto.receitas.forEach(r => porId.set(r.id, r));
    local.receitas.forEach(r => porId.set(r.id, r));
    const config = primeiraVez
        ? (remoto.config ?? local.config)
        : (local.config ?? remoto.config);
    return { config, receitas: Array.from(porId.values()) };
}

// Interpreta o fragmento com que o Google devolve o usuário ao app depois do
// login (#access_token=...&state=... ou #error=...&state=...). Devolve null se o
// fragmento não é um retorno de login — o #r= da importação passa intocado.
// O `state` precisa bater com o que o app gerou antes de sair: sem isso,
// qualquer link com um token alheio no fragmento faria o app gravar no Drive de
// outra pessoa.
function lerRetornoLogin(hash, estadoEsperado, agora = Date.now()) {
    if (!hash || hash.length < 2) return null;
    const p = new URLSearchParams(hash.slice(1));
    if (!p.has('access_token') && !p.has('error')) return null;
    if (!estadoEsperado || p.get('state') !== estadoEsperado) return { erro: 'state_invalido' };
    if (p.has('error')) return { erro: p.get('error') };
    const segundos = parseInt(p.get('expires_in'), 10);
    // Um minuto de folga: token que vence no meio de uma sincronia dá 401 à toa
    const validade = (Number.isFinite(segundos) ? segundos : 3600) - 60;
    return { token: p.get('access_token'), expiraEm: agora + validade * 1000 };
}

export {
    ARQUIVO_DRIVE, montarConteudo, serializar, montarArquivo, lerArquivo, decidir, mesclar,
    lerRetornoLogin,
};
