/* Extrai a ordem real das seções da home a partir do snapshot salvo do site original
   (_build/ref/index.html). Se o snapshot não existir, o build usa os rankings. */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SNAP = path.join(ROOT, "_build", "ref", "index.html");
const OUT = path.join(ROOT, "_build", "out");

const SECTIONS = {
  "Jogos Recomendados": "recommended",
  "Nossos Jogos": "nossos",
  "Jogos em Destaque": "destaque",
  "Try Now": "trynow",
  "Jogos Novos": "novos",
  "Jogos populares": "populares",
  "Escolhas do Editor": "editor",
};

if (!fs.existsSync(SNAP)) {
  console.log("snapshot ausente — mantendo rankings como fallback");
  process.exit(0);
}

const html = fs.readFileSync(SNAP, "utf8");
const clean = (s) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const heads = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => ({ at: m.index, title: clean(m[1]) }));

const result = {};
for (const head of heads) {
  const key = SECTIONS[head.title];
  if (!key || result[key]) continue;
  const next = heads.find((h) => h.at > head.at);
  const segment = html.slice(head.at, next ? next.at : head.at + 80000);
  const slugs = [];
  for (const m of segment.matchAll(/\/jogo\/([a-z0-9-]+)/g)) {
    if (!slugs.includes(m[1])) slugs.push(m[1]);
  }
  result[key] = slugs.slice(0, key === "trynow" ? 24 : 18);
  console.log(`${head.title}: ${result[key].length} jogos`);
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "home-order.json"), JSON.stringify(result, null, 1));
console.log("home-order.json gravado");
