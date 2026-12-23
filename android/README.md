# App Android — arquitetura e empacotamento

O APK é uma WebView com o site inteiro embutido em `assets/www` (catálogo, páginas e capas),
mais uma segunda WebView em camada própria para rodar os jogos em tela cheia com controles
virtuais. Não usa Gradle nem Capacitor: `tools/build-android.sh` monta o APK com
`aapt2`, `javac`, `d8`, `zipalign` e `apksigner` das build-tools.

## Como o site é servido

`MainActivity.shouldInterceptRequest` responde `http://www.ojogos.com.br/<caminho>` com os
arquivos de `assets/www`, então os caminhos relativos do site, o `fetch()` do catálogo e os
`<script>` funcionam como no navegador, sem servidor local.

## Como o jogo é executado

O embed do provedor (`html5.gamedistribution.com`) roda dentro de um iframe de outra origem.
Por isso JavaScript não consegue simular teclas nele: os controles virtuais são nativos e
injetam `KeyEvent` no `WebView` do jogo (`WebView.dispatchKeyEvent`), o mesmo caminho de um
teclado físico. O evento chega ao documento em foco — inclusive ao iframe do jogo — como
`keydown`/`keyup` confiáveis.

| Elemento | Tecla enviada |
|---|---|
| Direcional (setas) | `DPAD_UP`, `DPAD_RIGHT`, `DPAD_DOWN`, `DPAD_LEFT` |
| Direcional (preset WASD) | `W`, `D`, `S`, `A` |
| A | `SPACE` |
| B | `ENTER` |
| X | `Z` |
| Y | `SHIFT_LEFT` |

- O direcional aceita multitouch e troca de direção arrastando o dedo.
- O layout sugerido vem de `assets/js/controls-map.js` (nome + categorias do jogo) e é enviado
  pelo site via bridge `OJNative.play(url, slug, nome, preset)`; o jogador pode trocar no ⚙
  e a escolha fica salva por jogo em `SharedPreferences` (`ojogos`).
- Jogos classificados como toque abrem sem controles sobre a tela; o ⚙ continua disponível.
- O ⚙ também oferece "Recarregar" e "Abrir no navegador" para jogos que falhem no WebView.

## Bridge `OJNative`

| Método | Efeito |
|---|---|
| `play(url, slug, nome, preset)` | abre o jogo na camada de jogo |
| `exit()` | fecha o jogo e volta ao site |
| `restart()` | recarrega o jogo |
| `pad()` | abre/fecha o painel de controles |
| `isApp()`, `version()`, `game()` | identificação |
| `open(url)` | abre um link no navegador do aparelho |

O bridge só existe na WebView do site — a WebView do jogo não tem acesso a ele.

## Verificar os controles no aparelho

```bash
adb install -r dist/OJogosReborn.apk
# abre a página de teste (mostra keydown/keyup de cada botão):
adb shell am start -n ai.reborn.ojogos/.MainActivity --ez selftest true
# abre direto uma página do site:
adb shell am start -n ai.reborn.ojogos/.MainActivity --es url /jogo/2048/
```

Também dá para abrir `/player/selftest.html` pelo próprio app.

## Gerar o APK

```bash
bash tools/build-android.sh
```

Saída: `dist/OJogosReborn.apk` (assinado com `android/android-keys/ojogos.keystore`,
que **não** vai para o repositório). Versão em `android/app/src/main/AndroidManifest.xml`
(`versionCode` / `versionName`) e em `MainActivity.VERSION`.

Requisitos: JDK 11+, Android SDK com `build-tools` e `platforms`, Python 3 (empacotamento do
`classes.dex`).

## Ícones

Tudo é gerado a partir de uma única imagem quadrada (1000×1000) com:

```bash
node _build/make-icons.mjs "C:\Users\User\Downloads\Projetos\Icones\Icone Ojogo.png"
```

| Destino | Arquivos |
|---|---|
| Windows (EXE) | `build/icon.ico` (16, 24, 32, 48, 64, 128, 256 px) |
| Electron / Linux / macOS | `build/icon.png` (512 px) — o electron-builder converte para `.icns` no macOS |
| Android (APK) | `android/app/src/main/res/mipmap-*/ic_launcher.png`, `ic_launcher_round.png` e `ic_launcher_foreground.png` (adaptive icon, Android 8+) |
| PWA / atalhos | `assets/icons/icon-*.png` (16→1024), `icon-maskable-512.png` |
| Site | `assets/img/favicon.ico`, `favicon-16.png`, `favicon-32.png`, `apple-touch-icon.png` |

## Testes

```bash
npm test                    # site: navegação, busca, favoritos, jogos, mobile, bridge do app
node _build/test-key-routing.mjs   # teclas do sistema chegam a um iframe de outra origem
```

O segundo teste é o que valida o mecanismo dos controles virtuais fora do aparelho: injeta
teclas pelo caminho de entrada do navegador (o mesmo do WebView) e confirma `keydown` e
`keyup` dentro de um iframe cross-origin em foco.
