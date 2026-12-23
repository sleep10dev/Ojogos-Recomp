/* Publica uma release no GitHub com os binários do app (APK e, se existirem, os EXE).
   O token vem do credential helper do git (nunca é impresso).
   Uso: node _build/release.mjs v1.1.0 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "sleep10dev/Ojogos-Recomp";
const TAG = process.argv[2] || "v1.1.1";
const VERSION = TAG.replace(/^v/, "");

/* ---------------------------------------------------------------- token */

const cred = execFileSync("git", ["credential", "fill"], {
  input: "protocol=https\nhost=github.com\n\n",
  encoding: "utf8",
});
const token = (cred.match(/^password=(.+)$/m) || [])[1];
if (!token) {
  console.error("nenhuma credencial do GitHub encontrada");
  process.exit(1);
}
const auth = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "ojogos-reborn-release" };

/* -------------------------------------------------------------- arquivos */

const desktopDir = path.join(ROOT, "dist", "desktop");
const desktopFiles = fs.existsSync(desktopDir)
  ? fs
      .readdirSync(desktopDir)
      .filter((f) => f.endsWith(".exe") && f.includes(VERSION))
      .map((f) => ({
        file: path.posix.join("dist", "desktop", f),
        label: /setup|instalador/i.test(f) ? "O Jogos Reborn — Windows (instalador)" : "O Jogos Reborn — Windows (portátil)",
      }))
  : [];

const files = [
  { file: "dist/OJogosReborn.apk", label: "O Jogos Reborn — Android (APK)" },
  ...desktopFiles,
].filter((f) => fs.existsSync(path.join(ROOT, f.file)));

if (!files.length) {
  console.error("nenhum binário em dist/ — rode tools/build-android.sh");
  process.exit(1);
}

const sums = files.map((f) => {
  const buf = fs.readFileSync(path.join(ROOT, f.file));
  return `${crypto.createHash("sha256").update(buf).digest("hex")}  ${path.basename(f.file)}`;
});
fs.writeFileSync(path.join(ROOT, "dist", "SHA256SUMS.txt"), sums.join("\n") + "\n");

const body = `O Jogos Reborn **${VERSION}** — espelho preservado do ojogos.com.br com 5.767 jogos e 424 categorias.

## Principais melhorias

- **Controles virtuais no Android**: direcional multitouch e botões de ação que enviam \`keydown\`/\`keyup\`
  reais ao jogo, como um teclado físico. Corridas, plataformas, jogos de tiro e de ação — que antes só
  funcionavam com teclado — passam a ser jogáveis no celular.
- **Layout de controles por jogo**: o projeto classifica o catálogo e escolhe o preset (setas + ação, WASD
  ou nenhum controle). Jogos de toque continuam limpos, sem botões sobre a tela.
- **Jogo em camada própria**: cada jogo abre em tela cheia sobre o site; voltar devolve a página de origem
  sem recarregar a home, e o botão voltar do aparelho sai do jogo em vez de fechar o app.
- **Tela cheia de verdade no app**: o WebView agora trata \`onShowCustomView\`, então o botão de tela cheia
  do site funciona dentro do aplicativo.
- **Links externos** abrem no navegador do aparelho em vez de sair do aplicativo.

## Correções

- **Palco do jogo estourava a largura no celular** (634 px numa tela de 412 px): o quadro do jogo agora
  respeita a viewport e o cabeçalho não extrapola em telas estreitas.
- Botão de tela cheia não fazia nada no app (WebView sem \`WebChromeClient\` de tela cheia).
- Links externos (rodapé, provedor) sequestravam a WebView e o site ficava sem como voltar.
- Jogos podiam abrir sem foco de teclado; agora o app foca o jogo ao carregar e a cada toque nos controles.
- Service worker era registrado numa origem não segura dentro do app; agora é ignorado e os arquivos vêm
  direto dos assets.

## Android

- Classificação do catálogo: **2.089 jogos de teclado**, **881 mistos** e **2.797 de toque**.
- Página de teste dos controles embutida em \`/player/selftest.html\`, mostrando cada tecla pressionada.
- Painel ⚙ para trocar o layout, recarregar o jogo e abrir no navegador; a escolha fica salva por jogo.
- Tela sempre ligada durante o jogo, rolagem horizontal eliminada, área segura (entalhe) respeitada.
- Interface: palco do jogo mais alto no celular, alvos de toque maiores e fim do atraso de 300 ms nos toques.

## Compatibilidade

- Android 6.0+ (minSdk 23, targetSdk 36), sem dependência de Google Play Services.
- Catálogo, categorias e capas funcionam offline; os jogos carregam do embed oficial do provedor e pedem internet.
- Windows, macOS, Linux e navegadores modernos seguem iguais à 1.0.0 — nada muda para quem joga no desktop.

## Instalação

1. Baixe \`OJogosReborn.apk\`.
2. Ao instalar, permita "instalar de origem desconhecida" para o app de download ou de arquivos.
3. Abra o O Jogos, escolha um jogo e toque em **Jogar agora**. O ⚙ troca o layout dos controles.

## Problemas conhecidos

- A assinatura do APK é a mesma da 1.0.0, então a atualização instala por cima.
- Alguns jogos do provedor exibem anúncios próprios e podem abrir uma nova aba; no app isso é bloqueado de propósito.
- Alguns títulos mais antigos só aceitam mouse: use o ⚙ → "Abrir no navegador".
- O APK é gerado sem Gradle (aapt2 + d8 + apksigner) e não é publicado na Play Store.

## Integridade

\`SHA256SUMS.txt\` traz o hash de cada arquivo (confira com \`certutil -hashfile <arquivo> SHA256\`).

Os jogos, marcas e imagens pertencem aos seus respectivos autores; este projeto não redistribui os arquivos dos jogos.`;

console.log(`> criando release ${TAG} em ${REPO}`);
let release;
const existing = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${TAG}`, { headers: auth });
if (existing.ok) {
  release = await existing.json();
  console.log(`  release já existia (id ${release.id}); reutilizando`);
} else {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases`, {
    method: "POST",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify({
      tag_name: TAG,
      target_commitish: "main",
      name: `O Jogos Reborn ${TAG}`,
      body,
      draft: false,
      prerelease: false,
    }),
  });
  if (!res.ok) {
    console.error("falha ao criar a release:", res.status, await res.text());
    process.exit(1);
  }
  release = await res.json();
  console.log(`  criada: ${release.html_url}`);
}

/* -------------------------------------------------------------- uploads */

const uploadUrl = (name) =>
  `https://uploads.github.com/repos/${REPO}/releases/${release.id}/assets?name=${encodeURIComponent(name)}`;

const assets = [...files.map((f) => path.join(ROOT, f.file)), path.join(ROOT, "dist", "SHA256SUMS.txt")];

for (const file of assets) {
  const name = path.basename(file);
  const size = fs.statSync(file).size;
  const already = (release.assets || []).some((a) => a.name === name);
  if (already) {
    console.log(`  já publicado: ${name}`);
    continue;
  }
  console.log(`> enviando ${name} (${(size / 1024 / 1024).toFixed(0)} MB)`);
  const buf = fs.readFileSync(file);
  const res = await fetch(uploadUrl(name), {
    method: "POST",
    headers: { ...auth, "content-type": "application/octet-stream", "content-length": String(size) },
    body: buf,
  });
  if (!res.ok) {
    console.error(`  falhou: ${res.status} ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
  const asset = await res.json();
  console.log(`  ok: ${asset.browser_download_url}`);
}

console.log(`\nrelease publicada: ${release.html_url}`);
