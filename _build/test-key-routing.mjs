/* Verifica o mecanismo dos controles virtuais: teclas enviadas pelo sistema
   chegam ao documento de um iframe de outra origem que está em foco — exatamente
   o que o app Android faz com WebView.dispatchKeyEvent no jogo do provedor.

   Uso: node _build/test-key-routing.mjs */

import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EDGE = process.env.EDGE || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9357;
const GAME_PORT = 4199;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* --------------------------------------------------- página de teste (iframe) */

const GAME_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>jogo de teste</title>
<style>html,body{margin:0;height:100%;background:#111;color:#eee;font:16px system-ui}</style></head>
<body><p id="s">aguardando teclas</p>
<script>
  window.addEventListener('keydown', e => {
    document.body.dataset.down = (document.body.dataset.down || '') + e.key + ',';
    document.getElementById('s').textContent = 'keydown ' + e.key;
  }, true);
  window.addEventListener('keyup', e => {
    document.body.dataset.up = (document.body.dataset.up || '') + e.key + ',';
    document.getElementById('s').textContent = 'keyup ' + e.key;
    try { parent.postMessage({ down: document.body.dataset.down || '', up: document.body.dataset.up || '' }, '*'); } catch (err) {}
  }, true);
</script></body></html>`;

const PARENT_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>portal</title>
<style>html,body{margin:0;height:100%}iframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style></head>
<body><iframe id="game" src="http://localhost:${GAME_PORT}/game.html"></iframe>
<pre id="log" style="position:fixed;z-index:9;bottom:0;left:0;margin:0;background:#000;color:#0f0;font-size:11px"></pre>
<script>addEventListener('message', e => { const d = e.data || {};
  document.getElementById('log').textContent = JSON.stringify({ down: d.down || '', up: d.up || '' }); });</script>
</body></html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(req.url.startsWith("/game") ? GAME_HTML : PARENT_HTML);
});
await new Promise((r) => server.listen(GAME_PORT, "0.0.0.0", r));

/* ------------------------------------------------------------------ browser */

const profile = path.join(ROOT, "_build", "tmp", "cdp-keyroute");
fs.rmSync(profile, { recursive: true, force: true });
fs.mkdirSync(profile, { recursive: true });
const proc = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--window-size=800,600", "about:blank"], { stdio: "ignore" });

for (let i = 0; i < 40; i++) {
  try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {}
  await sleep(250);
}

const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pend = new Map();
const frames = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Target.attachedToTarget") {
    frames.push({ sessionId: m.params.sessionId, url: m.params.targetInfo.url, type: m.params.targetInfo.type });
  }
  if (m.id && pend.has(m.id)) {
    const { res, rej } = pend.get(m.id);
    pend.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
};
const send = (method, params = {}) => {
  const i = ++id;
  const p = new Promise((res, rej) => pend.set(i, { res, rej }));
  ws.send(JSON.stringify({ id: i, method, params }));
  return p;
};

const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
await send("Page.navigate", { url: `http://127.0.0.1:${GAME_PORT}/parent.html` });
await sleep(2500);

const src = await send("Runtime.evaluate", { expression: "document.querySelector('iframe').src", returnByValue: true });
check("iframe de outra origem carregado", String(src.result.value).includes("localhost"), src.result.value);

// toque dentro do iframe: é o que dá foco ao jogo, como no app
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 400, y: 300, button: "left", clickCount: 1 });
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 400, y: 300, button: "left", clickCount: 1 });
await sleep(300);

const focused = await send("Runtime.evaluate", { expression: "document.activeElement.tagName", returnByValue: true });
check("foco vai para o iframe do jogo", focused.result.value === "IFRAME", focused.result.value);

for (const [key, code, vk] of [["ArrowLeft", "ArrowLeft", 37], [" ", "Space", 32], ["Enter", "Enter", 13]]) {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(60);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(60);
}

const read = await send("Runtime.evaluate", {
  expression: "document.getElementById('log').textContent || '{}'",
  returnByValue: true,
});
const got = JSON.parse(read.result.value || "{}");
check("keydown chega ao jogo no iframe", (got.down || "").split(",").filter(Boolean).length >= 3, got.down);
check("keyup chega ao jogo no iframe", (got.up || "").split(",").filter(Boolean).length >= 3, got.up);

ws.close();
proc.kill();
server.close();
const failed = checks.filter((c) => !c.ok);
process.exit(failed.length ? 1 : 0);
