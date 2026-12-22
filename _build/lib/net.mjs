import { setTimeout as sleep } from "node:timers/promises";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const HEADERS = {
  "user-agent": UA,
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "accept-language": "pt-BR,pt;q=0.9,en;q=0.7",
  "cache-control": "no-cache",
};

let lastStart = 0;
let minGap = Number(process.env.MIN_GAP || 250);
let jar = "";
let okStreak = 0;
const baseGap = Number(process.env.MIN_GAP || 300);

function rememberCookies(res) {
  const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (!list.length) return;
  const current = new Map(jar ? jar.split("; ").map((c) => [c.split("=")[0], c]) : []);
  for (const c of list) {
    const pair = c.split(";")[0];
    current.set(pair.split("=")[0], pair);
  }
  jar = [...current.values()].join("; ");
}

async function throttle() {
  const wait = lastStart + minGap - Date.now();
  if (wait > 0) await sleep(wait);
  lastStart = Date.now();
}

export function setGap(ms) {
  minGap = ms;
}

export async function fetchText(url, { tries = 5, timeout = 30000 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    await throttle();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeout);
      const headers = jar ? { ...HEADERS, cookie: jar } : HEADERS;
      const res = await fetch(url, { headers, signal: ctrl.signal, redirect: "follow" });
      clearTimeout(timer);
      rememberCookies(res);
      if (res.status === 404) return null;
      if (res.status === 403 || res.status === 429) {
        minGap = Math.min(2500, minGap + 250);
        await sleep(5000 * (i + 1));
        throw new Error(`HTTP ${res.status}`);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (++okStreak >= 12) { okStreak = 0; minGap = Math.max(baseGap, minGap - 100); }
      return await res.text();
    } catch (err) {
      lastErr = err;
      await sleep(700 * (i + 1) ** 2);
    }
  }
  throw lastErr;
}

export async function fetchBuffer(url, { tries = 4, timeout = 60000 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeout);
      const res = await fetch(url, { headers: HEADERS, signal: ctrl.signal, redirect: "follow" });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { buffer: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") };
    } catch (err) {
      lastErr = err;
      await sleep(500 * (i + 1) ** 2);
    }
  }
  throw lastErr;
}

export async function pool(items, limit, worker, { onProgress } = {}) {
  const queue = items.slice();
  let done = 0;
  let failed = 0;
  const errors = [];
  async function run() {
    while (queue.length) {
      const item = queue.shift();
      try {
        await worker(item);
      } catch (err) {
        failed++;
        errors.push({ item, error: String(err?.message || err) });
      }
      done++;
      if (onProgress && (done % 25 === 0 || done === items.length)) {
        onProgress({ done, total: items.length, failed, errors: errors.slice(-5) });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return { total: items.length, failed, errors };
}
