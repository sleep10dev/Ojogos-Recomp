# Ícones do app

Tudo aqui é gerado a partir de uma única imagem quadrada (1000×1000) com:

```bash
node _build/make-icons.mjs "C:\Users\User\Downloads\Projetos\Icones\Icone Ojogo.png"
```

## O que é gerado

| Destino | Arquivos |
|---|---|
| Windows (EXE) | `build/icon.ico` (16, 24, 32, 48, 64, 128, 256 px) |
| Electron / Linux / macOS | `build/icon.png` (512 px) — o electron-builder converte para `.icns` no macOS |
| Android (APK) | `android/app/src/main/res/mipmap-*/ic_launcher.png`, `ic_launcher_round.png` e `ic_launcher_foreground.png` (adaptive icon, Android 8+) |
| PWA / atalhos | `assets/icons/icon-*.png` (16→1024), `icon-maskable-512.png` |
| Site | `assets/img/favicon.ico`, `favicon-16.png`, `favicon-32.png`, `apple-touch-icon.png` |

## Ligando o ícone no APK

Este repositório é a versão web; os ícones já estão nas pastas que o Android espera
(`android/app/src/main/res/`). Para gerar o APK:

```bash
npm i -D @capacitor/core @capacitor/cli @capacitor/android
npx cap init "O Jogos Reborn" com.ojogos.reborn --web-dir=.
npx cap add android          # cria o projeto nativo
# copie as pastas de ícone deste repositório para o projeto criado
cp -r android/app/src/main/res/mipmap-* android/app/src/main/res/values \
      <projeto-android>/app/src/main/res/
npx cap sync android
cd android && ./gradlew assembleDebug
```

O `applicationId` e o nome do app ficam em `android/app/build.gradle` e
`android/app/src/main/res/values/strings.xml`. O ícone já está registrado no
`AndroidManifest.xml` padrão (`android:icon="@mipmap/ic_launcher"`).

## Ligando o ícone no EXE

O `electron-builder.yml` já aponta para `build/icon.ico`:

```bash
npm i -D electron electron-builder
npm run dist:desktop        # gera dist/desktop/OJogosReborn-setup-*.exe
```

A janela do Electron também usa esse `.ico` (`desktop/main.cjs`).
