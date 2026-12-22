# O Jogos Reborn

Reconstrução independente e de código aberto do portal **O Jogos** (`ojogos.com.br`), feita para preservar o catálogo, a organização das categorias e a experiência de navegação de um dos portais de jogos mais tradicionais do Brasil.

O site é estático: HTML, CSS e JavaScript puros, sem rastreadores, sem jQuery, sem frameworks e sem build obrigatório. Os jogos são executados a partir do embed oficial do provedor original (GameDistribution/Azerion), exatamente como no site de origem.

![Página inicial do O Jogos Reborn](docs/screenshot-home.png)

| Categoria | Página de jogo | Celular |
|---|---|---|
| ![Categoria](docs/screenshot-category.png) | ![Jogo](docs/screenshot-game.png) | ![Mobile](docs/screenshot-mobile.png) |

## Números

| | |
|---|---|
| Jogos catalogados | **5.767** |
| Categorias | **424** |
| Grupos de categorias | 16 |
| Páginas estáticas geradas | **6.198** |
| Jogos com player incorporado | **5.765** (99,97%) |
| Dependências de produção | **0** |

## Como jogar

### Na web (pasta do site)

```bash
npm start            # http://127.0.0.1:4181/
```

Ou simplesmente abra `Iniciar O Jogos.bat` (Windows) / `./iniciar-o-jogos.sh` (Linux/macOS).

O site é 100% estático e pode ser publicado em qualquer hospedagem (Apache, Nginx, Netlify, Cloudflare Pages, GitHub Pages). Um servidor local é necessário apenas porque a busca e o catálogo são carregados via `fetch`.

### Desktop

```bash
npm i -D electron electron-builder
npm run desktop          # abre a janela
npm run dist:desktop     # gera o instalador/portátil .exe com ícone
```

A janela abre o mesmo site servido por um servidor interno em `127.0.0.1` (arquivo `desktop/main.cjs`).

### Android

A arquitetura é compatível com empacotamentos WebView (Capacitor/Cordova): todo o site usa caminhos relativos, sem servidor de aplicação, com `manifest.webmanifest` e service worker prontos para PWA (instalável pelo navegador do Android).

Os ícones do APK já estão gerados em `android/app/src/main/res/` (mipmaps + adaptive icon). Veja [android/README.md](android/README.md) para os comandos de empacotamento.

### Ícones

O `.ico` do EXE (`build/icon.ico`, 16→256 px) e os ícones do APK/PWA saem de uma única imagem:

```bash
npm run icons -- "caminho\icone.png"
```

## Funcionalidades

- **Catálogo completo** com nome, descrição, categorias, capa 200×120 e identificador do jogo original.
- **Home fiel** à estrutura do original: Jogos Recomendados, Nossos Jogos, Jogos em Destaque, Try Now, Jogos Novos e Jogos Populares.
- **424 categorias** com a mesma hierarquia em 16 grupos (Ação, Aventura, Quebra-Cabeça, Meninas, Multiplayer…).
- **Busca instantânea** sem diferenciar acentos nem maiúsculas, com filtro por categoria e destaque do termo.
- **Favoritos** e **jogados recentemente**, salvos em `localStorage` (mesmas chaves do comportamento clássico do portal, isoladas por prefixo).
- **Player** com botão “Jogar agora”, tela cheia (tecla <kbd>F</kbd>), reinício e foco de teclado no jogo.
- **Tela de jogo** com curtidas reais (“% dos jogadores gostam”), categorias clicáveis, descrição completa preservada (incluindo “Como jogar” e “Controlos”) e jogos semelhantes.
- **Layout responsivo**: 3 colunas no desktop, 2 no tablet, 1 no celular, com menu hambúrguer.
- **PWA/offline**: páginas, catálogo e capas ficam em cache; o catálogo navega offline depois da primeira visita.
- **Carregamento sob demanda**: as capas usam `loading="lazy"`, os dados são fatiados por categoria (`data/cat/*.json`) e o índice de busca só é baixado na página de busca.

## Estrutura do projeto

```
index.html                       home
jogo/<slug>/index.html           uma página por jogo (mesmos slugs do original)
jogos/index.html                 todas as categorias
jogos/<categoria>/index.html     uma página por categoria
busca/ favoritos/ recentes/ sobre/
assets/css/app.css               identidade visual (vermelho #d50000, azul #438afe, Dosis)
assets/js/core.js                cabeçalho, rodapé, cartões, favoritos, histórico
assets/js/home.js                seções da home
assets/js/category.js            grade, ordenação e paginação das categorias
assets/js/game.js                player, tela cheia e semelhantes
assets/js/search.js              busca local
assets/js/library.js             favoritos e recentes
assets/fonts/                    Dosis e Open Sans (woff2, uso offline)
assets/img/                      ícones e capas baixadas
data/                            catálogo, busca e dados por categoria
sw.js  manifest.webmanifest      PWA e cache offline
_build/                          pipeline de coleta e geração
tools/                           servidor local e download de capas
desktop/                         shell opcional em Electron
```

## Pipeline de preservação

```bash
node _build/crawl.mjs sitemaps    # lê sitemap_games/sitemap_categories do original
node _build/crawl.mjs taxonomy    # hierarquia de /todasascategorias (16 grupos)
node _build/crawl.mjs games       # metadados de cada /jogo/<slug>
node _build/crawl.mjs cats        # nomes e ordem de cada categoria
node _build/crawl.mjs rankings    # ordem real de "populares" e "novos"
node _build/build.mjs             # gera data/*.json e todas as páginas
node tools/fetch-images.mjs       # baixa as capas para uso offline
node _build/test.mjs              # testes de fumaça no navegador (CDP)
```

A coleta é respeitosa: requisições sequenciais com pausa, `robots.txt` respeitado, sem contornar autenticação, DRM, anúncios ou qualquer proteção de acesso.

## O que foi preservado

- **Identidade visual**: barra vermelha `#d50000`, títulos azuis `#438afe` em Dosis caixa-alta, cartões com capa 200×120 e cantos arredondados, coluna lateral de categorias relacionadas, rodapé em vermelho escuro.
- **Organização do catálogo**: os mesmos nomes de categorias, a mesma hierarquia em grupos e a mesma ordem relativa dos jogos populares.
- **Conteúdo editorial**: descrições em português, seções de instruções e controles, e o percentual de aprovação de cada jogo.
- **URLs equivalentes**: `/jogo/<slug>/` e `/jogos/<categoria>/`, como no original.
- **Arte dos jogos**: capas no formato original (200×120) baixadas do CDN do provedor e guardadas localmente.

## O que não é redistribuído

Os binários dos jogos **não** são copiados nem redistribuídos. Cada jogo é carregado do embed oficial do provedor (`html5.gamedistribution.com` ou do domínio do próprio desenvolvedor), com a mesma URL usada pelo site original. Isso mantém os jogos funcionando com seus anúncios e contratos de distribuição intactos — e respeita os direitos dos desenvolvedores.

Jogos que deixaram de existir no provedor continuam catalogados, com a página preservada e um link para o registro original.

## Compatibilidade

| Plataforma | Status |
|---|---|
| Chrome / Edge / Brave (Windows, Linux, Android) | ✅ |
| Firefox (Windows, Linux, Android) | ✅ |
| Safari (macOS, iOS) | ✅ (tela cheia usa a API do Safari quando disponível) |
| Electron (desktop) | ✅ |
| WebView Android | ✅ (arquitetura estática e relativa) |

## Testes

`node _build/test.mjs` sobe um navegador headless via CDP e verifica na prática: cartões da home, favoritos gravados no `localStorage`, busca com destaque, ordenação A–Z, paginação, categorias relacionadas, player injetando o iframe do provedor, páginas de favoritos/recentes e ausência de rolagem horizontal no celular.

## Créditos e aviso legal

Projeto de preservação digital **sem fins comerciais**, sem afiliação com a Azerion, a GameDistribution ou os desenvolvedores dos jogos.

- Marca, catálogo, textos e imagens originais: [ojogos.com.br](https://www.ojogos.com.br/) (Azerion / GameDistribution).
- Cada jogo pertence ao seu respectivo autor/estúdio.
- Tipografia: [Dosis](https://fonts.google.com/specimen/Dosis) e [Open Sans](https://fonts.google.com/specimen/Open+Sans), licença SIL Open Font License.

Se algum detentor de direitos quiser remover conteúdo deste espelho, basta abrir uma issue.
