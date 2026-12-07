// A versão publicada do app e o que mudou em cada uma — o conteúdo da aba Sobre.
//
// Não há etapa de build, então o número é escrito à mão aqui. O sw.js usa o mesmo
// valor no nome do CACHE ('brewcalc-v4'), e o tests.html confere que os dois batem:
// assim a versão mostrada na tela não tem como divergir do que está no ar, e subir a
// versão passa a limpar o cache antigo por construção.
//
// A numeração começa em 4, que é onde o CACHE estava quando esta aba nasceu. As
// entradas anteriores foram reconstruídas do histórico do repositório, por data.

const VERSAO = 6;

// Da mais nova para a mais antiga — é essa a ordem em que a aba Sobre mostra.
const MUDANCAS = [
    {
        versao: 6,
        data: '2026-12-07',
        itens: [
            'Logo depois de uma atualização, o app podia abrir com a página nova e o código antigo: o diagnóstico aparecia sem os botões. Agora a página e o código chegam sempre da mesma versão.'
        ]
    },
    {
        versao: 5,
        data: '2026-12-07',
        itens: [
            'Não ficou bom? Depois de calcular, conte como a xícara saiu (azeda, amarga, aguada…) e como escoou: o app explica o que aconteceu e sugere um ajuste por vez, em cliques, graus ou proporção, com um botão que já aplica e refaz a receita. No 4:6 ele usa o balanço e a força do próprio método.',
            'Modo foco no timer: tela cheia com o passo atual em letra grande (quanto despejar e o alvo na balança), quanto falta para o próximo e qual é ele.',
            'Usa outro moedor? Escolha entre Timemore C3, Comandante C40, 1Zpresso JX e K-Ultra, KINGrinder K6 e Hario Skerton, e os cliques do C2 aparecem convertidos na calculadora, na receita e no diagnóstico.'
        ]
    },
    {
        versao: 4,
        data: '2026-12-07',
        itens: [
            'Ajustar a doçura ou a força do 4:6 do Tetsu refaz os despejos na hora, sem mais esconder a receita e jogar a tela de volta no peso de água e grãos.',
            'O bipe do timer volta a soar no celular, junto com a vibração.',
            'Esta aba: a versão publicada e o que mudou em cada uma.'
        ]
    },
    {
        versao: 3,
        data: '2026-11-29',
        itens: [
            'AeroPress: dá para escolher entre a posição normal e a invertida, com a do autor da receita como padrão.',
            'AeroPress: quando a água passa da capacidade da câmara, o excedente vira bypass e aparece como último passo.'
        ]
    },
    {
        versao: 2,
        data: '2026-11-28',
        itens: [
            'Sincronia com o Google Drive: as receitas criadas e os valores da tela acompanham o aparelho.',
            'O cartão para Stories não traz mais o QR de importação.'
        ]
    },
    {
        versao: 1,
        data: '2026-08-04',
        itens: [
            'Receitas de baristas campeões, timer de extração, avaliação sensorial e cartão para Stories, instalável e funcionando sem rede.',
            'Mudanças anteriores a esta data não foram registradas.'
        ]
    }
];

export { VERSAO, MUDANCAS };
