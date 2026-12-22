/* Categoria — grade paginada, ordenação e categorias relacionadas */

(() => {
  const { ROOT, escapeHtml, tile } = OJ;
  const slug = document.body.dataset.cat;
  const gridHost = document.querySelector("[data-grid]");
  const toolbar = document.querySelector("[data-toolbar]");
  const pagerHost = document.querySelector("[data-pager]");
  const relatedHost = document.querySelector("[data-related]");

  const PER_PAGE = 30;
  let all = [];
  let list = [];
  let page = Number(new URLSearchParams(location.search).get("page") || 1);
  let sort = new URLSearchParams(location.search).get("sort") || "popular";

  const sorters = {
    popular: (a, b) => a.rank - b.rank,
    az: (a, b) => a.name.localeCompare(b.name, "pt-BR"),
    za: (a, b) => b.name.localeCompare(a.name, "pt-BR"),
    likes: (a, b) => (b.like || 0) - (a.like || 0),
  };

  async function boot() {
    const [cats, games] = await Promise.all([
      OJ.categories(),
      fetch(`${ROOT}data/cat/${slug}.json`).then((r) => r.json()).catch(() => []),
    ]);

    all = games.map((g, i) => ({ ...g, rank: i }));
    list = all.slice();
    render();

    const featured = all.slice(0, 6);
    const host = document.querySelector("[data-featured]");
    if (host && featured.length >= 3) {
      host.innerHTML = `<div class="box">
        <h2 class="box__title">Jogos em destaque</h2>
        <div class="tiles tiles--6">${OJ.tileList(featured)}</div>
      </div>`;
    } else if (host) host.remove();

    if (relatedHost) {
      const current = (cats.byslug || {})[slug];
      const group = (cats.groups || []).find((g) => g.slug === slug);
      const siblings = group ? group.subs.filter((s) => s.slug !== slug) : [];
      const pool = siblings.length
        ? siblings
        : (cats.groups || []).flatMap((g) => g.subs).filter((s) => s.slug !== slug).slice(0, 24);
      const picks = pool.slice(0, 17);
      relatedHost.innerHTML = `<div class="box">
        <h2 class="box__title">Categorias relacionadas</h2>
        <div class="cat-grid">
          ${picks
            .map(
              (c) => {
                const cover = cats.thumbs?.[c.slug];
                const local = cover?.local ? `${ROOT}assets/img/thumbs/${cover.local}.jpg` : "";
                return `<a class="cat-card" href="${ROOT}jogos/${c.slug}/">
                <span class="cat-card__thumb">${
                  local ? `<img loading="lazy" src="${local}" data-fallback="${escapeHtml(cover.remote || "")}" alt="">` : ""
                }</span>
                <span class="cat-card__name">${escapeHtml(c.name)}</span>
              </a>`;
              }
            )
            .join("")}
        </div>
        <div class="center" style="margin-top:12px"><a class="btn btn--soft btn--sm" href="${ROOT}jogos/">Mais categorias</a></div>
      </div>`;
    }

    if (toolbar) {
      toolbar.innerHTML = `
        <div class="chip-row">
          <button class="chip${sort === "popular" ? " is-active" : ""}" data-sort="popular">Populares</button>
          <button class="chip${sort === "az" ? " is-active" : ""}" data-sort="az">A–Z</button>
          <button class="chip${sort === "za" ? " is-active" : ""}" data-sort="za">Z–A</button>
        </div>
        <span class="toolbar__count" data-count></span>`;
      toolbar.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sort]");
        if (!btn) return;
        toolbar.querySelectorAll(".chip").forEach((c) => c.classList.toggle("is-active", c === btn));
        sort = btn.dataset.sort;
        page = 1;
        list = all.slice().sort(sorters[sort]);
        syncUrl();
        render();
      });
    }

    document.querySelectorAll(".skeleton").forEach((n) => n.classList.remove("skeleton"));
  }

  function syncUrl() {
    const url = new URL(location.href);
    if (page > 1) url.searchParams.set("page", String(page));
    else url.searchParams.delete("page");
    if (sort !== "popular") url.searchParams.set("sort", sort);
    else url.searchParams.delete("sort");
    history.replaceState(null, "", url);
  }

  function render() {
    list = all.slice().sort(sorters[sort] || sorters.popular);
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    page = Math.min(Math.max(1, page), pages);
    const slice = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    gridHost.innerHTML = OJ.tileList(slice);
    if (!slice.length) {
      gridHost.innerHTML = `<div class="empty-state"><h2>Nenhum jogo aqui ainda</h2><p>Esta categoria não tem jogos disponíveis.</p></div>`;
    }
    const count = toolbar?.querySelector("[data-count]");
    if (count) count.textContent = `${list.length} ${list.length === 1 ? "jogo" : "jogos"}`;

    pagerHost.innerHTML = "";
    pagerHost.appendChild(
      OJ.pager({
        page,
        pages,
        onGo: (n) => {
          page = n;
          syncUrl();
          render();
          window.scrollTo({ top: 0, behavior: "smooth" });
        },
      })
    );
  }

  boot();
})();
