import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fetchText, pool } from "./lib/net.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "_build", "out");
fs.mkdirSync(OUT, { recursive: true });

const SITE = "https://www.ojogos.com.br";
const printf = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function decode(html) {
  return html.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");
}

function jsonLdBlocks(html) {
  const out = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { out.push(JSON.parse(m[1])); } catch {}
  }
  return out;
}

const cleanText = (s) => decode(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/* ---------------- stage: taxonomy ---------------- */

async function taxonomy() {
  printf("taxonomy: fetching /todasascategorias");
  const html = await fetchText(`${SITE}/todasascategorias`);
  const start = html.indexOf('<div class="all_label_list-wrapper">');
  const end = html.indexOf('</main>', start);
  const region = html.slice(start, end > 0 ? end : undefined);
  const groups = [];
  const re = /<h2[^>]*class="label-title[^"]*"[^>]*>\s*<a[^>]*href="https:\/\/www\.ojogos\.com\.br\/jogos\/([a-z0-9_-]+)"[^>]*>([^<]+)<\/a>[\s\S]*?<ul class="label_list">([\s\S]*?)<\/ul>/g;
  for (const m of region.matchAll(re)) {
    const subs = [];
    for (const a of m[3].matchAll(/<a[^>]*href="https:\/\/www\.ojogos\.com\.br\/jogos\/([a-z0-9_-]+)"[^>]*>([^<]+)<\/a>/g)) {
      subs.push({ slug: a[1], name: cleanText(a[2]) });
    }
    groups.push({ slug: m[1], name: cleanText(m[2]), subs });
  }
  // related label blocks that are lists of plain categories (no nested list)
  const plain = [];
  for (const m of region.matchAll(/<h2[^>]*class="label-title[^"]*"[^>]*>\s*<a[^>]*href="https:\/\/www\.ojogos\.com\.br\/jogos\/([a-z0-9_-]+)"[^>]*>([^<]+)<\/a>\s*<\/h2>(?![\s\S]{0,40}<div class="label_list-wrapper)/g)) {
    plain.push({ slug: m[1], name: cleanText(m[2]) });
  }
  printf(`taxonomy: ${groups.length} groups, ${groups.reduce((n, g) => n + g.subs.length, 0)} subcategories`);
  fs.writeFileSync(path.join(OUT, "taxonomy.json"), JSON.stringify({ groups, plain }, null, 1));
}

/* ---------------- stage: sitemaps ---------------- */

async function sitemaps() {
  const read = async (url) => {
    const buf = await (await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } })).arrayBuffer();
    const text = zlib.gunzipSync(Buffer.from(buf)).toString("utf8");
    return [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/\/$/, ""));
  };
  const games = (await read(`${SITE}/sitemaps/gamesgames/pt-BR/sitemap_games.xml.gz`)).map((u) => u.split("/").pop());
  const cats = (await read(`${SITE}/sitemaps/gamesgames/pt-BR/sitemap_categories.xml.gz`)).map((u) => u.split("/").pop());
  fs.writeFileSync(path.join(OUT, "sitemap.json"), JSON.stringify({ games, cats }, null, 0));
  printf(`sitemaps: ${games.length} games, ${cats.length} categories`);
}

/* ---------------- stage: games ---------------- */

export function parseGame(slug, html) {
  const jld = jsonLdBlocks(html).find((b) => b["@type"] === "ItemPage" || b["@type"] === "Game") || {};
  const name = cleanText(jld.name) || cleanText((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [, ""])[1]) ||
    (html.match(/window\.game\.name = '([^']*)'/) || [, ""])[1];
  const desc = decode(String(jld.description || "").replace(/\s+/g, " ")).trim();
  const image = (jld.primaryImageOfPage && jld.primaryImageOfPage.contentUrl) ||
    (html.match(/property="og:image" content="([^"]+)"/) || [, ""])[1];

  const embedBlock = (html.match(/game_embed_code = [^;]*;/) || [""])[0];
  const embedEncoded = (embedBlock.match(/\\u003ciframe src=\\"([^"]*?)\\"/) || [, ""])[1];
  const embedDirect = (embedBlock.match(/<iframe src="([^"]*?)"/) || [, ""])[1];
  const embed = decode((embedEncoded || embedDirect).replace(/\\u0026/g, "&").replace(/\\\//g, "/"));
  const gid = (embed.match(/html5\.gamedistribution\.com\/([0-9a-f]{32})/i) || [, ""])[1].toLowerCase();
  const appId = (html.match(/data-pagetype-detail="([\d]+)"/) || [, ""])[1];
  const provider = embed ? (embed.match(/^https?:\/\/([^/]+)/) || [, ""])[1].replace(/^www\./, "") : "";

  // long description (HTML) inside wdg_game_info
  let descHtml = "";
  const dstart = html.indexOf('<div class="description">');
  if (dstart > 0) {
    const send = html.indexOf("</section>", dstart);
    let chunk = html.slice(dstart + '<div class="description">'.length, send > 0 ? send : dstart + 20000);
    chunk = chunk.replace(/<\/div>\s*$/, "");
    descHtml = chunk.trim().replace(/<div><\/div>/g, "").trim();
  }

  // tags / categories from <ul class="labels">
  const cats = [];
  const lstart = html.indexOf('<ul class="labels">');
  const lend = lstart > 0 ? html.indexOf("</ul>", lstart) : -1;
  if (lstart > 0 && lend > lstart) {
    for (const m of html.slice(lstart, lend).matchAll(/href="https:\/\/www\.ojogos\.com\.br\/jogos\/([a-z0-9_-]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const s = m[1], n = cleanText(m[2]);
      if (s && n && !cats.some((c) => c[0] === s)) cats.push([s, n]);
    }
  }

  const like = Number((html.match(/(\d{1,3})% dos jogadores gostam/) || [, 0])[1]) || 0;
  const released = (html.match(/lançado a (\d{1,2} de [a-zç]+ de \d{4})/) || [, ""])[1];
  const flash = /window\.is_flash = 'true'/.test(html);

  return {
    slug, name: decode(name), desc, image, gid, appId, embed, provider,
    cats, like, released, descHtml, flash,
  };
}

async function gamePage(slug) {
  const html = await fetchText(`${SITE}/jogo/${slug}`);
  if (!html) return { slug, missing: true };
  return parseGame(slug, html);
}

async function games() {
  const { games: allSlugs } = JSON.parse(fs.readFileSync(path.join(OUT, "sitemap.json"), "utf8"));
  const slice = (process.env.SLICE || "0/1").split("/").map(Number);
  const slugs = allSlugs.filter((_, i) => i % (slice[1] || 1) === (slice[0] || 0));
  const file = path.join(OUT, process.env.OUT_FILE || "games.ndjson");
  const done = new Set();
  for (const name of fs.readdirSync(OUT).filter((f) => /^games.*\.ndjson$/.test(f))) {
    for (const line of fs.readFileSync(path.join(OUT, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try { done.add(JSON.parse(line).slug); } catch {}
    }
  }
  const todo = slugs.filter((s) => !done.has(s));
  printf(`games: ${done.size} cached, ${todo.length} to fetch`);
  const out = fs.createWriteStream(file, { flags: "a" });
  let buf = [];
  const flush = () => { if (buf.length) { out.write(buf.join("\n") + "\n"); buf = []; } };
  const res = await pool(todo, Number(process.env.CONCURRENCY || 14), async (slug) => {
    const rec = await gamePage(slug);
    buf.push(JSON.stringify(rec));
    if (buf.length >= 40) flush();
  }, { onProgress: (p) => { flush(); printf(`games ${p.done}/${p.total} failed=${p.failed}`, p.errors[0] || ""); } });
  flush(); out.end();
  printf(`games done: failed=${res.failed}`, res.errors.slice(0, 5));
}

/* ---------------- stage: category pages ---------------- */

async function cats() {
  const { cats: slugs } = JSON.parse(fs.readFileSync(path.join(OUT, "sitemap.json"), "utf8"));
  const file = path.join(OUT, "cats.ndjson");
  const done = new Set();
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try { done.add(JSON.parse(line).slug); } catch {}
    }
  }
  const todo = slugs.filter((s) => !done.has(s));
  printf(`cats: ${done.size} cached, ${todo.length} to fetch`);
  const out = fs.createWriteStream(file, { flags: "a" });
  let buf = [];
  const flush = () => { if (buf.length) { out.write(buf.join("\n") + "\n"); buf = []; } };
  await pool(todo, 10, async (slug) => {
    const html = await fetchText(`${SITE}/jogos/${slug}`);
    if (!html) { buf.push(JSON.stringify({ slug, missing: true })); return; }
    const h1 = cleanText((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [, ""])[1]);
    const desc = decode((html.match(/<meta name="description" content="([^"]*)"/) || [, ""])[1]);
    const lastPage = Math.max(0, ...[...html.matchAll(new RegExp(`/jogos/${slug.replace(/-/g, "\\-")}\\?page=(\\d+)`, "g"))].map((m) => Number(m[1])));
    // ordered game slugs in the popular grid (document order)
    const order = [];
    for (const m of html.matchAll(/href="https:\/\/www\.ojogos\.com\.br\/jogo\/([a-z0-9-]+)"/g)) {
      if (!order.includes(m[1])) order.push(m[1]);
    }
    buf.push(JSON.stringify({ slug, name: h1, desc, pages: lastPage || 1, order }));
    if (buf.length >= 40) flush();
  }, { onProgress: (p) => { flush(); printf(`cats ${p.done}/${p.total} failed=${p.failed}`); } });
  flush(); out.end();
  printf("cats done");
}

/* ---------------- stage: rankings ---------------- */

async function rankings() {
  const grab = async (slug, pages) => {
    const order = [];
    for (let p = 1; p <= pages; p++) {
      const html = await fetchText(`${SITE}/jogos/${slug}?page=${p}`);
      if (!html) break;
      const pageSlugs = [...html.matchAll(new RegExp(`/jogos/${slug}\\?page=(\\d+)`, "g"))].map((m) => Number(m[1]));
      const maxPage = Math.max(0, ...pageSlugs);
      for (const m of html.matchAll(/href="https:\/\/www\.ojogos\.com\.br\/jogo\/([a-z0-9-]+)"/g)) {
        if (!order.includes(m[1])) order.push(m[1]);
      }
      if (p >= maxPage) break;
    }
    return order;
  };
  const popular = await grab("popular", 40);
  printf(`popular: ${popular.length}`);
  const novo = await grab("novo", 30);
  printf(`novo: ${novo.length}`);
  fs.writeFileSync(path.join(OUT, "rankings.json"), JSON.stringify({ popular, novo }, null, 0));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
const stage = process.argv[2] || "all";
const stages = {
  sitemaps,
  taxonomy,
  games,
  cats,
  rankings,
};
if (isMain) {
  if (stage === "all") {
    for (const fn of [sitemaps, taxonomy, games, cats, rankings]) await fn();
  } else if (stages[stage]) {
    await stages[stage]();
  } else {
    console.error("unknown stage", stage, Object.keys(stages));
  }
}
