/* Publica uma release no GitHub com os binários do app (APK e EXE).
   O token vem do credential helper do git (nunca é impresso).
   Uso: node _build/release.mjs v1.0.0 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "sleep10dev/Ojogos-Recomp";
const TAG = process.argv[2] || "v1.0.0";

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

const files = [
  { file: "dist/OJogosReborn.apk", label: "O Jogos Reborn — Android (APK)" },
  { file: "dist/desktop/OJogosReborn-portable-1.0.0.exe", label: "O Jogos Reborn — Windows (portátil)" },
  { file: "dist/desktop/OJogosReborn-setup-1.0.0.exe", label: "O Jogos Reborn — Windows (instalador)" },
].filter((f) => fs.existsSync(path.join(ROOT, f.file)));

if (!files.length) {
  console.error("nenhum binário em dist/ — rode tools/build-android.sh e npm run dist:desktop");
  process.exit(1);
}

const sums = files.map((f) => {
  const buf = fs.readFileSync(path.join(ROOT, f.file));
  return `${crypto.createHash("sha256").update(buf).digest("hex")}  ${path.basename(f.file)}`;
});
fs.writeFileSync(path.join(ROOT, "dist", "SHA256SUMS.txt"), sums.join("\n") + "\n");

const body = `Binários do **O Jogos Reborn** — espelho preservado do ojogos.com.br com ${"5.767"} jogos e 424 categorias.

## Android (APK)

- \`OJogosReborn.apk\` — WebView com o site completo embutido (catálogo e capas offline).
- Requisitos: Android 6.0+ (minSdk 23). Toque em "Instalar" e permita a origem desconhecida.
- Os jogos em si carregam do embed oficial do provedor e precisam de internet, como no site original.

## Windows (EXE)

- \`OJogosReborn-setup-1.0.0.exe\` — instalador (cria atalho no menu iniciar e na área de trabalho).
- \`OJogosReborn-portable-1.0.0.exe\` — versão portátil, sem instalação (extrai e abre).
- Não assinado digitalmente: o SmartScreen pode pedir "Mais informações → Executar assim mesmo".
- Versão testada: Windows 10/11 x64.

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
