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
        nome: 'Timemore C2', passo: 950 / 30, zero: 0, min: 0, max: 30, formato: 'cliques',
        fonte: 'https://honestcoffeeguide.com/timemore-c2-grind-settings/',
    },
    c3: {
        nome: 'Timemore C3', passo: 950 / 25, zero: 0, min: 0, max: 25, formato: 'cliques',
        fonte: 'https://honestcoffeeguide.com/timemore-c3-grind-settings/',
    },
    comandante: {
        nome: 'Comandante C40 MK4', passo: 1090 / 40, zero: 0, min: 0, max: 40, formato: 'cliques',
        fonte: 'https://honestcoffeeguide.com/comandante-c40-mk4-grind-settings/',
    },
    // Regulagem em volta.número.marca: 10 números por volta e 3 marcas por número
    jx: {
        nome: '1Zpresso JX', passo: 1080 / 120, zero: 0, min: 0, max: 120, formato: 'volta.numero.marca',
        porVolta: 30, porNumero: 3,
        fonte: 'https://honestcoffeeguide.com/1zpresso-jx-grind-settings/',
    },
    // Regulagem em volta.número.marca: 10 números por volta e 10 marcas por número
    kultra: {
        nome: '1Zpresso K-Ultra', passo: 760 / 100, zero: 0, min: 0, max: 100, formato: 'volta.numero.marca',
        porVolta: 100, porNumero: 10,
        fonte: 'https://honestcoffeeguide.com/1zpresso-k-ultra-grind-settings/',
    },
    // Regulagem em volta.clique: 60 cliques por volta (2.42 = 2 voltas e 42 cliques)
    k6: {
        nome: 'KINGrinder K6', passo: 1350 / 160, zero: 0, min: 0, max: 160, formato: 'volta.clique',
        porVolta: 60,
        fonte: 'https://honestcoffeeguide.com/kingrinder-k6-grind-settings/',
    },
    // Entalhes de 1 a 9, de 350 a 1400 µm: não chega no fino de espresso
    skerton: {
        nome: 'Hario Skerton PRO / PLUS', passo: 1050 / 8, zero: 350 - 1050 / 8, min: 1, max: 9, formato: 'entalhe',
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

// A frase da tela: "≈ 21 cliques no Comandante C40 MK4 (~570 µm)"
function textoConversao(cliquesC2, destino) {
    const r = converterDoC2(cliquesC2, destino);
    if (!r) return '';
    const nome = MOEDORES[destino].nome;
    if (r.fora === 'fino') return `Mais fino do que o ${nome} alcança (~${r.microns} µm); o mais fino dele é ${r.regulagem}.`;
    if (r.fora === 'grosso') return `Mais grosso do que o ${nome} alcança (~${r.microns} µm); o mais grosso dele é ${r.regulagem}.`;
    return `≈ ${r.regulagem} no ${nome} (~${r.microns} µm)`;
}

export { FONTE, MOEDORES, REFERENCIA, micronsEm, formatarRegulagem, converterDoC2, textoConversao };
