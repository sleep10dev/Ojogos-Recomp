/* Busca — índice local, filtros por categoria e termo destacado */

(() => {
  const { ROOT, ICONS, escapeHtml, normalize, tile } = OJ;
  const form = document.querySelector("[data-search-form]");
  const input = form.querySelector("input[name='q']");
  const resultsHost = document.querySelector("[data-results]");
  const filtersHost = document.querySelector("[data-filters]");
  const countHost = document.querySelector("[data-count]");
  const recentHost = document.querySelector("[data-recent-searches]");
  const emptyHost = document.querySelector("[data-empty]");

  const params = new URLSearchParams(location.search);
  input.value = params.get("q") || "";
  let activeCat = params.get("cat") || "";
  let index = [];
  let catNames = {};

  const mark = (text, term) => {
    if (!term) return escapeHtml(text);
    const norm = normalize(text);
    const q = normalize(term);
    if (!q) return escapeHtml(text);
    const at = norm.indexOf(q);
    if (at < 0) return escapeHtml(text);
    // mapeia posições normalizadas de volta ao texto original
    let i = 0;
    let n = 0;
    while (i < text.length && n < at) {
      const ch = text[i];
      if (/[\w]/.test(ch.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))) n++;
      i++;
    }
    const start = i;
    let end = start;
    let matched = 0;
    while (end < text.length && matched < q.length) {
      const ch = text[end];
      if (/[\w]/.test(ch.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))) matched++;
      end++;
    }
    return `${escapeHtml(text.slice(0, start))}<mark>${escapeHtml(text.slice(start, end))}</mark>${escapeHtml(text.slice(end))}`;
  };

  function search(term, cat) {
    const q = normalize(term);
    let pool = index;
    if (cat) pool = pool.filter((g) => g.cats.includes(cat));
    if (!q) return pool.slice(0, 60);
    const terms = q.split(" ").filter(Boolean);
    const scored = [];
    for (const g of pool) {
      let score = 0;
      const name = g.norm;
      if (name === q) score = 1000;
      else if (name.startsWith(q)) score = 700;
      else if (name.includes(q)) score = 400;
      else if (terms.every((t) => name.includes(t))) score = 250;
      else if (terms.every((t) => g.tags.includes(t))) score = 120;
      if (score) scored.push({ g, score });
    }
    scored.sort((a, b) => b.score - a.score || b.g.pop - a.g.pop);
    return scored.slice(0, 120).map((s) => s.g);
  }

  function renderRecent() {
    if (!recentHost) return;
    const list = OJ.searches();
    if (!list.length) {
      recentHost.innerHTML = "";
      return;
    }
    recentHost.innerHTML = `<div class="row-between" style="margin-bottom:8px">
        <h2 style="font-size:16px;color:var(--heading)">Buscas recentes</h2>
        <button class="btn btn--ghost btn--sm" data-clear-searches>Limpar</button>
      </div>
      <div class="chip-row">${list.map((t) => `<a class="chip" href="?q=${encodeURIComponent(t)}">${escapeHtml(t)}</a>`).join("")}</div>`;
    recentHost.querySelector("[data-clear-searches]")?.addEventListener("click", () => {
      OJ.clearSearches();
      renderRecent();
    });
  }

  function renderFilters() {
    if (!filtersHost) return;
    const top = (OJ._catNav || []).slice(0, 12);
    filtersHost.innerHTML = `<div class="chip-row">
        <button class="chip${activeCat ? "" : " is-active"}" data-cat="">Todas</button>
        ${top
          .map(
            (c) =>
              `<button class="chip${activeCat === c.slug ? " is-active" : ""}" data-cat="${c.slug}">${escapeHtml(c.name)}</button>`
          )
          .join("")}
      </div>`;
  }

  function render() {
    const term = input.value.trim();
    const found = search(term, activeCat);
    countHost.textContent = term || activeCat ? `${found.length} resultado${found.length === 1 ? "" : "s"}` : "";
    if (!found.length) {
      resultsHost.innerHTML = "";
      emptyHost.hidden = false;
      emptyHost.querySelector("[data-empty-term]").textContent = term || "—";
      return;
    }
    emptyHost.hidden = true;
    resultsHost.innerHTML = found
      .map(
        (g) => `<a class="result-row" href="${ROOT}jogo/${g.slug}/" data-slug="${g.slug}" data-name="${escapeHtml(g.name)}" data-thumb="${escapeHtml(g.thumb)}">
          <img loading="lazy" src="${OJ.thumbUrl(g)}" data-fallback="${escapeHtml(g.thumb)}" alt="">
          <div>
            <h3>${mark(g.name, term)}</h3>
            <p>${escapeHtml(catNames[g.cats[0]] || "Jogo")}${g.like ? ` · ${g.like}% gostaram` : ""}</p>
          </div>
        </a>`
      )
      .join("");
  }

  async function boot() {
    const [cats, raw] = await Promise.all([
      OJ.categories(),
      fetch(`${ROOT}data/search.json`).then((r) => r.json()),
    ]);
    OJ._catNav = (cats.nav || []).map((c) => ({ slug: c.slug, name: c.name }));
    catNames = Object.fromEntries((cats.all || []).map((c) => [c.slug, c.name]));
    index = raw.map(([slug, name, thumb, cats_, pop, like]) => ({
      slug,
      name,
      thumb,
      cats: cats_ ? cats_.split(" ") : [],
      pop: pop || 0,
      like: like || 0,
      norm: normalize(name),
      tags: normalize(cats_.replace(/-/g, " ")),
    }));

    renderRecent();
    renderFilters();
    render();

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      OJ.addSearch(input.value);
      const url = new URL(location.href);
      if (input.value.trim()) url.searchParams.set("q", input.value.trim());
      else url.searchParams.delete("q");
      if (activeCat) url.searchParams.set("cat", activeCat);
      else url.searchParams.delete("cat");
      history.replaceState(null, "", url);
      renderRecent();
      render();
    });
    input.addEventListener("input", () => {
      const url = new URL(location.href);
      if (input.value.trim()) url.searchParams.set("q", input.value.trim());
      else url.searchParams.delete("q");
      history.replaceState(null, "", url);
      render();
    });
    filtersHost.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      activeCat = btn.dataset.cat;
      renderFilters();
      render();
    });

    if (!params.get("q")) input.focus();
    document.querySelectorAll(".skeleton").forEach((n) => n.classList.remove("skeleton"));
  }

  boot();
})();
