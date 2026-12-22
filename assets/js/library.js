/* Favoritos e recentes */

(() => {
  const { ROOT, ICONS, escapeHtml, recent, favorites, clearRecent } = OJ;
  const kind = document.body.dataset.libraryKind; // "favoritos" | "recentes"
  const host = document.querySelector("[data-library]");
  const countHost = document.querySelector("[data-library-count]");
  const tools = document.querySelector("[data-library-tools]");

  const source = () => (kind === "favoritos" ? favorites() : recent());

  function render() {
    const list = source();
    countHost.textContent = list.length
      ? `${list.length} ${list.length === 1 ? "jogo" : "jogos"}`
      : "";
    if (!list.length) {
      host.innerHTML = `<div class="empty-state">
        <div>${kind === "favoritos" ? ICONS.star : ICONS.clock}</div>
        <h2>${kind === "favoritos" ? "Nenhum favorito ainda" : "Você ainda não jogou nada"}</h2>
        <p>${
          kind === "favoritos"
            ? "Toque na estrela de qualquer jogo para guardá-lo nesta lista."
            : "Os jogos que você abrir aparecem aqui automaticamente."
        }</p>
        <p style="margin-top:14px"><a class="btn" href="${ROOT}">Explorar jogos</a></p>
      </div>`;
      return;
    }

    if (tools && kind === "recentes") {
      tools.innerHTML = `<button class="btn btn--ghost btn--sm" data-clear>Histórico</button>`;
      tools.querySelector("[data-clear]").addEventListener("click", () => {
        clearRecent();
        render();
        OJ.toast("Histórico apagado");
      });
    }

    host.innerHTML = `<div class="tiles tiles--6">
      ${list
        .map(
          (g) => `<a class="tile" href="${ROOT}jogo/${g.slug}/" data-slug="${g.slug}" data-name="${escapeHtml(g.name)}" data-thumb="${escapeHtml(g.thumb)}">
            <span class="tile__thumb">
              <img loading="lazy" width="200" height="120" alt="${escapeHtml(g.name)}"
                   src="${OJ.thumbUrl(g)}" data-fallback="${escapeHtml(g.thumb)}">
              <button class="tile__fav${kind === "favoritos" ? " is-on" : ""}" type="button" data-remove="${g.slug}"
                      aria-label="Remover da lista">${kind === "favoritos" ? ICONS.starFill : ICONS.trash}</button>
            </span>
            <span class="tile__name" title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</span>
          </a>`
        )
        .join("")}
    </div>`;

    host.querySelectorAll("[data-remove]").forEach((btn) =>
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const slug = btn.dataset.remove;
        if (kind === "favoritos") {
          const game = { slug, name: "", thumb: "" };
          OJ.toggleFavorite(game);
        } else {
          const list = recent().filter((g) => g.slug !== slug);
          localStorage.setItem(OJ.LS.recent, JSON.stringify(list));
        }
        render();
      })
    );
  }

  render();
})();
