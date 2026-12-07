// Diagnóstico do sabor: "não ficou bom, e agora?".
//
// Recebe como a xícara saiu, como o café escoou e o que estava na tela, e devolve
// o que provavelmente aconteceu e ajustes concretos — em cliques do Timemore C2,
// graus e proporção, não em "moa um pouco mais fino". É puro: sem DOM, para os
// testes cobrirem cada combinação.
//
// Regras de extração que sustentam a tabela (consenso das fontes de barista — o
// controle de preparo da SCA, Hoffmann e o próprio Kasuya para o 4:6):
//   - azedo, sem doçura         → sub-extração: moer mais fino, água mais quente
//   - amargo, seco              → sobre-extração: moer mais grosso, água mais fria
//   - aguado / forte demais     → concentração: mais ou menos café na proporção
//   - no 4:6, os 40% iniciais decidem doçura × acidez (primeiro despejo menor =
//     mais doce) e o número de despejos dos 60% decide a força
//
// Um ajuste por vez: o primeiro da lista é o recomendado; os demais ficam como
// alternativa, para a próxima xícara se o primeiro não resolver.

const SINTOMAS = {
    azedo: { rotulo: 'Azedo', detalhe: 'ácido agressivo, sem doçura' },
    amargo: { rotulo: 'Amargo', detalhe: 'seco, queimado no final' },
    aguado: { rotulo: 'Aguado', detalhe: 'corpo fino, sabor curto' },
    forte: { rotulo: 'Forte demais', detalhe: 'concentrado, pesado' },
    adstringente: { rotulo: 'Adstringente', detalhe: 'amarra a boca' },
    sem_graca: { rotulo: 'Sem graça', detalhe: 'sem acidez nem aroma' },
};

const ESCOAMENTOS = {
    rapido: 'Rápido',
    no_tempo: 'No tempo',
    lento: 'Devagar / entupiu',
};

// Prensa francesa não escoa: o tempo é o do relógio, não o do filtro
const SEM_ESCOAMENTO = ['frenchpress'];

// Os mesmos limites dos campos da tela e dos controles do 4:6
const LIMITES = {
    cliques: [5, 35],
    temp: [60, 100],
    razao: [5, 25],
    balanco: [1, 5],
    forca: [1, 4],
};

const ROTULO_BALANCO = ['Muito Doce', 'Mais Doce', 'Equilibrado', 'Mais Ácido', 'Muito Ácido'];
const ROTULO_FORCA = ['1 despejo', '2 despejos', '3 despejos', '4 despejos'];

function arredondaRazao(r) {
    return Math.round(r * 10) / 10;
}

// Monta um ajuste numérico já com "de → para" resolvido e travado nos limites.
// Devolve null quando o valor já está no limite e não há para onde ir — melhor
// sumir com a sugestão do que mandar "de 35 para 35 cliques".
function ajuste(campo, atual, delta, motivo) {
    if (typeof atual !== 'number' || !isFinite(atual)) return null;
    const [min, max] = LIMITES[campo];
    let para = atual + delta;
    if (campo === 'razao') para = arredondaRazao(para);
    para = Math.min(max, Math.max(min, para));
    if (para === atual) return null;
    return { campo, de: atual, para, texto: textoDoAjuste(campo, atual, para), motivo };
}

function textoDoAjuste(campo, de, para) {
    switch (campo) {
        case 'cliques':
            return `${para < de ? 'Moa mais fino' : 'Moa mais grosso'}: de ${de} para ${para} cliques`;
        case 'temp':
            return `${para > de ? 'Água mais quente' : 'Água mais fria'}: de ${de} para ${para}°C`;
        case 'razao':
            return `${para < de ? 'Mais café' : 'Menos café'}: proporção de 1:${de} para 1:${para}`;
        case 'balanco':
            return `Balanço do 4:6: de ${ROTULO_BALANCO[de - 1]} para ${ROTULO_BALANCO[para - 1]}`;
        case 'forca':
            return `Força do 4:6: de ${ROTULO_FORCA[de - 1]} para ${ROTULO_FORCA[para - 1]}`;
        default:
            return '';
    }
}

// Cada regra devolve a causa provável, a lista ordenada de ajustes (o primeiro é
// o recomendado) e, quando o problema não se resolve num número, uma dica de
// técnica. `k` existe só no 4:6.
const REGRAS = {
    azedo(escoou, a, k) {
        const causa = 'Sub-extração: a água passou antes de dissolver os açúcares, e sobraram os ácidos.';
        if (escoou === 'rapido') return {
            causa: causa + ' Escoar rápido confirma: a moagem está grossa para esta receita.',
            ajustes: [
                ajuste('cliques', a.cliques, -2, 'mais fino segura a água e extrai mais'),
                ajuste('temp', a.temp, 2, 'água mais quente extrai mais rápido'),
            ],
        };
        if (escoou === 'lento') return {
            causa: 'Azedo mesmo escoando devagar: a moagem não é o problema. O mais provável é água fria ou pó mal molhado no bloom.',
            ajustes: [
                ajuste('temp', a.temp, 3, 'água mais quente extrai mais sem mexer no tempo'),
                k && ajuste('balanco', k.balanco, -1, 'primeiro despejo menor deixa a xícara mais doce'),
            ],
            dica: 'Molhe todo o pó no bloom: balance o filtro ou mexa de leve para não sobrar pó seco.',
        };
        return {
            causa,
            ajustes: k
                ? [
                    ajuste('balanco', k.balanco, -1, 'no 4:6, um primeiro despejo menor puxa para a doçura'),
                    ajuste('cliques', a.cliques, -1, 'mais fino extrai mais'),
                    ajuste('temp', a.temp, 2, 'água mais quente extrai mais'),
                ]
                : [
                    ajuste('cliques', a.cliques, -1, 'mais fino extrai mais'),
                    ajuste('temp', a.temp, 2, 'água mais quente extrai mais'),
                ],
        };
    },

    amargo(escoou, a, k) {
        const causa = 'Sobre-extração: a água tirou do pó além do que é doce, e vieram os compostos amargos.';
        if (escoou === 'lento') return {
            causa: causa + ' Escoar devagar confirma: a moagem está fina para esta receita.',
            ajustes: [
                ajuste('cliques', a.cliques, 2, 'mais grosso deixa a água passar mais rápido'),
                ajuste('temp', a.temp, -2, 'água mais fria extrai menos'),
            ],
        };
        if (escoou === 'rapido') return {
            causa: 'Amargo escoando rápido: o tempo não é o problema. O mais provável é água quente demais para a torra, ou café de torra escura.',
            ajustes: [
                ajuste('temp', a.temp, -3, 'água mais fria tira menos amargor'),
            ],
            dica: 'Se a torra for escura, confira se a torra escolhida na calculadora é Escura: ela já baixa a temperatura.',
        };
        return {
            causa,
            ajustes: [
                ajuste('cliques', a.cliques, 1, 'mais grosso extrai menos'),
                ajuste('temp', a.temp, -2, 'água mais fria extrai menos'),
                k && ajuste('forca', k.forca, -1, 'menos despejos nos 60% finais extraem menos'),
            ],
        };
    },

    aguado(escoou, a, k) {
        if (escoou === 'rapido') return {
            causa: 'Fraco e rápido: a água passou direto pelo pó. A moagem está grossa.',
            ajustes: [
                ajuste('cliques', a.cliques, -2, 'mais fino segura a água no pó'),
                ajuste('razao', a.razao, -1, 'mais café na mesma água'),
            ],
        };
        return {
            causa: 'Pouca concentração: há água demais para o café.',
            ajustes: k
                ? [
                    ajuste('forca', k.forca, 1, 'no 4:6, mais despejos nos 60% finais deixam mais forte'),
                    ajuste('razao', a.razao, -1, 'mais café na mesma água'),
                ]
                : [
                    ajuste('razao', a.razao, -1, 'mais café na mesma água'),
                    ajuste('cliques', a.cliques, -1, 'mais fino extrai mais'),
                ],
        };
    },

    forte(escoou, a, k) {
        return {
            causa: 'Concentração alta: há café demais para a água.',
            ajustes: [
                ajuste('razao', a.razao, 1, 'menos café na mesma água'),
                k && ajuste('forca', k.forca, -1, 'no 4:6, menos despejos nos 60% finais deixam mais leve'),
                escoou === 'lento' && ajuste('cliques', a.cliques, 1, 'mais grosso, porque também escoou devagar'),
            ],
            dica: 'Se o sabor estiver bom e só pesado, dá para diluir na xícara com um pouco de água quente.',
        };
    },

    adstringente(escoou, a) {
        if (escoou === 'rapido') return {
            causa: 'Adstringente e rápido: a água abriu um caminho pelo pó (canalização) e extraiu demais por ali e de menos no resto.',
            ajustes: [
                ajuste('cliques', a.cliques, -1, 'um pouco mais fino deixa o leito mais uniforme'),
            ],
            dica: 'Despeje mais baixo e devagar, no centro, sem acertar a parede do filtro.',
        };
        return {
            causa: 'Adstringência costuma vir de pó muito fino ou de agitar demais: as partículas pequenas extraem além da conta.',
            ajustes: [
                ajuste('cliques', a.cliques, escoou === 'lento' ? 2 : 1, 'mais grosso gera menos pó fino'),
                ajuste('temp', a.temp, -2, 'água mais fria suaviza a extração dos finos'),
            ],
            dica: 'Despeje com menos força e evite mexer o leito além do que a receita pede.',
        };
    },

    sem_graca(escoou, a, k) {
        return {
            causa: 'Sem acidez nem aroma: costuma ser o café (torra antiga) ou a água, mais do que a receita.',
            ajustes: [
                ajuste('temp', a.temp, 2, 'água mais quente realça a acidez'),
                k && ajuste('balanco', k.balanco, 1, 'no 4:6, um primeiro despejo maior puxa para a acidez'),
            ],
            dica: 'Confira a data da torra: o café costuma estar no auge entre 1 e 4 semanas depois dela. Prefira água mineral leve ou filtrada.',
        };
    },
};

// atual: { cliques, temp, razao } — o que está na calculadora agora.
// kasuya: { balanco, forca } quando a receita é o 4:6; null nas demais.
function diagnosticar(sintoma, escoamento, atual, kasuya) {
    const regra = REGRAS[sintoma];
    if (!regra) return null;
    const escoou = ESCOAMENTOS[escoamento] ? escoamento : 'no_tempo';
    const r = regra(escoou, atual || {}, kasuya || null);
    return {
        causa: r.causa,
        ajustes: r.ajustes.filter(Boolean),
        dica: r.dica || '',
    };
}

export { SINTOMAS, ESCOAMENTOS, SEM_ESCOAMENTO, LIMITES, diagnosticar };
