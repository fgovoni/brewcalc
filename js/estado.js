// O que o usuário tem selecionado na tela agora.
//
// Ponte entre os campos do formulário e o motor de receitas: lê os inputs, cai no
// padrão da receita quando o campo está vazio e devolve dado já resolvido. Existe
// como módulo próprio porque tanto o app quanto o cartão de compartilhamento
// precisam da mesma leitura — e o cartão não deveria depender do app para isso.

import { clicksToGrindLevel, formatRatio } from './formato.js';
import { deviceData } from './receitas-dados.js';
import { getDefaultClicks, getDefaultTemp, buildCustomRecipeObject } from './receitas.js';
import { customRecipes } from './receitas-custom.js';
import { MOEDORES, REFERENCIA, formatarRegulagem, unidadesDoC2 } from './moedores.js';

// ---------- Moedor da pessoa ----------
// O app é público: ninguém é presumido dono de um C2. As receitas, os links e a
// sincronia contam cliques no C2 (o #clicks-input guarda esse valor), mas a tela
// mostra e ajusta no moedor escolhido em "Seu moedor".
function moedorEscolhido() {
    const el = document.getElementById('moedor-alvo');
    return el && MOEDORES[el.value] ? el.value : '';
}

// Para onde converter: só quando o moedor escolhido não é o das receitas
function moedorAlvo() {
    const v = moedorEscolhido();
    return v && v !== REFERENCIA ? v : '';
}

// "15 cliques no Timemore C3", "2.1.0 no 1Zpresso JX" ou, sem conversão, "18 cliques"
function textoCliques(cliquesC2) {
    const alvo = moedorAlvo();
    if (!alvo) return `${Math.round(parseFloat(cliquesC2))} cliques`;
    return `${formatarRegulagem(alvo, unidadesDoC2(cliquesC2, alvo))} no ${MOEDORES[alvo].nome}`;
}

// O que vai no cartão para o valor digitado na aba Avaliação, que está no moedor
// da pessoa: "15 cliques · C3", "2.1.0 · JX", "18 cliques"
function textoCliquesAvaliacao(valor) {
    if (valor === '' || valor == null) return '';
    const alvo = moedorAlvo();
    if (!alvo) return `${valor} cliques`;
    const m = MOEDORES[alvo];
    if (m.formato === 'cliques') return `${valor} cliques · ${m.curto}`;
    if (m.formato === 'entalhe') return `entalhe ${valor} · ${m.curto}`;
    return `${valor} · ${m.curto}`;
}

function getActiveClicks(recipe, roast) {
    // parseFloat: em outro moedor o equivalente em C2 tem casas (um passo do JX é
    // 0,28 clique do C2)
    const val = parseFloat(document.getElementById('clicks-input').value);
    return (!isNaN(val) && val > 0) ? val : getDefaultClicks(recipe, roast);
}

function getActiveTemp(recipe, roast) {
    const val = parseInt(document.getElementById('temp-input').value);
    return (!isNaN(val) && val > 0) ? val : getDefaultTemp(recipe, roast);
}

function getCurrentRecipe() {
    const deviceKey = document.getElementById('device').value;
    const recipeKey = document.getElementById('recipe').value;
    if (deviceData[deviceKey].recipes[recipeKey]) return deviceData[deviceKey].recipes[recipeKey];
    const custom = customRecipes.find(r => r.id === recipeKey);
    if (custom) return buildCustomRecipeObject(custom);
    return null;
}

// Marca que o usuário assumiu o controle da proporção. Enquanto for false, trocar
// de receita adota a proporção oficial dela; depois de true, a escolha do usuário
// é preservada e a oficial fica a um toque de distância no botão ao lado.
//
// Mora aqui junto de getActiveRatio, que é quem lê o valor: separar os dois foi o
// que causou a regressão da dose original do autor. Vai com acessores porque
// binding exportado não pode ser reatribuído de fora do módulo.
let ratioTouched = false;

function razaoFoiTocada() {
    return ratioTouched;
}

function marcarRazaoTocada(valor) {
    ratioTouched = !!valor;
}

// A proporção nunca é arredondada para inteiro: é o eixo que o usuário ajusta
// livremente e precisa bater exatamente com a água e o café exibidos.
//
// Enquanto o usuário não mexer, vale a razão EXATA da receita, não o valor
// exibido no campo. O campo mostra uma casa decimal (16.7 para os 16,6667 do
// Hoffmann); calcular a água a partir dele corromperia a dose original do autor
// — 30g/500ml virava 30g/501ml só de trocar de aparelho e voltar.
function getActiveRatio(recipe) {
    if (!ratioTouched) return recipe.ratio;
    const val = parseFloat(document.getElementById('ratio-input').value);
    return (!isNaN(val) && val > 0) ? val : recipe.ratio;
}

// Posição do AeroPress segue a mesma regra da proporção: enquanto o usuário não
// escolher, vale a do autor; depois, a escolha dele sobrevive à troca de receita.
let posicaoTocada = false;

function posicaoFoiTocada() {
    return posicaoTocada;
}

function marcarPosicaoTocada(valor) {
    posicaoTocada = !!valor;
}

function getActivePosicao(recipe) {
    if (!recipe.posicao) return null;
    if (!posicaoTocada) return recipe.posicao;
    return document.getElementById('posicao').value;
}

function getBrewSummary() {
    const deviceKey = document.getElementById('device').value;
    const recipe = getCurrentRecipe();
    // Sem receita selecionada (ex: construtor aberto) o resumo fica neutro em vez
    // de estourar um TypeError ao acessar recipe.label
    if (!recipe) return { method: '—', dose: '—', settings: '—' };
    const roast = document.getElementById('roast').value;
    const deviceLabel = deviceData[deviceKey].label;
    const shortRecipeLabel = recipe.label.replace(/\s*\([^)]*\)\s*$/, '');
    const ratio = getActiveRatio(recipe);
    const coffee = document.getElementById('coffee').value;
    const water = document.getElementById('water').value;
    const clicks = getActiveClicks(recipe, roast);
    const grindLevel = clicksToGrindLevel(clicks);
    const temp = getActiveTemp(recipe, roast);
    const method = `${deviceLabel} · ${shortRecipeLabel}`;
    const dose = `${coffee}g : ${water}ml (1:${formatRatio(ratio)})`;
    const settings = `${textoCliques(clicks)} (${grindLevel}) · ${temp}°C`;
    return { method, dose, settings };
}

export {
    getActiveClicks, getActiveTemp, getActiveRatio, getCurrentRecipe, getBrewSummary,
    razaoFoiTocada, marcarRazaoTocada,
    getActivePosicao, posicaoFoiTocada, marcarPosicaoTocada,
    moedorEscolhido, moedorAlvo, textoCliques, textoCliquesAvaliacao,
};
