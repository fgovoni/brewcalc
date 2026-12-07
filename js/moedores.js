// Conversor de moedores: quanto é o clique do Timemore C2 em outro moedor.
//
// Os cliques do app são do C2. Para traduzir, os dois lados passam por uma régua
// comum, o tamanho da partícula em mícrons (µm): cliques do C2 → µm → regulagem do
// outro moedor. É uma equivalência aproximada — moedores diferentes não moem igual,
// mesmo no mesmo tamanho médio — mas é o ponto de partida certo para ajustar.
//
// Fonte única, para os números serem comparáveis entre si: os gráficos de moagem do
// Honest Coffee Guide (honestcoffeeguide.com/<moedor>-grind-settings), consultados em
// dezembro/2026. Cada página declara a faixa do moedor em µm e desenha a regulagem
// sobre um eixo em µm; o passo por clique abaixo é essa faixa dividida pelo número de
// cliques do gráfico, e confere com a tabela de métodos de cada página (para o V60,
// todos caem em ~400–700 µm). Os fabricantes costumam declarar passos maiores, porque
// medem o deslocamento vertical do eixo e não o tamanho da partícula — o próprio
// Honest Coffee Guide explica a diferença em "Why conical burr 'microns per step'
// are always wrong".
//
// Cada moedor é linear: µm = zero + cliques × passo. "cliques" é a menor unidade da
// regulagem dele, e `formato` diz como a pessoa lê essa unidade no moedor.

const FONTE = 'https://honestcoffeeguide.com/coffee-grind-size-chart/';

const MOEDORES = {
    c2: {
        curto: 'C2', rotulo: 'Cliques', nome: 'Timemore C2', passo: 950 / 30, zero: 0, min: 0, max: 30, formato: 'cliques',
        fonte: 'https://honestcoffeeguide.com/timemore-c2-grind-settings/',
    },
    c3: {
        curto: 'C3', rotulo: 'Cliques', nome: 'Timemore C3', passo: 950 / 25, zero: 0, min: 0, max: 25, formato: 'cliques',
        fonte: 'https://honestcoffeeguide.com/timemore-c3-grind-settings/',
    },
    comandante: {
        curto: 'Comandante', rotulo: 'Cliques', nome: 'Comandante C40 MK4', passo: 1090 / 40, zero: 0, min: 0, max: 40, formato: 'cliques',
        fonte: 'https://honestcoffeeguide.com/comandante-c40-mk4-grind-settings/',
    },
    // Regulagem em volta.número.marca: 10 números por volta e 3 marcas por número
    jx: {
        curto: 'JX', rotulo: 'Regulagem', nome: '1Zpresso JX', passo: 1080 / 120, zero: 0, min: 0, max: 120, formato: 'volta.numero.marca',
        porVolta: 30, porNumero: 3,
        fonte: 'https://honestcoffeeguide.com/1zpresso-jx-grind-settings/',
    },
    // Regulagem em volta.número.marca: 10 números por volta e 10 marcas por número
    kultra: {
        curto: 'K-Ultra', rotulo: 'Regulagem', nome: '1Zpresso K-Ultra', passo: 760 / 100, zero: 0, min: 0, max: 100, formato: 'volta.numero.marca',
        porVolta: 100, porNumero: 10,
        fonte: 'https://honestcoffeeguide.com/1zpresso-k-ultra-grind-settings/',
    },
    // Regulagem em volta.clique: 60 cliques por volta (2.42 = 2 voltas e 42 cliques)
    k6: {
        curto: 'K6', rotulo: 'Regulagem', nome: 'KINGrinder K6', passo: 1350 / 160, zero: 0, min: 0, max: 160, formato: 'volta.clique',
        porVolta: 60,
        fonte: 'https://honestcoffeeguide.com/kingrinder-k6-grind-settings/',
    },
    // Entalhes de 1 a 9, de 350 a 1400 µm: não chega no fino de espresso
    skerton: {
        curto: 'Skerton', rotulo: 'Entalhe', nome: 'Hario Skerton PRO / PLUS', passo: 1050 / 8, zero: 350 - 1050 / 8, min: 1, max: 9, formato: 'entalhe',
        fonte: 'https://honestcoffeeguide.com/hario-skerton-pro-grind-settings/',
    },
};

const REFERENCIA = 'c2';

function micronsEm(id, cliques) {
    const m = MOEDORES[id];
    return m.zero + cliques * m.passo;
}

// Escreve a regulagem do jeito que se lê no próprio moedor
function formatarRegulagem(id, cliques) {
    const m = MOEDORES[id];
    switch (m.formato) {
        case 'volta.numero.marca': {
            const volta = Math.floor(cliques / m.porVolta);
            const resto = cliques % m.porVolta;
            return `${volta}.${Math.floor(resto / m.porNumero)}.${resto % m.porNumero}`;
        }
        case 'volta.clique': {
            const volta = Math.floor(cliques / m.porVolta);
            return `${volta}.${String(cliques % m.porVolta).padStart(2, '0')}`;
        }
        case 'entalhe':
            return `entalhe ${cliques}`;
        default:
            return `${cliques} clique${cliques === 1 ? '' : 's'}`;
    }
}

// Unidades do moedor (a menor marca dele, contada do zero) ↔ cliques do C2. É o par
// que deixa o campo de cliques da tela trabalhar no moedor da pessoa: ela vê e
// ajusta em unidades do moedor dela, e o app guarda o equivalente em C2 — a unidade
// das receitas, dos links e da sincronia.
function unidadesDoC2(cliquesC2, id) {
    const r = converterDoC2(cliquesC2, id);
    return r ? r.cliques : null;
}

// Com duas casas: um passo do JX (9 µm) é 0,28 clique do C2, e arredondar para
// inteiro faria o − e o + do JX não saírem do lugar.
function c2DasUnidades(unidades, id) {
    const m = MOEDORES[id];
    const u = Number(unidades);
    if (!m || !isFinite(u)) return null;
    return Math.round((micronsEm(id, u) / MOEDORES[REFERENCIA].passo) * 100) / 100;
}

// O caminho inverso de formatarRegulagem: o que a pessoa digita ("2.1.0" no JX,
// "1.22" no K6, "15" no C3) → unidades. null quando não dá para ler ou passa da
// faixa do moedor.
function lerRegulagem(id, texto) {
    const m = MOEDORES[id];
    const t = String(texto == null ? '' : texto).trim().replace(',', '.');
    if (!m || t === '') return null;
    let u = null;
    if (m.formato === 'volta.numero.marca') {
        const p = /^(\d+)(?:\.(\d))?(?:\.(\d+))?$/.exec(t);
        if (p) {
            const numero = Number(p[2] || 0), marca = Number(p[3] || 0);
            if (marca < m.porNumero) u = Number(p[1]) * m.porVolta + numero * m.porNumero + marca;
        }
    } else if (m.formato === 'volta.clique') {
        const p = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
        if (p) {
            // "1.5" é 1 volta e 50 cliques, como se lê no K6 ("1.50"), não 1 volta e 5
            const cliques = p[2] === undefined ? 0 : Number(p[2].padEnd(2, '0'));
            if (cliques < m.porVolta) u = Number(p[1]) * m.porVolta + cliques;
        }
    } else if (/^\d+$/.test(t)) {
        u = Number(t);
    }
    if (u === null || u < m.min || u > m.max) return null;
    return u;
}

// Cliques do C2 → regulagem equivalente no moedor `destino`.
// Devolve { microns, cliques, regulagem, fora } — `fora` é 'fino' ou 'grosso'
// quando a moagem pedida passa do que aquele moedor alcança (aí a regulagem é a
// do limite dele), e null quando cabe.
function converterDoC2(cliquesC2, destino) {
    const m = MOEDORES[destino];
    const c = Number(cliquesC2);
    if (!m || !isFinite(c)) return null;
    const microns = micronsEm(REFERENCIA, c);
    const exato = (microns - m.zero) / m.passo;
    let cliques = Math.round(exato);
    let fora = null;
    if (cliques < m.min) { cliques = m.min; fora = 'fino'; }
    if (cliques > m.max) { cliques = m.max; fora = 'grosso'; }
    return { microns: Math.round(microns), cliques, regulagem: formatarRegulagem(destino, cliques), fora };
}

// Só o valor, como vai no campo de cliques: "15" no C3, "2.1.0" no JX, "3" no Skerton
function regulagemCurta(id, unidades) {
    const m = MOEDORES[id];
    if (m.formato === 'cliques' || m.formato === 'entalhe') return String(unidades);
    return formatarRegulagem(id, unidades);
}

// A frase da tela: "≈ 21 cliques no Comandante C40 MK4 (~570 µm)"
function textoConversao(cliquesC2, destino) {
    const r = converterDoC2(cliquesC2, destino);
    if (!r) return '';
    const nome = MOEDORES[destino].nome;
    if (r.fora === 'fino') return `Mais fino do que o ${nome} alcança (~${r.microns} µm); o mais fino dele é ${r.regulagem}.`;
    if (r.fora === 'grosso') return `Mais grosso do que o ${nome} alcança (~${r.microns} µm); o mais grosso dele é ${r.regulagem}.`;
    return `≈ ${r.regulagem} no ${nome} (~${r.microns} µm)`;
}

export {
    FONTE, MOEDORES, REFERENCIA, micronsEm, formatarRegulagem, converterDoC2, textoConversao,
    unidadesDoC2, c2DasUnidades, lerRegulagem, regulagemCurta,
};
