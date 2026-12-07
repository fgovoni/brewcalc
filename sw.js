// Service worker do BrewCalc — faz o app abrir sem rede.
//
// "Rede" aqui é o servidor de verdade, e não o cache HTTP do navegador: o GitHub
// Pages serve tudo com max-age=600, e um fetch comum aceitava uma cópia de até 10
// minutos. Logo depois de publicar, o index.html chegava novo e o app.js e o CSS
// vinham velhos — a tela nova sem os botões que o JS novo desenha. Com
// cache: 'no-cache' o navegador sempre pergunta ao servidor (um 304 pequeno quando
// nada mudou), então HTML, JS e CSS chegam sempre da mesma versão.
//
// Estratégia deliberadamente conservadora quanto à atualização: as receitas e os
// cálculos são o produto, então uma versão velha presa em cache é pior do que uma
// espera de alguns milissegundos. Por isso a navegação vai PRIMEIRO à rede e só cai
// no cache se ela falhar — online você sempre vê a versão publicada; offline, a
// última que funcionou.

// Acompanha a VERSAO do js/versao.js — é o mesmo número, e o tests.html confere.
// Subir a versão do app passa a limpar o cache antigo por construção.
const CACHE = 'brewcalc-v6';

// O app inteiro cabe nesta lista: o HTML, a folha de estilo, os módulos, o manifesto
// e os ícones. Módulo novo em js/ precisa entrar aqui, senão o app deixa de abrir
// offline — nada quebra online, o que torna o esquecimento fácil de não notar.
// Caminhos relativos para funcionar em qualquer subdiretório do GitHub Pages.
const ARQUIVOS = [
    './',
    './index.html',
    './css/estilo.css',
    './js/qr.js',
    './js/formato.js',
    './js/versao.js',
    './js/receitas.js',
    './js/receitas-dados.js',
    './js/compartilhar.js',
    './js/timer.js',
    './js/diagnostico.js',
    './js/moedores.js',
    './js/receitas-custom.js',
    './js/estado.js',
    './js/avaliacao.js',
    './js/cartao.js',
    './js/tema.js',
    './js/sincronia.js',
    './js/drive.js',
    './js/app.js',
    './manifest.webmanifest',
    './icon.svg',
    './icon-192.png',
    './icon-512.png'
];

self.addEventListener('install', evento => {
    evento.waitUntil(
        caches.open(CACHE)
            .then(cache => cache.addAll(ARQUIVOS))
            // Um ícone que falhe não deve impedir o app de ficar disponível offline
            .catch(() => undefined)
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', evento => {
    evento.waitUntil(
        caches.keys()
            .then(nomes => Promise.all(
                nomes.filter(n => n !== CACHE).map(n => caches.delete(n))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', evento => {
    const req = evento.request;

    // Só GET entra em cache
    if (req.method !== 'GET') return;

    // Deixa passar direto o que é de outra origem — a contagem de acessos do
    // GoatCounter e as chamadas ao Google Drive, que não devem ser cacheadas nem
    // enfileiradas para depois
    if (new URL(req.url).origin !== self.location.origin) return;

    // Navegação (abrir o app): rede primeiro, cache como rede de segurança
    if (req.mode === 'navigate') {
        evento.respondWith(
            fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
                .then(resposta => {
                    const copia = resposta.clone();
                    caches.open(CACHE).then(c => c.put('./index.html', copia));
                    return resposta;
                })
                .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
        );
        return;
    }

    // Código (HTML, JS, CSS): mesma regra da navegação, e pelo mesmo motivo. Um
    // módulo velho servido do cache junto de um index.html novo é a versão pior do
    // problema que a navegação já evita: em vez de o app inteiro estar velho, ele
    // fica *misturado* — metade nova, metade antiga. Só ícone e manifesto, que na
    // prática não mudam, seguem no caminho rápido do cache.
    if (/\.(js|css|html)$/.test(new URL(req.url).pathname)) {
        evento.respondWith(
            fetch(req, { cache: 'no-cache' })
                .then(resposta => {
                    if (resposta && resposta.ok) {
                        const copia = resposta.clone();
                        caches.open(CACHE).then(c => c.put(req, copia));
                    }
                    return resposta;
                })
                .catch(() => caches.match(req))
        );
        return;
    }

    // Demais recursos próprios (ícones, manifesto): responde do cache na hora e
    // atualiza em segundo plano para a próxima abertura
    evento.respondWith(
        caches.match(req).then(cacheada => {
            const daRede = fetch(req)
                .then(resposta => {
                    if (resposta && resposta.ok) {
                        const copia = resposta.clone();
                        caches.open(CACHE).then(c => c.put(req, copia));
                    }
                    return resposta;
                })
                .catch(() => cacheada);
            return cacheada || daRede;
        })
    );
});
