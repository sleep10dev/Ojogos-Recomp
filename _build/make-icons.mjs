/* Gera o conjunto de ícones do app (APK, EXE, PWA e favicon) a partir de uma
   imagem quadrada, usando o navegador headless para redimensionar.
   Uso: node _build/make-icons.mjs "C:\\caminho\\icone.png" */

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = process.argv[2] || path.join(ROOT, "_build", "tmp", "source-icon.png");
const EDGE = process.env.EDGE || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9421;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!fs.existsSync(SOURCE)) {
  console.error(`imagem de origem não encontrada: ${SOURCE}`);
  process.exit(1);
}

const OUT = {
  icons: path.join(ROOT, "assets", "icons"),
  img: path.join(ROOT, "assets", "img"),
  android: path.join(ROOT, "android", "app", "src", "main", "res"),
  build: path.join(ROOT, "build"),
};
for (const dir of Object.values(OUT)) fs.mkdirSync(dir, { recursive: true });

/* --------------------------------------------------------- render via CDP */

const dataUrl = `data:image/png;base64,${fs.readFileSync(SOURCE).toString("base64")}`;
const profile = path.join(ROOT, "_build", "tmp", "icon-profile");
fs.mkdirSync(profile, { recursive: true });
const browser = spawn(
  EDGE,
  ["--headless=new", "--disable-gpu", "--disable-web-security", "--no-first-run",
   `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"],
  { stdio: "ignore" }
);

let up = false;
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) { up = true; break; }
  } catch {}
  await sleep(250);
}
if (!up) {
  browser.kill();
  console.error("navegador headless indisponível");
  process.exit(1);
}

const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let msgId = 0;
const waiting = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && waiting.has(msg.id)) {
    const { resolve, reject } = waiting.get(msg.id);
    waiting.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++msgId;
    waiting.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
await send("Page.enable");
await send("Runtime.enable");

/**
 * size: lado final; pad: fração de respiro (0-0.4); round: recorte circular;
 * bg: cor de fundo (null = transparente)
 */
async function render(size, { pad = 0, round = false, bg = null, radius = 0 } = {}) {
  const { result } = await send("Runtime.evaluate", {
    expression: `(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(dataUrl)};
      await img.decode();
      const S = ${size};
      const c = document.createElement('canvas');
      c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      if (${bg ? JSON.stringify(bg) : "null"}) { ctx.fillStyle = ${JSON.stringify(bg || "#fff")}; ctx.fillRect(0, 0, S, S); }
      // recorte (círculo ou cantos arredondados)
      const radius = ${round ? "S/2" : `S * ${radius}`};
      if (radius > 0) {
        ctx.beginPath();
        ctx.moveTo(radius, 0);
        ctx.lineTo(S - radius, 0); ctx.quadraticCurveTo(S, 0, S, radius);
        ctx.lineTo(S, S - radius); ctx.quadraticCurveTo(S, S, S - radius, S);
        ctx.lineTo(radius, S); ctx.quadraticCurveTo(0, S, 0, S - radius);
        ctx.lineTo(0, radius); ctx.quadraticCurveTo(0, 0, radius, 0);
        ctx.closePath();
        ctx.clip();
      }
      const inner = S * (1 - 2 * ${pad});
      const x = (S - inner) / 2;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x, x, inner, inner);
      return c.toDataURL('image/png');
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  const base64 = result.value.split(",")[1];
  return Buffer.from(base64, "base64");
}

/* ---------------------------------------------------------------- arquivos */

const saved = [];
const write = (file, buf) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  saved.push(`${path.relative(ROOT, file)} (${Math.round(buf.length / 1024)} KB)`);
};

// web / PWA
const webSizes = [16, 24, 32, 48, 64, 128, 180, 192, 256, 384, 512, 1024];
const pngs = new Map();
for (const size of webSizes) {
  const buf = await render(size);
  pngs.set(size, buf);
  write(path.join(OUT.icons, `icon-${size}.png`), buf);
}
// máscara PWA: área segura de 80%
write(path.join(OUT.icons, "icon-maskable-512.png"), await render(512, { pad: 0.1, bg: "#c98b3f" }));
// cantos arredondados para o desktop e o site
write(path.join(OUT.icons, "icon-rounded-512.png"), await render(512, { radius: 0.22 }));
write(path.join(OUT.img, "icon-192.png"), pngs.get(192));
write(path.join(OUT.img, "icon-512.png"), pngs.get(512));

// favicon
write(path.join(OUT.img, "favicon-32.png"), pngs.get(32));
write(path.join(OUT.img, "favicon-16.png"), pngs.get(16));
write(path.join(OUT.img, "apple-touch-icon.png"), await render(180, { radius: 0.22, bg: "#c98b3f" }));

// Windows (.ico multi-resolução) — também usado pelo electron-builder
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
const icoImages = [];
for (const size of icoSizes) icoImages.push({ size, buf: pngs.get(size) || (await render(size)) });
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(icoImages.length, 4);
const entries = [];
let offset = 6 + 16 * icoImages.length;
for (const { size, buf } of icoImages) {
  const e = Buffer.alloc(16);
  e.writeUInt8(size >= 256 ? 0 : size, 0);
  e.writeUInt8(size >= 256 ? 0 : size, 1);
  e.writeUInt8(0, 2);
  e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(buf.length, 8);
  e.writeUInt32LE(offset, 12);
  offset += buf.length;
  entries.push(e);
}
const ico = Buffer.concat([header, ...entries, ...icoImages.map((i) => i.buf)]);
write(path.join(OUT.build, "icon.ico"), ico);
write(path.join(OUT.img, "favicon.ico"), ico);
write(path.join(OUT.build, "icon.png"), pngs.get(512));

// Android (Capacitor / Cordova / Android Studio)
const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [density, size] of Object.entries(densities)) {
  write(path.join(OUT.android, `mipmap-${density}`, "ic_launcher.png"), await render(size, { radius: 0.22 }));
  write(path.join(OUT.android, `mipmap-${density}`, "ic_launcher_round.png"), await render(size, { round: true, pad: 0.09 }));
  write(path.join(OUT.android, `mipmap-${density}`, "ic_launcher_foreground.png"), await render(Math.round(size * 2.25), { pad: 0.18 }));
}
// adaptive icon (Android 8+)
const adaptive = (shape) =>
  `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>`;
write(path.join(OUT.android, "mipmap-anydpi-v26", "ic_launcher.xml"), Buffer.from(adaptive(), "utf8"));
write(path.join(OUT.android, "mipmap-anydpi-v26", "ic_launcher_round.xml"), Buffer.from(adaptive(), "utf8"));
write(
  path.join(OUT.android, "values", "ic_launcher_background.xml"),
  Buffer.from(
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#C98B3F</color>
</resources>
`,
    "utf8"
  )
);

// Play Store
write(path.join(ROOT, "assets", "icons", "play-store-512.png"), pngs.get(512));

ws.close();
browser.kill();

console.log(`${saved.length} arquivos gerados:`);
for (const line of saved) console.log("  " + line);
