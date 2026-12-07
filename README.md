# BrewCalc

![HTML5](https://img.shields.io/badge/html5-%23E34F26.svg?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/css3-%231572B6.svg?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/javascript-%23323330.svg?style=flat-square&logo=javascript&logoColor=%23F7DF1E)

Uma calculadora interativa e aplicativo de avaliação para receitas de café coado, baseada em métodos de baristas campeões mundiais.

## 🚀 Funcionalidades

- **Calculadora de Preparo**: Suporte para V60, Chemex, Kalita Wave, Origami, Prensa Francesa e AeroPress. Cada passo mostra **quanto despejar e qual o alvo acumulado na balança** — e a soma dos despejos sempre fecha exatamente no total, em qualquer volume. Na AeroPress você informa quanto cabe na câmara (180ml por padrão, como nas genéricas tipo YuroPress); acima disso a receita é preparada com o que cabe e o resto entra como bypass, direto na xícara depois de prensar. A posição (normal ou invertida) segue a do autor da receita até você escolher outra; aí o app adapta só a montagem e a virada, avisa que adaptou, e a posição oficial fica a um toque de distância.
- **Escala fiel**: parta da dose original do autor e ajuste água, café ou proporção; os três permanecem coerentes entre si. A proporção aceita decimais (1:16.7 é 1:16.7, não 1:17) e a que você escolher sobrevive à troca de receita, com a oficial a um toque de distância.
- **Receitas de Campeões**: Inclui métodos consagrados como o 4:6 de Tetsu Kasuya (com controles dedicados de força e balanço, que refazem os despejos na hora) e as técnicas de James Hoffmann.
- **Receitas Customizadas**: Crie, edite e salve suas próprias receitas e passos de extração. Ficam no aparelho e, se você entrar com Google, também no seu Drive.
- **Assistente de Extração (Timer)**: Acompanhamento passo a passo de cada despejo, com contagem regressiva de 3 segundos antes da largada, beep e vibração a cada etapa e tela mantida acesa durante todo o preparo.
- **Não ficou bom? Diagnóstico do sabor**: depois de calcular, conte como a xícara saiu (azeda, amarga, aguada, forte demais, adstringente, sem graça) e como escoou em relação ao tempo previsto. O app diz o que provavelmente aconteceu e sugere **um ajuste por vez**, com o número na mão — "de 18 para 16 cliques", "de 93 para 95°C", "proporção de 1:16.7 para 1:15.7" — e um botão que aplica e refaz a receita. No 4:6 do Kasuya ele usa os próprios controles do método (balanço e força).
- **Seu moedor**: as receitas contam cliques no Timemore C2, mas o app não presume que você usa um. Escolha o seu — Timemore C3, Comandante C40 MK4, 1Zpresso JX ou K-Ultra, KINGrinder K6, Hario Skerton ou o próprio C2 — e o campo de cliques passa a mostrar e ajustar no moedor escolhido, do jeito que se lê nele (ex.: `2.1.0` no JX): o − e o + andam um passo dele, e o resumo da receita, o diagnóstico, a aba Avaliação e o cartão seguem a mesma unidade. Por baixo o app guarda o equivalente em C2. A conversão passa pelo tamanho da partícula em mícrons, com os dados dos gráficos de moagem do [Honest Coffee Guide](https://honestcoffeeguide.com/coffee-grind-size-chart/), e é aproximada: um ponto de partida para ajustar no paladar.
- **Modo foco**: o timer em tela cheia com o passo atual em letra grande (quanto despejar e o alvo na balança), a contagem até o próximo passo e o que vem depois — legível de longe, com a chaleira na mão.
- **Avaliação Sensorial**: Registre notas de prova (Aroma, Doçura, Acidez, Amargor, Sabor, Corpo, Retrogosto) gerando um gráfico de radar interativo, junto de temperatura, moagem e cliques do moedor.
- **Exportação para Stories**: Gere e baixe imagens otimizadas para Instagram Stories (1080x1920) com os detalhes do preparo, do café e o gráfico de avaliação.
- **Interface**: Design responsivo, minimalista e com alternância entre Tema Claro e Escuro.
- **Aba Sobre**: mostra a versão aberta e confere, com internet, se há uma mais nova no ar — para saber no celular se o app que abriu é o último. O que mudou em cada versão fica no [CHANGELOG.md](CHANGELOG.md). A versão é a mesma do `CACHE` do service worker, e os testes reprovam se os dois se separarem.
- **Sincronia com o Google Drive**: entrando com Google, as receitas customizadas e os últimos valores da tela vão para um `BrewCalc.json` no seu Meu Drive, e outro aparelho com a mesma conta recebe as mesmas receitas. O aparelho continua guardando a sua cópia, então sem rede o app abre igual e envia o que mudou quando a rede volta.
- **Funciona offline**: instalável na tela inicial do celular e abre sem rede — pensado para o uso real, com o aparelho ao lado da balança na cozinha.

## 🛠️ Tecnologias Utilizadas

- **HTML5 & CSS3**: Layout limpo usando variáveis CSS e design responsivo, sem dependência de bibliotecas externas.
- **JavaScript Vanilla em módulos ES**: Toda a lógica de cálculo, manipulação de áudio, geração de canvas (gráficos) e salvamento local.
- **APIs do navegador**: os beeps saem de um `<audio>` com o WAV gerado em memória, com a Web Audio API como reserva; Vibration API no celular, Screen Wake Lock API para manter a tela acesa durante o preparo e Canvas 2D para o gráfico de radar e o card de compartilhamento.
- **Gerador de QR próprio**: Implementado no próprio projeto, sem CDN nem pacote externo.

Nenhuma biblioteca, CDN ou fonte remota — e **nenhuma etapa de build**: os módulos ES são carregados direto pelo navegador.

### Organização

`index.html` é só a estrutura da tela. Cada controle declara o que faz (`data-acao`, `data-entrada`, `data-mudanca`) e o `js/app.js` resolve esses nomes contra um mapa de ações — não há handler embutido no HTML.

| Arquivo | Responsabilidade |
| --- | --- |
| `js/app.js` | Liga os controles aos módulos e inicializa. É o único que conhece o HTML inteiro. |
| `js/receitas-dados.js` | As receitas. Conferidas contra a fonte de cada barista — ver `AUDITORIA-RECEITAS.md`. |
| `js/receitas.js` | Motor: transforma o descritor de uma receita em passos concretos. Puro. |
| `js/formato.js` | Formatação e validação (proporção, tempo, escape). Puro. |
| `js/estado.js` | O que o usuário tem selecionado agora: lê os campos e resolve contra a receita. |
| `js/timer.js` | Assistente de extração: contagem, beep, vibração, tela acesa e modo foco. |
| `js/moedores.js` | Os moedores, com a fonte de cada um, e a conversão nos dois sentidos entre o C2 e o moedor da pessoa, passando por µm. Puro. |
| `js/diagnostico.js` | Do sintoma ("azedo e escoou rápido") ao ajuste concreto em cliques, graus, proporção ou controles do 4:6. Puro. |
| `js/cartao.js` | Cartão 1080x1920 e gráfico de radar, em Canvas 2D. |
| `js/compartilhar.js` | Link com a receita embutida no endereço, e o QR correspondente. |
| `js/receitas-custom.js` | Construtor, validação e persistência das receitas do usuário. |
| `js/avaliacao.js` | Os sete atributos de prova e seus sliders. |
| `js/tema.js` | Tema claro/escuro. |
| `js/versao.js` | A versão publicada e a data. O `CACHE` do `sw.js` usa o mesmo número; o histórico fica no `CHANGELOG.md`. |
| `js/sincronia.js` | Regras da sincronia com o Drive: quem mudou, como juntar sem perder receita, leitura do arquivo e do retorno do login. Puro. |
| `js/drive.js` | Login com Google, chamadas à API do Drive e a barra de status. |
| `js/qr.js` | Gerador de QR vendorizado. Tratar como dependência: trocar o bloco inteiro. |

O único recurso externo é o script de contagem de acessos do [GoatCounter](https://www.goatcounter.com/) — sem cookies e sem dados pessoais. Ele é assíncrono, então o app funciona normalmente se for bloqueado ou falhar; para desligar a analytics, basta remover aquela linha do `<head>`. Fora essa chamada, a página não faz nenhuma requisição depois de carregada — a não ser para quem entrou com Google, cujo app conversa direto com o Drive (`www.googleapis.com`). O login não carrega script do Google: a página leva à tela de login e o Google devolve o acesso no endereço.

## 📦 Como Executar

O projeto é 100% *client-side* e não tem etapa de build. Precisa apenas ser **servido por http(s)** — é assim que roda no GitHub Pages, e localmente basta:

```
python3 -m http.server 8000
```

Abrir o `index.html` direto do disco (`file://`) não funciona: os navegadores recusam módulos ES, service worker e Wake Lock fora de contexto seguro.

### Instalar no celular

Abra o site e use "Adicionar à tela de início" (Android: menu do Chrome; iOS: botão de compartilhar no Safari). O app passa a abrir em tela cheia, sem barra de navegador, e **funciona sem rede** — o service worker (`sw.js`) mantém a página em cache.

A atualização é automática: quando há rede, o app busca sempre a versão publicada e só recorre ao cache se a rede falhar. Assim uma correção de receita nunca fica presa numa cópia velha.

### Sincronia com o Google Drive

A barra "Entrar com Google" só aparece com o `CLIENT_ID` preenchido no `js/drive.js`. Para obter um, no [Google Cloud Console](https://console.cloud.google.com/):

1. Crie um projeto e ative a **Google Drive API**.
2. Configure a tela de consentimento OAuth (tipo Externo).
3. Em *Credenciais*, crie um **ID do cliente OAuth** do tipo **Aplicativo da Web**, com a origem JavaScript `https://<usuário>.github.io` e o URI de redirecionamento igual ao endereço do app (ex.: `https://<usuário>.github.io/brewcalc/`).

O ID é público; não há chave secreta. O app pede só o escopo `drive.file`, que dá acesso apenas aos arquivos que ele mesmo criou. O acesso vale uma hora; ao abrir o app depois disso, ele passa pelo Google sem pedir nada e volta com um acesso novo, desde que o navegador continue logado.

## 🧪 Testes

`tests.html` roda no navegador, sem build nem dependências — sirva a pasta e abra o arquivo. São 1655 testes em duas camadas:

- **Lógica pura**, importada direto dos módulos: a soma dos despejos fechando no alvo em todas as receitas e volumes (também com bypass, quando a câmara da AeroPress não comporta a água), o arredondamento da proporção, a escala das doses, a ida e volta do link de compartilhamento a rejeição de payloads de importação malformados, as regras da sincronia com o Drive, a onda do bipe do timer (cabeçalho, duração, volume e frequência dos três tons), a direção e os limites de cada ajuste do diagnóstico do sabor, a faixa de cada moedor e a conversão conferidas contra a tabela de métodos da fonte, a presença de todo módulo na lista offline do service worker e a amarra entre a versão do app e o `CACHE` do service worker.
- **Tela**, contra o `index.html` real num iframe: que todo `data-acao` declarado no HTML resolve para uma função (e o inverso, que não há ação órfã no mapa), que um clique de verdade atravessa a delegação e chega ao efeito esperado, a regressão da dose original do autor ao trocar de aparelho, o diagnóstico aplicando o ajuste e refazendo a receita, o modo foco acompanhando o timer e a sincronia de ponta a ponta contra um Drive de mentira.
