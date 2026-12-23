/* O Jogos Reborn — núcleo compartilhado
   Header/footer, armazenamento local, cartões de jogo, utilidades. */

const OJ = (() => {
  const ROOT = (() => {
    const el = document.documentElement;
    return el.dataset.root || "/";
  })();

  /** true quando a página roda dentro do app Android (bridge OJNative). */
  const isApp = () => typeof window.OJNative !== "undefined";

  const LS = {
    favorites: "ojogos:favorites",
    recent: "ojogos:recent",
    prefs: "ojogos:prefs",
    searches: "ojogos:searches",
  };

  const read = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  };

  /* ------------------------------------------------------------ icons */

  const ICONS = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5"/></svg>',
    compress: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 20v-5h5M20 9h-5V4M4 15h5v5"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 1 2.6 5.9"/><path d="M4 20v-5h5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3.2 2"/></svg>',
    gamepad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 7h9a5 5 0 0 1 4.4 7.4l-1.1 2.1a2.5 2.5 0 0 1-3.7.8L14 15.5h-4l-2.1 1.8a2.5 2.5 0 0 1-3.7-.8l-1.1-2.1A5 5 0 0 1 7.5 7z"/><path d="M8.6 10.6v2.2M7.5 11.7h2.2M15.3 11.2h.01M17 12.8h.01"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-9.2A4.1 4.1 0 0 1 12 7.7a4.1 4.1 0 0 1 7 3.1C19 15.6 12 20 12 20z"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 7h14M9.5 7V5h5v2M7 7l1 12h8l1-12"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="6" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M8.4 10.8l7.2-3.5M8.4 13.2l7.2 3.5"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-8.5 8.5"/><path d="M18 14v5H5V6h5"/></svg>',
    joystick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="12" width="17" height="7.5" rx="3.7"/><path d="M12 12V7.5"/><circle cx="12" cy="5.6" r="2"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.4M12 7.9v.2"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8.3 8.3 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/></svg>',
  };

  /* --------------------------------------------------------- categories */

  let categoriesPromise = null;
  const categories = () => {
    if (!categoriesPromise) {
      categoriesPromise = fetch(`${ROOT}data/categories.json`).then((r) => r.json());
    }
    return categoriesPromise;
  };

  /* ----------------------------------------------------------- catalog */

  let catalogPromise = null;
  const catalog = () => {
    if (!catalogPromise) {
      catalogPromise = fetch(`${ROOT}data/catalog.json`).then((r) => r.json());
    }
    return catalogPromise;
  };

  let searchIndexPromise = null;
  const searchIndex = () => {
    if (!searchIndexPromise) {
      searchIndexPromise = fetch(`${ROOT}data/search.json`).then((r) => r.json());
    }
    return searchIndexPromise;
  };

  /* ------------------------------------------------------------- dados */

  const favorites = () => read(LS.favorites, []);
  const isFavorite = (slug) => favorites().some((f) => f.slug === slug);
  function toggleFavorite(game) {
    const favs = favorites();
    const i = favs.findIndex((f) => f.slug === game.slug);
    if (i >= 0) favs.splice(i, 1);
    else favs.unshift({ slug: game.slug, name: game.name, thumb: game.thumb, cat: game.cat || "", at: Date.now() });
    write(LS.favorites, favs.slice(0, 600));
    document.dispatchEvent(new CustomEvent("oj:favorites"));
    return i < 0;
  }

  const recent = () => read(LS.recent, []);
  function addRecent(game) {
    const list = recent().filter((g) => g.slug !== game.slug);
    list.unshift({ slug: game.slug, name: game.name, thumb: game.thumb, cat: game.cat || "", at: Date.now() });
    write(LS.recent, list.slice(0, 120));
    document.dispatchEvent(new CustomEvent("oj:recent"));
  }
  function clearRecent() {
    write(LS.recent, []);
    document.dispatchEvent(new CustomEvent("oj:recent"));
  }

  const prefs = () => read(LS.prefs, { theme: "light", sound: true, autoplay: false });
  const setPref = (key, value) => {
    write(LS.prefs, { ...prefs(), [key]: value });
    document.dispatchEvent(new CustomEvent("oj:prefs", { detail: { key, value } }));
  };

  const searches = () => read(LS.searches, []);
  function addSearch(term) {
    const t = term.trim();
    if (t.length < 2) return;
    const list = searches().filter((x) => x.toLowerCase() !== t.toLowerCase());
    list.unshift(t);
    write(LS.searches, list.slice(0, 12));
  }
  function clearSearches() {
    write(LS.searches, []);
  }

  /* ------------------------------------------------------------ helpers */

  const normalize = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const escapeHtml = (s) =>
    String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const thumbUrl = (game) => (ROOT === "/" ? "/" : ROOT).replace(/\/$/, "") + "/assets/img/thumbs/" + game.slug + ".jpg";

  /**
   * Cartão de jogo. `game` = { slug, name, thumb (remote), cat, isNew }
   */
  function tile(game, opts = {}) {
    const cls = ["tile", opts.small ? "tile--small" : "", opts.className || ""].filter(Boolean).join(" ");
    const href = `${ROOT}jogo/${game.slug}/`;
    const fav = isFavorite(game.slug);
    const name = escapeHtml(game.name);
    const initial = escapeHtml((game.name || "?").trim().slice(0, 1).toUpperCase());
    return `
      <a class="${cls}" href="${href}" data-slug="${game.slug}" data-name="${name}"
         data-cat="${escapeHtml(game.cat || "")}" data-thumb="${escapeHtml(game.thumb || "")}">
        <span class="tile__thumb">
          ${game.isNew ? '<span class="tile__badge">Novo</span>' : ""}
          <span class="tile__ph" aria-hidden="true"><b>${initial}</b></span>
          <img loading="lazy" decoding="async" width="200" height="120" alt="${name}"
               src="${thumbUrl(game)}" data-fallback="${escapeHtml(game.thumb || "")}">
          <button class="tile__fav${fav ? " is-on" : ""}" type="button" data-fav="${game.slug}"
                  aria-pressed="${fav}" aria-label="${fav ? "Remover dos favoritos" : "Adicionar aos favoritos"}">
            ${fav ? ICONS.starFill : ICONS.star}
          </button>
        </span>
        <span class="tile__name" title="${name}">${name}</span>
      </a>`;
  }

  function tileList(games, opts = {}) {
    return games.map((g) => tile(g, opts)).join("");
  }

  document.addEventListener(
    "error",
    (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement)) return;
      const fallback = img.dataset.fallback;
      if (fallback && img.src !== fallback) {
        img.src = fallback;
        img.dataset.fallback = "";
        return;
      }
      img.style.visibility = "hidden";
      img.closest(".tile__thumb, .cat-card__thumb")?.classList.add("is-broken");
    },
    true
  );

  /** Delegação global: estrela nos cartões. */
  document.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-fav]");
    if (!btn) return;
    event.preventDefault();
    const card = btn.closest("[data-slug]");
    const slug = btn.dataset.fav;
    const on = toggleFavorite({
      slug,
      name: card?.dataset.name || slug,
      thumb: card?.dataset.thumb || "",
      cat: card?.dataset.cat || "",
    });
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.innerHTML = on ? ICONS.starFill : ICONS.star;
    btn.setAttribute("aria-label", on ? "Remover dos favoritos" : "Adicionar aos favoritos");
    toast(on ? "Adicionado aos favoritos" : "Removido dos favoritos");
  });

  // Marca o jogo visitado (para "recentes")
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-slug]");
    if (!link || event.target.closest("[data-fav]")) return;
    if (link.pathname.includes("/jogo/")) {
      addRecent({
        slug: link.dataset.slug,
        name: link.dataset.name,
        thumb: link.dataset.thumb,
        cat: link.dataset.cat,
      });
    }
  });

  /* --------------------------------------------------------------- toast */

  let toastHost;
  function toast(message) {
    if (!toastHost) {
      toastHost = document.createElement("div");
      toastHost.className = "toast-stack";
      document.body.appendChild(toastHost);
    }
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `${ICONS.starFill}<span>${escapeHtml(message)}</span>`;
    toastHost.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity .25s";
      setTimeout(() => el.remove(), 260);
    }, 2200);
  }

  /* ------------------------------------------------------- brand / chrome */

  const logoSvg = (size = 30) => `
    <svg viewBox="0 0 214 40" height="${size}" role="img" aria-label="O Jogos">
      <text x="0" y="29" font-family="Dosis, sans-serif" font-weight="700" font-size="34" fill="#ffffff" letter-spacing="-0.5">ojogos</text>
      <circle cx="22.6" cy="17.6" r="0" fill="none"/>
      <g transform="translate(96,-1)">
        <circle cx="10" cy="19" r="0" fill="none"/>
      </g>
      <text x="98" y="29" font-family="Dosis, sans-serif" font-weight="700" font-size="22" fill="#ffffff">.com.br</text>
      <path d="M17.5 6.5l25 12.5-25 12.5z" fill="#ffffff" opacity="0"/>
    </svg>`;

  function renderHeader(activeSlug) {
    const host = document.querySelector("[data-header]");
    if (!host) return;
    categories().then((cat) => {
      const nav = (cat.nav || []).slice(0, 9);
      host.innerHTML = `
        <div class="site-header__inner">
          <button class="icon-btn menu-toggle" type="button" aria-expanded="false" aria-controls="mainNav" aria-label="Abrir menu">${ICONS.menu}</button>
          <a class="brand" href="${ROOT}" aria-label="O Jogos — página inicial">${brandMark()}</a>
          <nav class="main-nav" id="mainNav" aria-label="Categorias principais">
            <ul class="main-nav__list">
              <li><a class="main-nav__link${activeSlug === "novo" ? " is-active" : ""}" href="${ROOT}jogos/novo/">Novo</a></li>
              ${nav
                .filter((c) => c.slug !== "novo" && c.slug !== "popular")
                .map(
                  (c) =>
                    `<li><a class="main-nav__link" href="${ROOT}jogos/${c.slug}/"${activeSlug === c.slug ? ' aria-current="page"' : ""}>${escapeHtml(shortName(c.name))}</a></li>`
                )
                .join("")}
            </ul>
          </nav>
          <div class="header-actions">
            <form class="search-mini" role="search" action="${ROOT}busca/" method="get">
              <div class="search-mini__field">
                <input type="search" name="q" placeholder="Procurar jogos..." aria-label="Procurar jogos" autocomplete="off">
                <button type="submit" aria-label="Procurar">${ICONS.search}</button>
              </div>
            </form>
            <button class="icon-btn" type="button" data-open-search aria-label="Procurar">${ICONS.search}</button>
            <button class="icon-btn" type="button" data-theme-toggle aria-label="Alternar tema" title="Tema claro/escuro">${prefs().theme === "dark" ? ICONS.sun : ICONS.moon}</button>
            <a class="icon-btn" href="${ROOT}favoritos/" aria-label="Meus favoritos" title="Favoritos" data-count-fav>${ICONS.star}</a>
            <a class="icon-btn" href="${ROOT}recentes/" aria-label="Jogados recentemente" title="Recentes">${ICONS.clock}</a>
          </div>
        </div>
        <div class="search-panel" data-search-panel>
          <form role="search" action="${ROOT}busca/" method="get">
            <div class="search-mini__field" style="width:100%">
              <input type="search" name="q" placeholder="Procurar jogos..." aria-label="Procurar jogos">
              <button type="submit" aria-label="Procurar">${ICONS.search}</button>
            </div>
          </form>
        </div>`;

      const toggle = host.querySelector(".menu-toggle");
      const navEl = host.querySelector(".main-nav");
      toggle?.addEventListener("click", () => {
        const open = navEl.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(open));
      });
      const searchBtn = host.querySelector("[data-open-search]");
      const panel = host.querySelector("[data-search-panel]");
      searchBtn?.addEventListener("click", () => {
        panel.classList.toggle("is-open");
        panel.querySelector("input")?.focus();
      });
      searchBtn?.classList.add("search-mobile-only");
      if (window.matchMedia("(min-width: 901px)").matches) searchBtn?.remove();

      host.querySelector("[data-theme-toggle]")?.addEventListener("click", (event) => {
        const next = prefs().theme === "dark" ? "light" : "dark";
        setPref("theme", next);
        applyTheme();
        event.currentTarget.innerHTML = next === "dark" ? ICONS.sun : ICONS.moon;
      });

      paintCount();
    });
  }

  function shortName(name) {
    const short = String(name)
      .replace(/^Jogos de /i, "")
      .replace(/^Jogos /i, "")
      .replace(/^Jogo de /i, "")
      .replace(/^Jogos$/i, "Jogos");
    return short.charAt(0).toUpperCase() + short.slice(1);
  }

  const brandMark = () => `
    <span class="brand__mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 6.6v10.8L18 12z"/></svg>
    </span>
    <span class="brand__word"><span class="brand__name">ojogos</span><span class="brand__tld">.com.br</span></span>`;

  function renderFooter() {
    const host = document.querySelector("[data-footer]");
    if (!host) return;
    categories().then((cat) => {
      const groups = (cat.groups || []).slice(0, 4);
      host.innerHTML = `
        <div class="site-footer__inner">
          <div>
            <h3>O Jogos Reborn</h3>
            <p style="font-size:12.5px;margin:0;line-height:1.6">
              Reconstrução independente do portal ojogos.com.br, feita para preservar o catálogo,
              a navegação e a experiência original em navegadores modernos.
            </p>
          </div>
          ${groups
            .map(
              (g) => `<div>
                <h3>${escapeHtml(g.name)}</h3>
                <ul>${g.subs
                  .slice(0, 6)
                  .map((s) => `<li><a href="${ROOT}jogos/${s.slug}/">${escapeHtml(s.name)}</a></li>`)
                  .join("")}</ul>
              </div>`
            )
            .join("")}
          <div>
            <h3>Navegar</h3>
            <ul>
              <li><a href="${ROOT}jogos/">Todas as categorias</a></li>
              <li><a href="${ROOT}jogos/popular/">Jogos populares</a></li>
              <li><a href="${ROOT}jogos/novo/">Jogos novos</a></li>
              <li><a href="${ROOT}favoritos/">Meus favoritos</a></li>
              <li><a href="${ROOT}recentes/">Jogados recentemente</a></li>
              <li><a href="${ROOT}busca/">Procurar</a></li>
              <li><a href="${ROOT}sobre/">Sobre o projeto</a></li>
            </ul>
          </div>
        </div>
        <div class="site-footer__bottom">
          <span>Projeto de preservação digital sem fins comerciais. Os jogos pertencem aos seus desenvolvedores.</span>
          <span>Conteúdo original: <a href="https://www.ojogos.com.br/" target="_blank" rel="noopener">ojogos.com.br</a> · Azerion / GameDistribution</span>
        </div>`;
    });
  }

  function paintCount() {
    const link = document.querySelector("[data-count-fav]");
    if (!link) return;
    const n = favorites().length;
    const old = link.querySelector(".badge-count");
    if (old) old.remove();
    if (n > 0) {
      const badge = document.createElement("span");
      badge.className = "badge-count";
      badge.textContent = n > 99 ? "99+" : String(n);
      link.appendChild(badge);
    }
  }
  document.addEventListener("oj:favorites", paintCount);

  function applyTheme() {
    const forced = new URLSearchParams(location.search).get("theme");
    const theme = forced === "dark" || forced === "light" ? forced : prefs().theme;
    document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light";
  }

  /* -------------------------------------------------------------- share */

  async function shareGame(game) {
    const url = location.origin === "null" ? location.href : `${location.origin}${ROOT}jogo/${game.slug}/`;
    const data = { title: `${game.name} — O Jogos`, text: `Jogue ${game.name} no O Jogos Reborn`, url };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(url);
      toast("Link copiado");
    } catch {
      toast("Não foi possível compartilhar");
    }
  }

  /* --------------------------------------------------------- paginação */

  function pager({ page, pages, onGo }) {
    const el = document.createElement("nav");
    el.className = "pager";
    el.setAttribute("aria-label", "Paginação");
    if (pages <= 1) return el;
    const btn = (label, target, opts = {}) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      if (opts.active) b.classList.add("is-active");
      if (opts.disabled) b.disabled = true;
      if (opts.aria) b.setAttribute("aria-label", opts.aria);
      b.addEventListener("click", () => target && onGo(target));
      return b;
    };
    el.appendChild(btn("«", page - 1, { disabled: page <= 1, aria: "Página anterior" }));
    const nums = new Set([1, pages, page, page - 1, page + 1, page - 2, page + 2]);
    const list = [...nums].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
    let prev = 0;
    for (const n of list) {
      if (prev && n - prev > 1) {
        const gap = document.createElement("span");
        gap.className = "pager__gap";
        gap.textContent = "…";
        el.appendChild(gap);
      }
      el.appendChild(btn(String(n), n, { active: n === page }));
      prev = n;
    }
    el.appendChild(btn("»", page + 1, { disabled: page >= pages, aria: "Próxima página" }));
    return el;
  }

  /* ------------------------------------------------------------ startup */

  applyTheme();
  document.addEventListener("DOMContentLoaded", () => {
    renderHeader(document.body.dataset.cat || "");
    renderFooter();
    // O app serve o site de assets (origem não segura), onde o service worker não registra.
    if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !isApp()) {
      navigator.serviceWorker.register(`${ROOT}sw.js`, { scope: ROOT }).catch(() => {});
    }
  });

  return {
    ROOT,
    LS,
    ICONS,
    categories,
    catalog,
    searchIndex,
    favorites,
    isFavorite,
    toggleFavorite,
    recent,
    addRecent,
    clearRecent,
    prefs,
    setPref,
    searches,
    addSearch,
    clearSearches,
    normalize,
    escapeHtml,
    tile,
    tileList,
    thumbUrl,
    toast,
    shareGame,
    pager,
    applyTheme,
    brandMark,
    shortName,
    isApp,
  };
})();
