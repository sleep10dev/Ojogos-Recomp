/* Teste de fumaça no navegador (CDP) — navega, clica e verifica o estado real. */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.BASE || "http://127.0.0.1:4181";
const EDGE = process.env.EDGE || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9333;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const profile = path.join(ROOT, "_build", "tmp", "cdp-profile");
  fs.rmSync(profile, { recursive: true, force: true });
  fs.mkdirSync(profile, { recursive: true });
  const proc = spawn(
    EDGE,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return proc;
    } catch {}
    await sleep(250);
  }
  throw new Error("navegador não iniciou");
}

async function newPage() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    } else if (msg.method) events.push(msg);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  return { send, events, close: () => ws.close() };
}

async function goto(page, url) {
  await page.send("Page.navigate", { url });
  await sleep(1800);
}

async function waitFor(page, selector, timeout = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const ok = await evaluate(page, `!!document.querySelector(${JSON.stringify(selector)})`);
    if (ok) return true;
    await sleep(150);
  }
  return false;
}

async function evaluate(page, expression) {
  const { result, exceptionDetails } = await page.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.text + " " + (exceptionDetails.exception?.description || ""));
  return result.value;
}

const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const proc = await launch();
const page = await newPage();
const pageErrors = [];
page.events.length = 0;

try {
  /* ---------------------------------------------------------------- home */
  await goto(page, `${BASE}/`);
  await waitFor(page, ".tile", 15000);
  await evaluate(page, "localStorage.clear(); sessionStorage.clear(); true");
  await evaluate(page, "window.scrollTo(0,0)");
  await evaluate(page, `(async () => {
    document.querySelectorAll('img[loading="lazy"]').forEach(i => i.loading = 'eager');
    await new Promise(r => setTimeout(r, 2500));
    return true;
  })()`);
  const home = await evaluate(
    page,
    `(() => {
      const tiles = document.querySelectorAll('.tile');
      return {
        title: document.title,
        tiles: tiles.length,
        sections: [...document.querySelectorAll('[data-section]')].filter(s => s.innerHTML.trim()).length,
        nav: document.querySelectorAll('.main-nav__link').length,
        thumbsOk: [...document.querySelectorAll('.tile__thumb img')].filter(i => i.complete && i.naturalWidth > 0).length,
        spot: !!document.querySelector('.spotlight__slide.is-active'),
        overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      };
    })()`
  );
  check("home renderiza cartões", home.tiles > 20, `${home.tiles} cartões`);
  check("home tem seções preenchidas", home.sections >= 4, `${home.sections} seções`);
  check("menu principal presente", home.nav >= 6, `${home.nav} links`);
  check("sem rolagem horizontal", home.overflow);
  check("spotlight ativo", home.spot);
  check("capas carregando", home.thumbsOk > home.tiles * 0.6, `${home.thumbsOk}/${home.tiles}`);

  /* --------------------------------------------------------- favoritos */
  const fav = await evaluate(
    page,
    `(() => {
      const btn = document.querySelector('.tile__fav');
      const slug = btn.dataset.fav;
      btn.click();
      const stored = JSON.parse(localStorage.getItem('ojogos:favorites') || '[]');
      return { slug, stored: stored.map(f => f.slug), pressed: btn.getAttribute('aria-pressed') };
    })()`
  );
  check("favoritar grava no localStorage", fav.stored.includes(fav.slug), fav.slug);
  check("estado do botão atualizado", fav.pressed === "true");

  /* ------------------------------------------------------------ busca */
  await goto(page, `${BASE}/busca/?q=mahjong`);
  await waitFor(page, ".result-row", 8000);
  const search = await evaluate(
    page,
    `(() => ({
      results: document.querySelectorAll('.result-row').length,
      marks: document.querySelectorAll('.result-row mark').length,
      count: document.querySelector('[data-count]').textContent,
    }))()`
  );
  check("busca retorna resultados", search.results > 5, search.count);
  check("busca destaca o termo", search.marks > 0);

  /* -------------------------------------------------- categoria + filtro */
  await goto(page, `${BASE}/jogos/quebra-cabeca/`);
  await waitFor(page, "[data-grid] .tile", 8000);
  const cat = await evaluate(
    page,
    `(() => {
      const before = document.querySelectorAll('[data-grid] .tile').length;
      const sortBtn = [...document.querySelectorAll('[data-sort]')].find(b => b.dataset.sort === 'az');
      sortBtn.click();
      const names = [...document.querySelectorAll('[data-grid] .tile__name')].map(n => n.textContent);
      const sorted = [...names].sort((a,b) => a.localeCompare(b, 'pt-BR'));
      return {
        before,
        count: document.querySelector('[data-count]')?.textContent,
        ordered: JSON.stringify(names) === JSON.stringify(sorted),
        cards: document.querySelectorAll('[data-grid] .tile').length,
        pager: document.querySelectorAll('.pager button').length,
        related: document.querySelectorAll('[data-related] .cat-card').length,
        featured: document.querySelectorAll('[data-featured] .tile').length,
      };
    })()`
  );
  check("categoria lista jogos", cat.before > 10, cat.count);
  check("ordenação A-Z funciona", cat.ordered);
  check("paginação presente", cat.pager > 2);
  check("categorias relacionadas", cat.related > 5, `${cat.related}`);
  check("destaques da categoria", cat.featured > 0, `${cat.featured}`);

  /* ------------------------------------------------------------- jogo */
  await goto(page, `${BASE}/jogo/mahjongcon/`);
  await waitFor(page, "[data-similar] .tile", 8000);
  const game = await evaluate(
    page,
    `(() => ({
      title: document.querySelector('.game-meta__title')?.textContent,
      play: !!document.querySelector('[data-play]'),
      chips: document.querySelectorAll('.game-meta .chip').length,
      related: document.querySelectorAll('[data-similar] .tile').length,
      desc: (document.querySelector('.game-desc')?.textContent || '').length,
      recent: JSON.parse(localStorage.getItem('ojogos:recent') || '[]').map(g => g.slug),
    }))()`
  );
  check("página de jogo carrega metadados", !!game.title, game.title);
  check("botão Jogar presente", game.play);
  check("semelhantes renderizados", game.related > 4, `${game.related}`);
  check("descrição preservada", game.desc > 100, `${game.desc} caracteres`);
  check("histórico registra o jogo", game.recent.includes("mahjongcon"));

  const played = await evaluate(
    page,
    `(() => {
      document.querySelector('[data-play]').click();
      const frame = document.querySelector('[data-stage] iframe');
      return { hasFrame: !!frame, src: frame?.src.slice(0, 60) || '' };
    })()`
  );
  check("player insere o iframe do provedor", played.hasFrame, played.src);

  /* -------------------------------------------------- perfil de controles */
  const classified = await evaluate(
    page,
    `(() => {
      const g = (name, cats) => OJControls.classify({ name, cats: (cats || []).map(slug => ({ slug })) });
      return {
        moto: g('Moto X3M 5', ['corrida', 'jogos-de-moto']).input,
        plataforma: g('Super Ninja Run', ['plataforma']).input,
        mahjong: g('Mahjong Clássico', ['mahjong']).input,
        vestir: g('Vestir a Princesa', ['vestir', 'jogos_de_vestir_acessorios']).input,
        futebol: g('Futebol de Rua', ['jogos-de-futebol']).input,
        presets: [g('Moto X3M 5', ['corrida']).preset, g('Mahjong Clássico', ['mahjong']).preset],
        panel: !!document.querySelector('.controls-panel'),
        panelTitle: document.querySelector('.controls-panel h3')?.textContent || '',
      };
    })()`
  );
  check("cartão de controles renderizado", classified.panel, classified.panelTitle);
  check("classificação: corrida → teclado", classified.moto === "keyboard", classified.moto);
  check("classificação: plataforma → teclado", classified.plataforma === "keyboard", classified.plataforma);
  check("classificação: mahjong → toque", classified.mahjong === "touch", classified.mahjong);
  check("classificação: vestir → toque", classified.vestir === "touch", classified.vestir);
  check("classificação: futebol → teclado", classified.futebol === "keyboard", classified.futebol);
  check("presets sugeridos", classified.presets[0] === "arrows" && classified.presets[1] === "none", classified.presets.join("/"));

  /* -------------------------------------- app Android (bridge OJNative) */
  const stub = await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.OJNative = { _c: null,
      play(u, s, n, p) { window.OJNative._c = { url: u, slug: s, name: n, preset: p }; },
      exit() {}, restart() { window.OJNative._r = true; }, pad() { window.OJNative._p = true; },
      isApp() { return true; }, version() { return '1.1.0'; } };`,
  });
  await goto(page, `${BASE}/jogo/mahjongcon/`);
  const bridge = await evaluate(
    page,
    `(() => {
      document.querySelector('[data-play]').click();
      const c = window.OJNative._c || {};
      document.querySelector('[data-open-pad]')?.click();
      return {
        called: !!window.OJNative._c,
        slug: c.slug, preset: c.preset, url: (c.url || '').slice(0, 34),
        iframe: !!document.querySelector('[data-stage] iframe'),
        nativeClass: document.querySelector('[data-stage]').classList.contains('is-native'),
        pad: !!window.OJNative._p,
        rail: !!document.querySelector('.game-rail .rail-btn[aria-label="Controles virtuais"]'),
        panelButton: !!document.querySelector('[data-open-pad]'),
      };
    })()`
  );
  check("app: Jogar agora usa a bridge nativa", bridge.called && bridge.slug === "mahjongcon", bridge.url);
  check("app: preset enviado ao app", typeof bridge.preset === "string" && bridge.preset.length > 0, bridge.preset);
  check("app: nenhum iframe na camada nativa", !bridge.iframe && bridge.nativeClass);
  check("app: botão de controles abre o painel", bridge.pad && bridge.panelButton);
  await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: stub.identifier });

  /* -------------------------------------------------- autoteste de teclas */
  await goto(page, `${BASE}/player/selftest.html`);
  await waitFor(page, "#last");
  for (const [key, code, vk] of [["ArrowLeft", "ArrowLeft", 37], [" ", "Space", 32]]) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await sleep(60);
  }
  const selftest = await evaluate(
    page,
    `(() => ({
      last: document.getElementById('last').textContent,
      rows: document.querySelectorAll('#history li').length,
      down: (document.getElementById('history').textContent.match(/down/g) || []).length,
    }))()`
  );
  check("autoteste registra keydown e keyup", /keyup/.test(selftest.last) && selftest.down >= 2, selftest.last.slice(0, 60));

  /* ------------------------------------------------------- favoritos/recentes */
  await goto(page, `${BASE}/favoritos/`);
  await waitFor(page, "[data-library-count]");
  const favPage = await evaluate(
    page,
    `(() => ({ tiles: document.querySelectorAll('.tile').length, count: document.querySelector('[data-library-count]')?.textContent || 'n/a' }))()`
  );
  check("página de favoritos lista o salvo", favPage.tiles > 0, favPage.count);

  await goto(page, `${BASE}/recentes/`);
  await waitFor(page, "[data-library-count]");
  const recentPage = await evaluate(page, `document.querySelectorAll('.tile').length`);
  check("página de recentes lista o jogado", recentPage > 0, `${recentPage} jogos`);

  /* ------------------------------------------------------------ categorias */
  await goto(page, `${BASE}/jogos/`);
  const allCats = await evaluate(page, `(() => ({ groups: document.querySelectorAll('.box').length, links: document.querySelectorAll('.cat-list a').length }))()`);
  check("página de todas as categorias", allCats.links > 50, `${allCats.links} categorias em ${allCats.groups} grupos`);

  /* ------------------------------------------------------------- mobile */
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await goto(page, `${BASE}/`);
  const mobile = await evaluate(
    page,
    `(() => ({
      overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      burger: getComputedStyle(document.querySelector('.menu-toggle')).display,
      searchHidden: getComputedStyle(document.querySelector('.search-mini')).display,
    }))()`
  );
  check("mobile sem overflow", mobile.overflow);
  check("menu hambúrguer visível no mobile", mobile.burger !== "none");

  await goto(page, `${BASE}/jogo/moto-x3m-3/`);
  await waitFor(page, ".game-stage", 8000);
  const mobileGame = await evaluate(
    page,
    `(() => {
      const stage = document.querySelector('.game-stage').getBoundingClientRect();
      return {
        stage: Math.round(stage.width),
        vw: window.innerWidth,
        body: document.documentElement.scrollWidth,
        panel: !!document.querySelector('.controls-panel'),
        rail: getComputedStyle(document.querySelector('.game-rail')).flexDirection,
      };
    })()`
  );
  check("palco do jogo cabe na tela", mobileGame.stage <= mobileGame.vw, `${mobileGame.stage}/${mobileGame.vw}px`);
  check("página de jogo sem overflow no mobile", mobileGame.body <= mobileGame.vw + 1, `${mobileGame.body}px`);
  check("trilho horizontal no mobile", mobileGame.rail === "row", mobileGame.rail);
  await page.send("Emulation.clearDeviceMetricsOverride");

  /* --------------------------------------------------- erros de console */
  for (const ev of page.events) {
    if (ev.method === "Runtime.exceptionThrown") {
      const d = ev.params.exceptionDetails;
      const text = d.exception?.description || d.text || "erro";
      if (!/favicon/i.test(text)) pageErrors.push(text.split(String.fromCharCode(10))[0]);
    }
    if (ev.method === "Log.entryAdded" && ev.params.entry.level === "error") {
      const e = ev.params.entry;
      const text = e.text || "";
      const url = e.url || "";
      const ignorable =
        /favicon|ERR_BLOCKED|net::/i.test(text) ||
        /gamedistribution\.com|\/thumbs\//.test(url) ||
        /Failed to load resource/.test(text);
      if (!ignorable) pageErrors.push(`${text} ${url}`.trim());
    }
  }
  check("sem erros de JavaScript", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
} finally {
  page.close();
  proc.kill();
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
