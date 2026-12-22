/* Página inicial — seções montadas a partir de data/home.json */

(() => {
  const { ROOT, tile, escapeHtml, recent, favorites } = OJ;

  const mount = (selector, games, html) => {
    const host = document.querySelector(selector);
    if (!host) return;
    if (!games.length) {
      host.remove();
      return;
    }
    host.innerHTML = html;
  };

  async function boot() {
    const [home, cat] = await Promise.all([
      fetch(`${ROOT}data/home.json`).then((r) => r.json()),
      OJ.categories(),
    ]);

    const games = home.games; // slug -> {name, thumb, cat, gid}
    const toGame = (slug) => games[slug] && { slug, ...games[slug] };

    /* --------------------------------------------------- recomendados */
    const recItems = home.recommended.map(toGame).filter(Boolean).slice(0, 12);
    mount(
      "[data-section='recommended']",
      recItems,
      `<div class="box box--flush">
        <h2 class="box__title"><a href="${ROOT}jogos/popular/">Jogos recomendados</a></h2>
        <div style="padding:0 12px"><div class="tiles tiles--6">${OJ.tileList(recItems)}</div></div>
      </div>`
    );

    /* ------------------------------------------------ nossas colunas */
    const nossos = home.nossos.map(toGame).filter(Boolean).slice(0, 12);
    mount(
      "[data-section='nossos']",
      nossos,
      `<div class="box"><h2 class="box__title">Nossos jogos</h2>
        <div class="tiles tiles--3">${OJ.tileList(nossos)}</div></div>`
    );

    const destaque = home.destaque.map(toGame).filter(Boolean).slice(0, 9);
    mount(
      "[data-section='destaque']",
      destaque,
      `<div class="box"><h2 class="box__title">Jogos em destaque</h2>
        <div class="tiles tiles--3">${OJ.tileList(destaque)}</div></div>`
    );

    /* ------------------------------------------------------- spotlight */
    const slider = document.querySelector("[data-section='spotlight']");
    if (slider) {
      const items = home.spotlight.map(toGame).filter(Boolean).slice(0, 6);
      if (items.length) {
        slider.innerHTML = `
          <div class="spotlight" tabindex="0" aria-roledescription="carrossel" aria-label="Jogos em destaque">
            ${items
              .map(
                (g, i) => `<div class="spotlight__slide${i === 0 ? " is-active" : ""}" data-slide="${i}">
                  <img src="${OJ.thumbUrl({ slug: g.slug })}" data-fallback="${escapeHtml(g.thumb)}"
                       alt="${escapeHtml(g.name)}" ${i ? 'loading="lazy"' : ""}>
                  <div class="spotlight__gradient"></div>
                  <div class="spotlight__caption">
                    <span class="spotlight__name">${escapeHtml(g.name)}</span>
                    <a class="spotlight__play" href="${ROOT}jogo/${g.slug}/">${OJ.ICONS.play}<span>Jogar agora</span></a>
                  </div>
                </div>`
              )
              .join("")}
            <div class="spotlight__dots">
              ${items.map((_, i) => `<button class="spotlight__dot${i === 0 ? " is-active" : ""}" data-dot="${i}" aria-label="Ir para o destaque ${i + 1}"></button>`).join("")}
            </div>
          </div>`;

        const el = slider.querySelector(".spotlight");
        const slides = [...slider.querySelectorAll(".spotlight__slide")];
        const dots = [...slider.querySelectorAll("[data-dot]")];
        let index = 0;
        let timer;
        const go = (n) => {
          index = (n + slides.length) % slides.length;
          slides.forEach((s, i) => s.classList.toggle("is-active", i === index));
          dots.forEach((d, i) => d.classList.toggle("is-active", i === index));
        };
        const start = () => {
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
          clearInterval(timer);
          timer = setInterval(() => go(index + 1), 6000);
        };
        dots.forEach((d) => d.addEventListener("click", () => { go(Number(d.dataset.dot)); start(); }));
        el.addEventListener("mouseenter", () => clearInterval(timer));
        el.addEventListener("mouseleave", start);
        el.addEventListener("keydown", (e) => {
          if (e.key === "ArrowRight") go(index + 1);
          if (e.key === "ArrowLeft") go(index - 1);
        });
        start();
      }
    }

    /* -------------------------------------------------------- try now */
    const tryNow = home.trynow.map(toGame).filter(Boolean).slice(0, 18);
    mount(
      "[data-section='trynow']",
      tryNow,
      `<div class="box"><h2 class="box__title">Try now</h2>
        <div class="tiles tiles--6">${OJ.tileList(tryNow)}</div></div>`
    );

    /* ------------------------------------------------------ novos/pop */
    const novos = home.novos.map(toGame).filter(Boolean).slice(0, 12);
    mount(
      "[data-section='novos']",
      novos,
      `<div class="box"><h2 class="box__title"><a href="${ROOT}jogos/novo/">Jogos novos</a></h2>
        <div class="tiles tiles--3">${OJ.tileList(novos)}</div></div>`
    );

    const populares = home.populares.map(toGame).filter(Boolean).slice(0, 24);
    mount(
      "[data-section='populares']",
      populares,
      `<div class="box"><h2 class="box__title"><a href="${ROOT}jogos/popular/">Jogos populares</a></h2>
        <div class="tiles tiles--6">${OJ.tileList(populares)}</div>
        <div class="center" style="margin-top:14px"><a class="btn btn--soft" href="${ROOT}jogos/popular/">Ver todos os populares</a></div>
      </div>`
    );

    /* ------------------------------------- categorias principais */
    const catsEl = document.querySelector("[data-section='categories']");
    if (catsEl) {
      const nav = (cat.nav || []).slice(0, 12);
      catsEl.innerHTML = `<div class="box">
        <h2 class="box__title"><a href="${ROOT}jogos/">Principais categorias</a></h2>
        <div class="cat-grid">
          ${nav
            .map((c) => {
              const cover = home.catThumbs[c.slug];
              const local = cover?.local ? `${ROOT}assets/img/thumbs/${cover.local}.jpg` : "";
              const remote = cover?.remote || "";
              return `<a class="cat-card" href="${ROOT}jogos/${c.slug}/">
                <span class="cat-card__thumb">${
                  local
                    ? `<img loading="lazy" src="${local}" data-fallback="${escapeHtml(remote)}" alt="">`
                    : ""
                }</span>
                <span class="cat-card__name">${escapeHtml(c.name)}</span>
              </a>`;
            })
            .join("")}
        </div>
      </div>`;
    }

    /* ----------------------------------------- continuar / favoritos */
    const sideRecent = document.querySelector("[data-side='recent']");
    if (sideRecent) {
      const list = recent().slice(0, 6);
      if (list.length) {
        sideRecent.innerHTML = `<div class="box">
          <h2 class="box__title"><a href="${ROOT}recentes/">Continuar jogando</a></h2>
          <div class="side-tiles">${OJ.tileList(list, { small: true })}</div>
        </div>`;
      } else sideRecent.remove();
    }
    const sideFav = document.querySelector("[data-side='favorites']");
    if (sideFav) {
      const list = favorites().slice(0, 6);
      if (list.length) {
        sideFav.innerHTML = `<div class="box">
          <h2 class="box__title"><a href="${ROOT}favoritos/">Meus favoritos</a></h2>
          <div class="side-tiles">${OJ.tileList(list, { small: true })}</div>
        </div>`;
      } else sideFav.remove();
    }

    document.querySelectorAll(".skeleton").forEach((n) => n.classList.remove("skeleton"));
  }

  boot();
})();
