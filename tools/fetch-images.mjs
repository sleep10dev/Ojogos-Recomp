#!/usr/bin/env node
/* Baixa e normaliza as capas (200×120) de todos os jogos para assets/img/thumbs/.
   Usa um navegador headless para baixar e redimensionar (JPEG 200×120, ~10 KB),
   o que mantém o acervo pequeno e 100% disponível offline.
   Uso: node tools/fetch-images.mjs [--limit N] */

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEST = path.join(ROOT, "assets", "img", "thumbs");
const CATALOG = path.join(ROOT, "data", "catalog.json");
const EDGE =
  process.env.EDGE || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9411;

if (!fs.existsSync(CATALOG)) {
  console.error("data/catalog.json não encontrado — rode `npm run build` primeiro.");
  process.exit(1);
}
fs.mkdirSync(DEST, { recursive: true });

const limitArg = process.argv.indexOf("--limit");
const LIMIT = limitArg > 0 ? Number(process.argv[limitArg + 1]) : Infinity;

const catalog = JSON.parse(fs.readFileSync(CATALOG, "utf8"));
const pending = Object.keys(catalog).filter((slug) => !fs.existsSync(path.join(DEST, `${slug}.jpg`)));
console.log(`${Object.keys(catalog).length} jogos no catálogo, ${pending.length} capas faltando`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = path.join(ROOT, "_build", "tmp", "img-profile");
fs.mkdirSync(profile, { recursive: true });
const browser = spawn(
  EDGE,
  [
    "--headless=new",
    "--disable-gpu",
    "--disable-web-security",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore" }
);

let ready = false;
for (let i = 0; i < 60; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    if (res.ok) {
      ready = true;
      break;
    }
  } catch {}
  await sleep(250);
}
if (!ready) {
  browser.kill();
  console.error("não foi possível iniciar o navegador headless");
  process.exit(1);
}

const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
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
await send("Page.navigate", { url: "http://127.0.0.1:4181/" }).catch(() => {});
await sleep(500);

const BATCH = 6;
let saved = 0;
let failed = 0;
const queue = pending.slice(0, LIMIT === Infinity ? pending.length : LIMIT);

while (queue.length) {
  const batch = queue.splice(0, BATCH);
  const jobs = batch.map((slug) => ({
    slug,
    urls: [catalog[slug].s, catalog[slug].t, catalog[slug].i].filter(Boolean),
  }));
  try {
    const { result } = await send("Runtime.evaluate", {
      expression: `(async () => {
        const jobs = ${JSON.stringify(jobs)};
        const out = [];
        await Promise.all(jobs.map(async (job) => {
          for (const url of job.urls) {
            try {
              const res = await fetch(url, { cache: 'force-cache' });
              if (!res.ok) continue;
              const blob = await res.blob();
              if (blob.size < 400) continue;
              const bmp = await createImageBitmap(blob);
              const W = 200, H = 120;
              const canvas = document.createElement('canvas');
              canvas.width = W; canvas.height = H;
              const ctx = canvas.getContext('2d');
              ctx.fillStyle = '#f2f4f8'; ctx.fillRect(0, 0, W, H);
              const scale = Math.max(W / bmp.width, H / bmp.height);
              const dw = bmp.width * scale, dh = bmp.height * scale;
              ctx.drawImage(bmp, (W - dw) / 2, (H - dh) / 2, dw, dh);
              out.push({ slug: job.slug, data: canvas.toDataURL('image/jpeg', 0.82) });
              return;
            } catch (e) {}
          }
          out.push({ slug: job.slug, data: null });
        }));
        return out;
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    for (const item of result.value || []) {
      if (!item.data) {
        failed++;
        continue;
      }
      const base64 = item.data.split(",")[1];
      fs.writeFileSync(path.join(DEST, `${item.slug}.jpg`), Buffer.from(base64, "base64"));
      saved++;
    }
  } catch (err) {
    failed += batch.length;
  }
  process.stdout.write(`\r${saved} salvas, ${failed} falhas, ${queue.length} restantes   `);
  await sleep(20);
}

ws.close();
browser.kill();
console.log(`\nconcluído: ${saved} capas salvas, ${failed} falhas`);
