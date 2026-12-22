/* Página de jogo — player, favoritos, tela cheia e semelhantes */

(() => {
  const { ROOT, ICONS, escapeHtml, shareGame } = OJ;
  const data = JSON.parse(document.getElementById("game-data").textContent);
  const stage = document.querySelector("[data-stage]");

  /* ---------------------------------------------------- estado de sessão */
  OJ.addRecent({ slug: data.slug, name: data.name, thumb: data.thumb });

  const favBtn = document.querySelector("[data-action='fav']");
  const paintFav = () => {
    const on = OJ.isFavorite(data.slug);
    if (!favBtn) return;
    favBtn.classList.toggle("is-on", on);
    favBtn.innerHTML = on ? ICONS.starFill : ICONS.star;
    favBtn.setAttribute("aria-pressed", String(on));
    favBtn.setAttribute("aria-label", on ? "Remover dos favoritos" : "Adicionar aos favoritos");
    favBtn.title = on ? "Remover dos favoritos" : "Adicionar aos favoritos";
  };
  paintFav();
  favBtn?.addEventListener("click", () => {
    const on = OJ.toggleFavorite({ slug: data.slug, name: data.name, thumb: data.thumb, cat: data.cat });
    paintFav();
    OJ.toast(on ? "Adicionado aos favoritos" : "Removido dos favoritos");
  });

  document.querySelector("[data-action='share']")?.addEventListener("click", () => shareGame(data));
  document.querySelector("[data-action='restart']")?.addEventListener("click", () => {
    const frame = stage.querySelector("iframe");
    if (frame) {
      frame.src = frame.src; // recarrega o jogo mantendo a URL original
      OJ.toast("Jogo reiniciado");
    } else loadGame();
  });

  /* -------------------------------------------------------------- player */
  let loaded = false;
  function loadGame() {
    if (loaded || !data.embed) return;
    loaded = true;
    const frame = document.createElement("iframe");
    frame.src = data.embed;
    frame.title = data.name;
    frame.allow = "autoplay; fullscreen; gamepad; clipboard-write; accelerometer; gyroscope";
    frame.setAttribute("allowfullscreen", "");
    frame.setAttribute("scrolling", "no");
    frame.referrerPolicy = "origin";
    stage.querySelector(".game-stage__poster")?.remove();
    stage.appendChild(frame);
    setTimeout(() => frame.focus(), 400);
  }

  document.querySelector("[data-play]")?.addEventListener("click", loadGame);

  const fullBtn = document.querySelector("[data-action='fullscreen']");
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.requestFullscreen({ navigationUI: "hide" });
    } catch {
      OJ.toast("Tela cheia não disponível neste navegador");
    }
  };
  fullBtn?.addEventListener("click", toggleFull);
  document.addEventListener("fullscreenchange", () => {
    if (fullBtn) fullBtn.innerHTML = document.fullscreenElement ? ICONS.compress : ICONS.expand;
  });

  if (OJ.prefs().autoplay || new URLSearchParams(location.search).has("play")) loadGame();

  /* --------------------------------------------------------- semelhantes */
  const similarHost = document.querySelector("[data-similar]");
  if (similarHost && data.related?.length) {
    similarHost.innerHTML = data.related
      .map(
        (g) => `<a class="tile" href="${ROOT}jogo/${g.slug}/" data-slug="${g.slug}" data-name="${escapeHtml(g.name)}" data-thumb="${escapeHtml(g.thumb)}">
          <span class="tile__thumb"><img loading="lazy" width="200" height="120" alt="${escapeHtml(g.name)}"
              src="${OJ.thumbUrl(g)}" data-fallback="${escapeHtml(g.thumb)}"></span>
          <span class="tile__name" title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</span>
        </a>`
      )
      .join("");
  } else if (similarHost) {
    similarHost.closest(".box")?.remove();
  }

  /* --------------------------------------------- navegação por teclado */
  document.addEventListener("keydown", (event) => {
    if (event.target.closest("input, textarea, select")) return;
    if (event.key === "f" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      toggleFull();
    }
    if (event.key === "Escape" && document.fullscreenElement) document.exitFullscreen();
  });
})();
