/* O Jogos Reborn — perfil de controles por jogo
   Classifica cada jogo (nome + categorias) em: toque, teclado, mouse ou misto,
   e sugere o layout de controles que o app Android deve mostrar.
   Usado pela página do jogo (aviso "Como jogar") e pelo app (bridge OJNative). */

(function (root) {
  /* --------------------------------------------------------------- presets */

  const PRESETS = {
    arrows: {
      id: "arrows",
      name: "Setas + ação",
      keys: ["↑ ↓ ← →", "Espaço", "Enter", "Z", "Shift"],
      hint: "direcional, saltar/atirar, confirmar, ação, correr",
    },
    wasd: {
      id: "wasd",
      name: "WASD + ação",
      keys: ["W A S D", "Espaço", "Enter", "J", "K"],
      hint: "movimento no teclado, saltar/atirar, confirmar, ação, ação",
    },
    dpad: {
      id: "dpad",
      name: "Só direcional",
      keys: ["↑ ↓ ← →"],
      hint: "mover e navegar em menus",
    },
    mouse: {
      id: "mouse",
      name: "Toque e arrasto",
      keys: [],
      hint: "aponte e toque diretamente no jogo",
    },
    none: { id: "none", name: "Sem controles extras", keys: [], hint: "" },
  };

  /* ------------------------------------------------------------ categorias */

  // Categorias em que o jogo costuma responder bem a toque puro.
  const TOUCH_CATS = {
    "quebra-cabeca": 3,
    mahjong: 3,
    "2048": 3,
    "match-3": 3,
    "blocos-coloridos": 2,
    "jogos-de-inteligencia": 2,
    cartas: 2,
    "tabuleiro-e-cartas": 2,
    "jogos-de-cartas": 2,
    vestir: 2,
    jogos_de_vestir_acessorios: 2,
    beleza: 2,
    culinaria: 2,
    "jogos-de-bebe-temp-1": 2,
    baba: 2,
    "jogos-de-criancas": 2,
    "jogos-de-boneca": 2,
    colorir: 2,
    decoracao: 2,
    "jogos-de-animais": 1,
    animais: 1,
    fazenda: 1,
    candy: 1,
    bubble: 2,
    "atirador-de-bolhas": 2,
    "hidden-object": 2,
    "jogos-de-objetos-escondidos": 2,
    diferenca: 3,
    "jogos-de-modo": 1,
    "jogos-de-familia": 1,
    "jogos-de-meninas": 1,
    meninas: 1,
    "jogos-bonitinhos": 1,
    quiz: 2,
    musica: 1,
    cozinhar: 2,
    "jogos-de-cozinhar": 2,
    hospital: 1,
    "jogos-de-dentista": 1,
    "jogos-de-maquiagem": 2,
    maquiagem: 2,
  };

  // Categorias em que o jogo normalmente pede teclado (setas/WASD + ação).
  const KEY_CATS = {
    corrida: 3,
    "jogos-de-carro": 3,
    "jogos-de-moto": 3,
    "jogos-de-caminhao": 3,
    moto: 3,
    carro: 3,
    plataforma: 3,
    "jogos-de-plataforma": 3,
    "mirar-e-atirar": 3,
    tiro: 3,
    "jogos-de-tiros-new": 3,
    "jogos-de-tiro": 3,
    luta: 3,
    "jogos-de-luta": 3,
    acao: 2,
    arcade: 2,
    aventura: 2,
    habilidade: 2,
    esportes: 2,
    "jogos-de-esportes": 2,
    futebol: 2,
    "jogos-de-futebol": 2,
    basquete: 2,
    "jogos-de-basquete": 2,
    boliche: 3,
    "jogos-de-guerra": 2,
    "jogos-de-terror": 2,
    "jogos-de-nave": 3,
    aeronaves: 3,
    "jogos-de-aviao": 3,
    "jogos-de-parkour": 3,
    parkour: 3,
    "jogos-de-ninja": 3,
    ninja: 3,
    "jogos-de-zumbi": 2,
    "jogos-de-plataformas": 3,
    "coolmath-games": 2,
    "3d": 1,
    "2-jogadores": 1,
    "jogos-de-2-jogadores": 1,
    "jogos-io": 1,
    estrategia: 1,
    "jogos-de-estrategia": 1,
    rpg: 1,
    "jogos-de-rpg": 1,
  };

  // Pistas no nome do jogo (fortes): [regex, preset, peso]
  const NAME_RULES = [
    [/\b(moto|motos|motocross|x3m|atv|quadriciclo|quadriciclos)\b/i, "arrows", 3],
    [/\b(carro|carros|corrida|corridas|racing|race|drift|turbo|kart|rally|nascar|f1|piloto)\b/i, "arrows", 3],
    [/\b(caminh[aã]o|caminh[oõ]es|truck|trator|monster)\b/i, "arrows", 3],
    [/\b(plataforma|platformer|parkour|salto|saltar|pular|jump|jumping|runner|correr)\b/i, "arrows", 3],
    [/\b(ninja|samurai|assassin|stealth|guerra|war|battle|combate|combat|soldier|sniper|swat|army|tank)\b/i, "arrows", 2],
    [/\b(tiro|tiros|shoot|shooter|atirar|gun|arma|weapon|invas[aã]o|defender|defesa|zumbi|zombie)\b/i, "arrows", 2],
    [/\b(nave|navinha|space|espa[cç]o|spaceship|asteroid|invader|galaxy|gal[aá]xia|alien)\b/i, "arrows", 2],
    [/\b(luta|fight|fighting|boxe|boxing|punch|karat[eê]|wrestling|kung|sumo)\b/i, "arrows", 2],
    [/\b(tetris|breakout|arkanoid|brick|pacman|pac-man|snake|cobra|bomberman|bomber|pong)\b/i, "arrows", 3],
    [/\b(ski|skiing|neve|snowboard|skate|surf|slope|hill)\b/i, "arrows", 2],
    [/\b(futebol|soccer|football|penalti|p[eê]nalti)\b/i, "arrows", 2],
    [/\b(2048|mahjong|quebra-cabe[cç]a|puzzle|sokoban|solitaire|paci[eê]ncia|sudoku|mem[oó]ria|difer[ae]n[cç]as?)\b/i, "none", 3],
    [/\b(vestir|maquiar|maquiagem|cozinhar|receita|culin[aá]ria|beb[eê]|beb[eê]s|baba|cuidar|m[eé]dic|hospital|dentista|sal[aã]o)\b/i, "none", 3],
    [/\b(cartas|baralho|domin[oó]|damas|xadrez|xadrez|bingo|loteria|roleta|ca[cç]a-níquel)\b/i, "none", 2],
  ];

  // Jogos conhecidos (slug exato) que divergem da heurística.
  const CURATED = {
    "2048": { input: "keyboard", preset: "arrows", note: "setas para juntar os números (também funciona arrastando)" },
    mahjongcon: { input: "touch", preset: "none" },
    "moto-x3m-3": { input: "keyboard", preset: "arrows" },
    "slope": { input: "keyboard", preset: "arrows" },
    "helix-jump": { input: "touch", preset: "none" },
    "hill-climb-racing": { input: "keyboard", preset: "arrows" },
    "retro-bowl": { input: "mixed", preset: "arrows" },
    "temple-run-2": { input: "touch", preset: "none" },
    "subway-surfers": { input: "touch", preset: "none" },
  };

  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  /* ------------------------------------------------------------ heurística */

  function classify(game) {
    const slug = norm(game && (game.slug || game.s));
    const name = norm(game && (game.name || game.n));
    const cats = [];
    const raw = (game && (game.cats || game.categories)) || [];
    for (const c of raw) cats.push(norm(typeof c === "string" ? c : c && c.slug));

    let kb = 0;
    let touch = 0;
    let preset = "none";
    let reason = "toque";

    for (const c of cats) {
      if (KEY_CATS[c]) kb += KEY_CATS[c];
      if (TOUCH_CATS[c]) touch += TOUCH_CATS[c];
    }

    for (const [re, p, w] of NAME_RULES) {
      if (!re.test(name)) continue;
      if (p === "arrows") {
        kb += w;
        if (kb >= 2) preset = "arrows";
        reason = "teclado";
      } else {
        touch += w;
        reason = "toque";
      }
      break;
    }

    const curated = CURATED[slug];
    if (curated) {
      return {
        input: curated.input,
        preset: curated.preset,
        presetName: PRESETS[curated.preset].name,
        hint: curated.note || PRESETS[curated.preset].hint,
        curated: true,
      };
    }

    if (kb >= 4 && kb > touch) {
      return { input: "keyboard", preset: "arrows", presetName: PRESETS.arrows.name, hint: PRESETS.arrows.hint };
    }
    if (kb >= 2 && kb >= touch) {
      return { input: kb >= 3 ? "keyboard" : "mixed", preset: "arrows", presetName: PRESETS.arrows.name, hint: PRESETS.arrows.hint };
    }
    if (touch > kb) {
      return { input: "touch", preset: "none", presetName: PRESETS.none.name, hint: "" };
    }
    return { input: "mixed", preset: "dpad", presetName: PRESETS.dpad.name, hint: PRESETS.dpad.hint };
  }

  /* --------------------------------------------------------------- página */

  /** Bloco "Como jogar" com o resumo de controles do jogo. */
  function describe(game) {
    const p = classify(game);
    const preset = PRESETS[p.preset] || PRESETS.none;
    if (p.input === "touch") {
      return { ...p, title: "Controles por toque", keys: [], text: "Este jogo foi feito para toque: arraste e toque diretamente na tela." };
    }
    if (p.input === "keyboard") {
      return {
        ...p,
        title: "Controles de teclado",
        keys: preset.keys,
        text: `Este jogo usa o teclado (${preset.name.toLowerCase()}). No app Android, o controles virtuais aparecem sobre a tela do jogo.`,
      };
    }
    return { ...p, title: "Controles mistos", keys: preset.keys, text: "Este jogo aceita toque e teclado." };
  }

  root.OJControls = { PRESETS, classify, describe, norm };
})(typeof window !== "undefined" ? window : globalThis);
