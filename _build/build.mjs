import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "_build", "out");
const DATA = path.join(ROOT, "data");
const printf = (...a) => console.log(...a);

/* ------------------------------------------------------------------ load */

const ndjson = (file) =>
  fs.existsSync(file)
    ? fs
        .readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
    : [];

const taxonomy = JSON.parse(fs.readFileSync(path.join(OUT, "taxonomy.json"), "utf8"));
const sitemap = JSON.parse(fs.readFileSync(path.join(OUT, "sitemap.json"), "utf8"));
const rankings = fs.existsSync(path.join(OUT, "rankings.json"))
  ? JSON.parse(fs.readFileSync(path.join(OUT, "rankings.json"), "utf8"))
  : { popular: [], novo: [] };
const catPages = ndjson(path.join(OUT, "cats.ndjson"));
const homeOrder = fs.existsSync(path.join(OUT, "home-order.json"))
  ? JSON.parse(fs.readFileSync(path.join(OUT, "home-order.json"), "utf8"))
  : null;
const gameFiles = fs
  .readdirSync(OUT)
  .filter((f) => /^games.*\.ndjson$/.test(f))
  .map((f) => path.join(OUT, f));
const rawGames = gameFiles.flatMap((f) => ndjson(f));

/* ------------------------------------------------------------------ utils */

const decode = (s) =>
  String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");

const esc = (s) =>
  String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const slugify = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Remove tudo que não seja formatação segura de texto do jogo. */
function sanitizeHtml(html) {
  if (!html) return "";
  let out = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/ on\w+="[^"]*"/gi, "")
    .replace(/ on\w+='[^']*'/gi, "")
    .replace(/<div><\/div>/g, "")
    .replace(/<(\/?)(div|span|section|article)[^>]*>/gi, "");

  // normaliza links internos para o formato absoluto do site (validação depois)
  out = out.replace(/<a\s+([^>]*?)href="https?:\/\/www\.ojogos\.com\.br(\/[^"]*)"([^>]*)>/gi, '<a href="$2"$1$3>');
  out = out.replace(/<a\s+([^>]*?)href="(https?:\/\/(?!www\.ojogos\.com)[^"]+)"([^>]*)>/gi,
    '<a href="$2" target="_blank" rel="noopener"$1$3>');
  out = out.replace(/<\/?(?!p|b|i|strong|em|ul|ol|li|h2|h3|h4|br|a\b)[a-z0-9]+[^>]*>/gi, "");
  return out.trim();
}

/* ------------------------------------------------------- normaliza catálogo */

const catNameBySlug = new Map();
for (const g of taxonomy.groups) {
  catNameBySlug.set(g.slug, g.name);
  for (const s of g.subs) catNameBySlug.set(s.slug, s.name);
}
const catMeta = new Map();
for (const c of catPages) {
  if (c.missing) continue;
  catMeta.set(c.slug, { name: c.name, desc: c.desc, pages: c.pages, order: c.order || [] });
  if (c.name) catNameBySlug.set(c.slug, c.name);
}

const popularRank = new Map(rankings.popular.map((slug, i) => [slug, i]));
const newRank = new Map(rankings.novo.map((slug, i) => [slug, i]));

const seen = new Set();
const games = [];
for (const g of rawGames) {
  if (!g || g.missing || !g.name || seen.has(g.slug)) continue;
  // páginas que o site original redireciona para uma listagem de categoria
  if (!g.embed && !g.appId && !(g.cats || []).length) continue;
  seen.add(g.slug);
  const cats = (g.cats || []).map(([slug, name]) => ({ slug, name }));
  const tagLike = /^(o-mehor-de-|100-melhores|try-now|popular$|html5$|mobile$|jogos-para-smartphones$|jogos-de-meninos$)/;
  const primary =
    cats.find((c) => !tagLike.test(c.slug)) || cats.find((c) => c.slug !== "popular") || cats[0];
  games.push({
    slug: g.slug,
    name: decode(g.name),
    desc: g.desc || "",
    descHtml: sanitizeHtml(g.descHtml || ""),
    image: g.image || "",
    gid: g.gid || "",
    embed: g.embed || "",
    provider: g.provider || "",
    cats,
    cat: primary ? primary.slug : cats[0]?.slug || "",
    like: g.like || 0,
    released: g.released || "",
    flash: !!g.flash,
  });
}

const playable = games.filter((g) => g.embed);
printf(`catálogo: ${games.length} jogos (${playable.length} com embed), ${catPages.filter((c) => !c.missing).length} categorias`);

const bySlug = new Map(games.map((g) => [g.slug, g]));

const thumbRemote = (g) =>
  g.gid ? `https://img.gamedistribution.com/${g.gid}-200x120.jpg` : g.image || "";
const thumbBig = (g) => (g.gid ? `https://img.gamedistribution.com/${g.gid}-512x384.jpg` : g.image || "");

/**
 * Reescreve links internos das descrições para as páginas locais quando o destino
 * existe no acervo e remove links mortos (jogos que saíram do ar).
 */
function fixLinks(html, opts) {
  if (!html) return "";
  return html.replace(/<a\s+([^>]*?)href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/gi, (whole, pre, href, post, text) => {
    const clean = href.split("?")[0].replace(/\/$/, "");
    const gameMatch = clean.match(/^\/jogo\/([a-z0-9-]+)$/i);
    if (gameMatch) {
      const slug = gameMatch[1].toLowerCase();
      return opts.games.has(slug)
        ? `<a href="../../jogo/${slug}/">${text}</a>`
        : `<span>${text}</span>`;
    }
    const catMatch = clean.match(/^\/jogos\/([a-z0-9_-]+)$/i);
    if (catMatch) {
      const slug = catMatch[1].toLowerCase();
      return opts.cats.has(slug)
        ? `<a href="../../jogos/${slug}/">${text}</a>`
        : `<span>${text}</span>`;
    }
    if (/^https?:\/\//i.test(href) && !/^https?:\/\/(www\.)?ojogos\.com\.br/i.test(href)) {
      return `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
    }
    return `<span>${text}</span>`;
  });
}

/* --------------------------------------------------------- categorias */

const categoryOf = new Map(); // slug -> [games]
for (const g of games) {
  for (const c of g.cats) {
    if (!categoryOf.has(c.slug)) categoryOf.set(c.slug, []);
    categoryOf.get(c.slug).push(g);
  }
}

const catRank = (slug) => {
  const meta = catMeta.get(slug);
  const orderMap = meta ? new Map(meta.order.map((s, i) => [s, i])) : new Map();
  return (g) => {
    if (popularRank.has(g.slug)) return popularRank.get(g.slug);
    if (orderMap.has(g.slug)) return 10000 + orderMap.get(g.slug);
    return 100000 + (newRank.get(g.slug) ?? 50000);
  };
};

const sortByPopularity = (list, catSlug) => {
  const rank = catRank(catSlug);
  return list.slice().sort((a, b) => rank(a) - rank(b));
};

const allCatSlugs = new Set([...categoryOf.keys(), ...catMeta.keys(), ...sitemap.cats]);
const categoryList = [...allCatSlugs]
  .map((slug) => {
    const meta = catMeta.get(slug);
    const list = sortByPopularity(categoryOf.get(slug) || [], slug);
    const cover = list.find((g) => thumbRemote(g));
    return {
      slug,
      name: catNameBySlug.get(slug) || meta?.name || slug.replace(/-/g, " "),
      count: list.length,
      thumb: cover ? thumbRemote(cover) : "",
      coverSlug: cover ? cover.slug : "",
      top: list.slice(0, 3).map((g) => g.slug),
    };
  })
  .filter((c) => c.count > 0)
  .sort((a, b) => b.count - a.count);

const catBySlug = new Map(categoryList.map((c) => [c.slug, c]));

/* navegação principal — mesma ordem do cabeçalho original */
const NAV_SLUGS = ["novo", "quebra-cabeca", "acao", "multijogadores", "meninas", "simulacao", "habilidade", "esportes", "jogos-de-mmo", "corrida"];
const nav = NAV_SLUGS.map((slug) => {
  const meta = catBySlug.get(slug);
  const name = meta?.name || catNameBySlug.get(slug) || slug;
  return { slug, name: niceCatName(name, slug) };
}).filter((c) => catBySlug.has(c.slug));

function niceCatName(name, slug) {
  if (slug === "novo") return "Novo";
  if (slug === "multijogadores") return "Multiplayer";
  if (slug === "jogos-de-mmo") return "MMO";
  return name;
}

/* grupos da taxonomia com contagens */
const groups = taxonomy.groups
  .map((g) => ({
    slug: g.slug,
    name: g.name,
    subs: g.subs
      .map((s) => ({ slug: s.slug, name: s.name, count: categoryOf.get(s.slug)?.length || 0 }))
      .filter((s) => s.count > 0),
  }))
  .filter((g) => g.subs.length);

/* ------------------------------------------------ rankings de vitrine */

const popOrder = rankings.popular.length
  ? rankings.popular
  : categoryList.slice(0, 40).flatMap((c) => (categoryOf.get(c.slug) || []).slice(0, 10).map((g) => g.slug));

const rankIndex = new Map(popOrder.map((slug, i) => [slug, i]));
const byRank = [...playable].sort((a, b) => (rankIndex.get(a.slug) ?? 1e6) - (rankIndex.get(b.slug) ?? 1e6));

const NEW_LIMIT = 140;
const isNew = (g) => newRank.has(g.slug) && newRank.get(g.slug) < NEW_LIMIT;

/* espalha categorias para as vitrines (evita repetir os mesmos jogos) */
function spread(pool, count, opts = {}) {
  const picked = [];
  const used = new Set(opts.used || []);
  const perCat = new Map();
  for (const g of pool) {
    if (picked.length >= count) break;
    if (used.has(g.slug)) continue;
    const c = g.cat || "x";
    const n = perCat.get(c) || 0;
    if (n >= (opts.maxPerCat ?? 2)) continue;
    perCat.set(c, n + 1);
    used.add(g.slug);
    picked.push(g);
  }
  if (picked.length < count) {
    for (const g of pool) {
      if (picked.length >= count) break;
      if (used.has(g.slug)) continue;
      used.add(g.slug);
      picked.push(g);
    }
  }
  return picked;
}

const used = new Set();
/** Usa a ordem original da home quando o snapshot existe, completando com populares. */
const fromOrder = (key, count) => {
  const listed = (homeOrder?.[key] || []).map((slug) => bySlug.get(slug)).filter(Boolean);
  const picked = listed.slice(0, count);
  if (picked.length < count) {
    for (const g of byRank) {
      if (picked.length >= count) break;
      if (!picked.some((p) => p.slug === g.slug)) picked.push(g);
    }
  }
  return picked;
};

const recommended = homeOrder ? fromOrder("recommended", 12) : spread(byRank, 12, { used });
const nossos = homeOrder ? fromOrder("nossos", 12) : spread(byRank.slice(20), 12, { used, maxPerCat: 2 });
const destaque = homeOrder ? fromOrder("destaque", 9) : spread(byRank.slice(40), 9, { used, maxPerCat: 1 });
const spotlightSource = homeOrder ? fromOrder("editor", 5) : spread(byRank.slice(0, 60), 5, { used, maxPerCat: 1 });
const spotlight = spotlightSource.filter((g) => thumbBig(g)).slice(0, 5);
const trynow = homeOrder
  ? fromOrder("trynow", 18)
  : spread(byRank.filter((g) => g.cats.some((c) => c.slug === "try-now-gd")).concat(byRank), 18, { used, maxPerCat: 2 });
const novosList = rankings.novo.map((s) => bySlug.get(s)).filter(Boolean);
const novos = (novosList.length ? novosList : byRank).slice(0, 12);
const populares = homeOrder ? fromOrder("populares", 24) : byRank.slice(0, 24);

const gameRef = (g) => ({ name: g.name, thumb: thumbRemote(g), cat: g.cat, catName: catNameBySlug.get(g.cat) || "" });
const refMap = (list) => Object.fromEntries(list.map((g) => [g.slug, gameRef(g)]));

/* --------------------------------------------------------- grava data/* */

fs.mkdirSync(path.join(DATA, "cat"), { recursive: true });
fs.mkdirSync(path.join(DATA, "jogo"), { recursive: true });

const writeJson = (file, obj) => fs.writeFileSync(path.join(DATA, file), JSON.stringify(obj));

writeJson("categories.json", {
  nav,
  groups,
  all: categoryList.map(({ slug, name, count, thumb, coverSlug }) => ({ slug, name, count, thumb, coverSlug })),
  byslug: Object.fromEntries(categoryList.map((c) => [c.slug, { name: c.name, count: c.count }])),
  thumbs: Object.fromEntries(categoryList.map((c) => [c.slug, { local: c.coverSlug, remote: c.thumb }])),
});

writeJson("home.json", {
  games: {
    ...refMap(recommended),
    ...refMap(nossos),
    ...refMap(destaque),
    ...refMap(spotlight),
    ...refMap(trynow),
    ...refMap(novos),
    ...refMap(populares),
  },
  recommended: recommended.map((g) => g.slug),
  nossos: nossos.map((g) => g.slug),
  destaque: destaque.map((g) => g.slug),
  spotlight: spotlight.map((g) => g.slug),
  trynow: trynow.map((g) => g.slug),
  novos: novos.map((g) => g.slug),
  populares: populares.map((g) => g.slug),
  catThumbs: Object.fromEntries(categoryList.slice(0, 40).map((c) => [c.slug, { local: c.coverSlug, remote: c.thumb }])),
  stats: { games: games.length, categories: categoryList.length, playable: playable.length },
});

writeJson(
  "search.json",
  games.map((g) => [
    g.slug,
    g.name,
    thumbRemote(g),
    g.cats.map((c) => c.slug).join(" "),
    rankIndex.has(g.slug) ? Math.max(0, 5000 - rankIndex.get(g.slug)) : 0,
    g.like,
  ])
);

// índice compacto por jogo (páginas de jogo já carregam seus dados inline,
// este arquivo serve favoritos/recentes e integrações futuras)
writeJson(
  "catalog.json",
  Object.fromEntries(
    games.map((g) => [
      g.slug,
      {
        n: g.name,
        t: thumbRemote(g),
        i: thumbBig(g),
        s: g.image || "",
        c: g.cat,
        l: g.like,
        e: g.embed ? 1 : 0,
        nw: isNew(g) ? 1 : 0,
      },
    ])
  )
);

for (const c of categoryList) {
  const list = sortByPopularity(categoryOf.get(c.slug) || [], c.slug);
  writeJson(
    path.posix.join("cat", `${c.slug}.json`),
    list.map((g) => ({
      slug: g.slug,
      name: g.name,
      thumb: thumbRemote(g),
      cat: g.cat,
      isNew: isNew(g),
      like: g.like,
    }))
  );
}

/* ------------------------------------------------- páginas: utilidades */

const shell = ({ root, title, description, bodyAttrs = "", content, scripts = [], head = "", image = "" }) => `<!DOCTYPE html>
<html lang="pt-BR" data-root="${root}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#d50000">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="O Jogos Reborn">
${image ? `<meta property="og:image" content="${esc(image)}">` : ""}
<link rel="icon" href="${root}assets/img/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="${root}assets/img/favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="${root}assets/img/favicon-16.png">
<link rel="apple-touch-icon" sizes="180x180" href="${root}assets/img/apple-touch-icon.png">
<link rel="manifest" href="${root}manifest.webmanifest">
<link rel="preload" href="${root}assets/fonts/dosis-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/css/app.css">
${head}
</head>
<body ${bodyAttrs}>
<noscript>
  <p style="background:#fff3cd;color:#664d03;margin:0;padding:10px 16px;font-family:sans-serif;font-size:13px">
    O Jogos Reborn usa JavaScript para carregar o catálogo, a busca e os jogos. Ative o JavaScript para navegar pelas capas e páginas de jogo.
  </p>
</noscript>
<a class="skip-link" href="#conteudo">Ir para o conteúdo</a>
<header class="site-header" data-header></header>
<main class="page-shell" id="conteudo">
${content}
</main>
<footer class="site-footer" data-footer></footer>
<script src="${root}assets/js/core.js"></script>
${scripts.map((s) => `<script src="${root}assets/js/${s}"></script>`).join("\n")}
</body>
</html>
`;

const writePage = (relPath, html) => {
  const file = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
};

/* ------------------------------------------------------------ home */

const stats = { games: games.length, categories: categoryList.length };

writePage(
  "index.html",
  shell({
    root: "./",
    title: "O Jogos Reborn — jogos online grátis, preservados",
    description: `Catálogo reconstruído do ojogos.com.br com ${stats.games} jogos em HTML5 e ${stats.categories} categorias. Jogue grátis no navegador, sem cadastro.`,
    content: `
<div class="stack">
  <section data-section="recommended"></section>
  <div class="home-grid">
    <div class="stack">
      <section data-section="nossos"></section>
      <section data-side="recent"></section>
    </div>
    <div class="stack">
      <section data-section="spotlight"></section>
      <section data-section="trynow"></section>
    </div>
    <div class="stack">
      <section data-section="destaque"></section>
      <section data-section="novos"></section>
      <section data-side="favorites"></section>
    </div>
  </div>
  <section data-section="populares"></section>
  <section data-section="categories"></section>
</div>`,
    scripts: ["home.js"],
  })
);

/* --------------------------------------------------- todas as categorias */

writePage(
  "jogos/index.html",
  shell({
    root: "../",
    title: "Todas as categorias — O Jogos Reborn",
    description: "Todas as categorias de jogos do O Jogos: ação, aventura, quebra-cabeça, corrida, esportes e muito mais.",
    content: `
<nav class="crumbs"><a class="crumbs__home" href="../" aria-label="Início">${"<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' width='16' height='16'><path d='M4 11l8-7 8 7'/><path d='M6 10v9h12v-9'/></svg>"}</a><span class="crumbs__chip">Todas as categorias</span></nav>
<h1 class="group-heading" style="font-size:26px">Todas as categorias</h1>
<div class="stack" data-allcats>
${groups
  .map(
    (g) => `<section class="box">
  <h2 class="box__title box__title--left">${esc(g.name)}</h2>
  <div class="cat-list">
    ${g.subs.map((s) => `<a href="${s.slug}/">${esc(s.name)}<span>${s.count}</span></a>`).join("")}
  </div>
</section>`
  )
  .join("\n")}
</div>`,
  })
);

/* ------------------------------------------------------ páginas de categoria */

for (const c of categoryList) {
  const meta = catMeta.get(c.slug);
  const desc =
    meta?.desc ||
    `Jogue ${c.name.toLowerCase()} grátis no O Jogos Reborn: ${c.count} jogos para jogar direto no navegador, sem download.`;
  writePage(
    path.posix.join("jogos", c.slug, "index.html"),
    shell({
      root: "../../",
      title: `${c.name} — O Jogos Reborn`,
      description: desc,
      bodyAttrs: `data-cat="${c.slug}"`,
      content: `
<nav class="crumbs">
  <a class="crumbs__home" href="../../" aria-label="Início"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/></svg></a>
  <a href="../">Jogos populares</a>
  <span class="crumbs__chip">${esc(c.name)}</span>
</nav>
<div class="layout">
  <div class="stack">
    <section data-featured></section>
    <section class="box">
      <h1 class="box__title">${esc(c.name)}</h1>
      <div class="toolbar" data-toolbar></div>
      <div class="tiles tiles--6" data-grid></div>
      <div data-pager></div>
    </section>
  </div>
  <aside class="layout__side" data-related></aside>
</div>`,
      scripts: ["category.js"],
    })
  );
}

/* ------------------------------------------------------------ jogo */

const catGamesMap = new Map();
for (const [slug, list] of categoryOf) catGamesMap.set(slug, sortByPopularity(list, slug));

function relatedFor(g) {
  const out = [];
  const seenRel = new Set([g.slug]);
  const pools = g.cats.map((c) => catGamesMap.get(c.slug) || []);
  if (!pools.length) pools.push(byRank);
  let i = 0;
  while (out.length < 12 && i < 40) {
    for (const pool of pools) {
      const candidate = pool[i];
      if (candidate && !seenRel.has(candidate.slug)) {
        seenRel.add(candidate.slug);
        out.push({ slug: candidate.slug, name: candidate.name, thumb: thumbRemote(candidate) });
        if (out.length >= 12) break;
      }
    }
    i++;
  }
  return out;
}

const controlsFromDesc = (html) => {
  const m = html.match(/<h3[^>]*>\s*(?:<b>)?\s*Controlos?\s*(?:<\/b>)?\s*<\/h3>([\s\S]*?)(?=<h3|<h2|$)/i);
  if (m) return m[1].trim();
  if (/[WASD]/i.test(html) || /setas/i.test(html)) return "";
  return "";
};

/* remove páginas de jogos/categorias que saíram do catálogo em execuções anteriores */
for (const [dir, valid] of [
  [path.join(ROOT, "jogo"), bySlug],
  [path.join(ROOT, "jogos"), catBySlug],
]) {
  if (!fs.existsSync(dir)) continue;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (!valid.has(entry.name)) fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true });
  }
}

let gamePages = 0;
for (const g of games) {
  const related = relatedFor(g);
  const like = g.like || 0;
  const descHtml = fixLinks(g.descHtml, { games: bySlug, cats: catBySlug });
  const payload = {
    slug: g.slug,
    name: g.name,
    thumb: thumbRemote(g),
    thumbBig: thumbBig(g),
    embed: g.embed,
    cat: g.cat,
    like,
    cats: g.cats,
    related,
  };

  const catChips = g.cats
    .slice(0, 10)
    .map((c) => `<a class="chip" href="../../jogos/${c.slug}/">${esc(c.name)}</a>`)
    .join("");

  const unavailable = !g.embed;
  const content = `
<nav class="crumbs">
  <a class="crumbs__home" href="../../" aria-label="Início"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/></svg></a>
  <a href="../../jogos/${g.cat || "popular"}/">${esc(catNameBySlug.get(g.cat) || "Jogos")}</a>
  <span class="crumbs__chip">${esc(g.name)}</span>
</nav>

<div class="game-page">
  <div class="game-rail">
    <button class="rail-btn" type="button" data-action="fav" aria-pressed="false" aria-label="Adicionar aos favoritos">${"<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' width='18' height='18'><path d='M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z'/></svg>"}</button>
    <button class="rail-btn" type="button" data-action="share" aria-label="Compartilhar" title="Compartilhar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" width="18" height="18"><circle cx="18" cy="6" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M8.4 10.8l7.2-3.5M8.4 13.2l7.2 3.5"/></svg></button>
    <button class="rail-btn" type="button" data-action="restart" aria-label="Reiniciar jogo" title="Reiniciar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" width="18" height="18"><path d="M4 12a8 8 0 1 1 2.6 5.9"/><path d="M4 20v-5h5"/></svg></button>
    <button class="rail-btn" type="button" data-action="fullscreen" aria-label="Tela cheia" title="Tela cheia (F)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5"/></svg></button>
  </div>

  <div>
    <div class="game-stage" data-stage>
      <div class="game-stage__poster">
        <img src="../../assets/img/thumbs/${g.slug}.jpg" data-fallback="${esc(thumbBig(g))}"
             alt="${esc(g.name)}" fetchpriority="high" onerror="this.style.visibility='hidden'">
        <div class="game-stage__veil"></div>
        <div class="game-stage__cta">
          ${
            unavailable
              ? `<p class="poster-note">Este jogo não está mais disponível para incorporação. A página original foi preservada para o registro histórico.</p>
                 <a class="play-btn" href="https://www.ojogos.com.br/jogo/${g.slug}" target="_blank" rel="noopener">Abrir no site original</a>`
              : `<button class="play-btn" type="button" data-play><svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22"><path d="M8 5.5v13l11-6.5z"/></svg><span>Jogar agora</span></button>
                 <p class="poster-note">O jogo abre em um player protegido do provedor original (GameDistribution).</p>`
          }
        </div>
      </div>
      <div class="game-stage__hint">
        <button class="stage-btn" type="button" data-action="fullscreen" aria-label="Tela cheia"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" width="16" height="16"><path d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5"/></svg></button>
      </div>
    </div>

    <section class="game-meta">
      <h1 class="game-meta__title">${esc(g.name)}</h1>
      <div class="game-meta__sub">
        ${like ? `<span class="like-meter"><span class="like-meter__bar"><span class="like-meter__fill" style="width:${like}%"></span></span>${like}% dos jogadores gostam</span>` : ""}
        ${g.released ? `<span>Lançado em ${esc(g.released)}</span>` : ""}
        <span>${esc(g.provider || "GameDistribution")}</span>
      </div>
      <div class="chip-row" style="margin-top:10px">${catChips}</div>
    </section>

    ${
      descHtml
        ? `<section class="game-desc">${descHtml}</section>`
        : `<section class="game-desc"><p>${esc(g.desc)}</p></section>`
    }

    ${
      /como jogar|controlos|controles/i.test(descHtml)
        ? ""
        : `<section class="game-desc">
      <h2>Como jogar</h2>
      <p>Clique em <b>Jogar agora</b> para carregar o jogo. Use o mouse, o teclado ou o toque, conforme a indicação do próprio jogo. Para uma experiência melhor, jogue em tela cheia (tecla <kbd>F</kbd>) — a seta de foco volta ao jogo depois de um clique.</p>
      <p>Seu progresso local (favoritos, histórico e preferências) fica salvo neste navegador.</p>
    </section>`
    }
  </div>

  <aside class="game-side">
    <div class="box" data-similar-box>
      <h2 class="box__title">Jogos semelhantes</h2>
      <div class="side-tiles" data-similar></div>
    </div>
  </aside>
</div>

<script type="application/json" id="game-data">${JSON.stringify(payload).replace(/</g, "\\u003c")}</script>`;

  writePage(
    path.posix.join("jogo", g.slug, "index.html"),
    shell({
      root: "../../",
      title: `${g.name} — jogar grátis no O Jogos Reborn`,
      description: (g.desc || `Jogue ${g.name} online grátis no O Jogos Reborn.`).slice(0, 160),
      image: thumbBig(g),
      bodyAttrs: `data-game="${g.slug}"`,
      head: `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@type": "VideoGame",
        name: g.name,
        description: (g.desc || "").slice(0, 500),
        image: thumbBig(g),
        url: `https://www.ojogos.com.br/jogo/${g.slug}`,
        inLanguage: "pt-BR",
        applicationCategory: "Game",
        operatingSystem: "Any (navegador)",
        genre: g.cats.map((c) => c.name),
        publisher: { "@type": "Organization", name: g.provider || "GameDistribution" },
      }).replace(/</g, "\u003c")}</script>`,
      content,
      scripts: ["game.js"],
    })
  );
  gamePages++;
}

/* --------------------------------------------------------- busca/livros */

writePage(
  "busca/index.html",
  shell({
    root: "../",
    title: "Procurar jogos — O Jogos Reborn",
    description: `Procure entre ${stats.games} jogos do catálogo do O Jogos por nome, categoria ou tema.`,
    content: `
<div class="search-hero">
  <h1>Procurar jogos</h1>
  <form class="search-box" role="search" data-search-form action="">
    <input type="search" name="q" placeholder="Digite o nome do jogo..." aria-label="Procurar jogos" autocomplete="off">
    <button class="btn" type="submit">Procurar</button>
  </form>
  <p class="muted" style="font-size:12.5px;margin-top:10px">${stats.games} jogos no catálogo · busca sem acentos e sem diferenciar maiúsculas</p>
</div>
<div class="stack" style="margin-top:10px">
  <div data-recent-searches></div>
  <div data-filters></div>
  <div class="row-between"><h2 style="font-size:18px;color:var(--heading)" class="visually-hidden">Resultados</h2><span class="toolbar__count" data-count></span></div>
  <div data-results class="stack" style="gap:2px"></div>
  <div data-empty hidden class="empty-state">
    <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" width="46" height="46"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg></div>
    <h2>Nada encontrado para “<span data-empty-term></span>”</h2>
    <p>Tente outra palavra, ou navegue pelas <a href="../jogos/">categorias</a>.</p>
  </div>
</div>`,
    scripts: ["search.js"],
  })
);

for (const [kind, title, desc, icon] of [
  ["favoritos", "Meus favoritos", "Os jogos que você marcou com a estrela, guardados neste navegador.", "star"],
  ["recentes", "Jogados recentemente", "Histórico dos jogos que você abriu no O Jogos Reborn.", "clock"],
]) {
  writePage(
    `${kind}/index.html`,
    shell({
      root: "../",
      title: `${title} — O Jogos Reborn`,
      description: desc,
      bodyAttrs: `data-library-kind="${kind}"`,
      content: `
<nav class="crumbs">
  <a class="crumbs__home" href="../" aria-label="Início"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/></svg></a>
  <span class="crumbs__chip">${title}</span>
</nav>
<div class="box">
  <h1 class="box__title">${title}</h1>
  <div class="row-between" style="margin-bottom:12px">
    <span class="toolbar__count" data-library-count></span>
    <div data-library-tools></div>
  </div>
  <div data-library></div>
</div>`,
      scripts: ["library.js"],
    })
  );
}

/* ---------------------------------------------------------------- sobre */

writePage(
  "sobre/index.html",
  shell({
    root: "../",
    title: "Sobre o projeto — O Jogos Reborn",
    description: "Projeto de preservação digital do portal ojogos.com.br: catálogo, navegação e experiência original em navegadores modernos.",
    content: `
<nav class="crumbs">
  <a class="crumbs__home" href="../" aria-label="Início"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/></svg></a>
  <span class="crumbs__chip">Sobre</span>
</nav>
<div class="stack">
  <section class="box">
    <h1 class="box__title box__title--left">Sobre o projeto</h1>
    <p style="margin-top:8px"><b>O Jogos Reborn</b> é uma reconstrução independente, sem fins comerciais, do portal brasileiro
    <a href="https://www.ojogos.com.br/" target="_blank" rel="noopener">ojogos.com.br</a>. O objetivo é preservar o catálogo,
    a organização das categorias e a experiência de navegação de um dos portais de jogos mais populares do Brasil,
    garantindo que continuem acessíveis em navegadores modernos e em outros sistemas.</p>
    <ul>
      <li><b>${stats.games}</b> jogos catalogados com nome, descrição, categorias, controles e arte original.</li>
      <li><b>${stats.categories}</b> categorias com a mesma hierarquia em grupos do site original.</li>
      <li>Jogos executados a partir do embed oficial do provedor (GameDistribution), sem redistribuir arquivos protegidos.</li>
      <li>Funciona offline para navegação: catálogo, capas e páginas ficam em cache no navegador após a primeira visita.</li>
    </ul>
  </section>
  <section class="box">
    <h2 class="box__title box__title--left">O que foi preservado</h2>
    <ul>
      <li>Identidade visual: cabeçalho vermelho, títulos azuis, cartões com capa 200×120 e cantos arredondados.</li>
      <li>Estrutura da home: recomendados, nossos jogos, destaque, try now, novos e populares.</li>
      <li>URLs equivalentes: <code>/jogo/&lt;slug&gt;</code> e <code>/jogos/&lt;categoria&gt;</code>.</li>
      <li>Descrições completas em português, incluindo seções de "Como jogar" e "Controlos".</li>
    </ul>
  </section>
  <section class="box">
    <h2 class="box__title box__title--left">Créditos</h2>
    <p>Todos os jogos, marcas, imagens e textos de descrição pertencem a seus respectivos autores e editoras.
    A marca e o catálogo original pertencem ao ojogos.com.br (Azerion / GameDistribution). Este projeto apenas
    documenta e facilita o acesso a esse acervo, sem hospedar arquivos de terceiros.</p>
    <p>Construído com HTML, CSS e JavaScript puros, sem rastreadores e sem dependências de terceiros.</p>
  </section>
</div>`,
  })
);

/* ------------------------------------------------------------ 404 / pwa */

writePage(
  "404.html",
  shell({
    root: "./",
    title: "Página não encontrada — O Jogos Reborn",
    description: "A página que você procurou não existe neste espelho do O Jogos.",
    content: `<div class="empty-state">
      <h2>404 — página não encontrada</h2>
      <p>O endereço acessado não existe neste espelho. Experimente a busca ou volte ao início.</p>
      <p style="margin-top:16px"><a class="btn" href="./">Ir para a página inicial</a></p>
    </div>`,
  })
);

fs.writeFileSync(
  path.join(ROOT, "robots.txt"),
  "User-agent: *\nAllow: /\nDisallow: /busca/\n"
);

/* ---------------------------------------------------------------- relatório */

const noEmbed = games.filter((g) => !g.embed);
fs.writeFileSync(
  path.join(OUT, "report.json"),
  JSON.stringify(
    {
      games: games.length,
      playable: playable.length,
      categories: categoryList.length,
      gamePages,
      missingPages: rawGames.filter((g) => g.missing).map((g) => g.slug),
      noEmbed: noEmbed.map((g) => ({ slug: g.slug, provider: g.provider })),
      providers: games.reduce((acc, g) => ((acc[g.provider || "desconhecido"] = (acc[g.provider || "desconhecido"] || 0) + 1), acc), {}),
    },
    null,
    1
  )
);

/* ----------------------------------------------------- relatório de lacunas */

const missingGames = rawGames.filter((g) => g.missing);
const noEmbedGames = games.filter((g) => !g.embed);
const br = String.fromCharCode(10);
const missingLines = missingGames.length ? missingGames.map((g) => "- `" + g.slug + "`").join(br) : "_nenhuma_";
const noEmbedLines = noEmbedGames.length
  ? noEmbedGames.map((g) => "- [" + g.name + "](../../jogo/" + g.slug + "/) — " + (g.provider || "sem provedor")).join(br)
  : "_nenhum_";
const gapReport = [
  "# Jogos sem incorporação",
  "",
  "Relatório gerado por `_build/build.mjs` em " + new Date().toISOString().slice(0, 10) + ".",
  "",
  "## Páginas removidas no site original (404)",
  "",
  missingLines,
  "",
  "## Jogos preservados sem player incorporado",
  "",
  "Estes jogos continuam catalogados, com descrição e link para o registro original.",
  "",
  noEmbedLines,
  "",
].join(br);
fs.mkdirSync(path.join(ROOT, "docs"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "docs", "jogos-indisponiveis.md"), gapReport);

printf(`páginas de jogo: ${gamePages}; categorias: ${categoryList.length}`);
printf(`sem embed: ${noEmbed.length}`);
