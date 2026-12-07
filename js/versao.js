// A versão publicada do app — o que a aba Sobre mostra.
//
// Não há etapa de build, então o número é escrito à mão aqui. O sw.js usa o mesmo
// valor no nome do CACHE ('brewcalc-v7'), e o tests.html confere que os dois batem:
// assim a versão mostrada na tela não tem como divergir do que está no ar, e subir a
// versão passa a limpar o cache antigo por construção.
//
// O que mudou em cada versão fica no CHANGELOG.md do repositório (e cada versão tem
// uma tag vN), não no app: a tela só precisa dizer qual versão está aberta.

const VERSAO = 7;
const DATA = '2026-12-07';
const MUDANCAS_URL = 'https://github.com/fgovoni/brewcalc/blob/main/CHANGELOG.md';

// Lê o número de dentro do texto do versao.js publicado — é como a aba Sobre
// descobre se existe versão mais nova no ar do que a que está aberta.
function versaoNoTexto(texto) {
    const m = /const VERSAO = (\d+);/.exec(String(texto));
    return m ? Number(m[1]) : null;
}

export { VERSAO, DATA, MUDANCAS_URL, versaoNoTexto };
