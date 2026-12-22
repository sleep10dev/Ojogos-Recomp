/* Verifica se todos os links internos gerados apontam para arquivos existentes. */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "data" || entry.name === "assets" || entry.name === "_build") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith(".html")) out.push(full);
  }
  return out;
};

const files = walk(ROOT);
const missing = new Map();
let checked = 0;

for (const file of files) {
  const html = fs.readFileSync(file, "utf8");
  const dir = path.dirname(file);
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = m[1];
    if (/^(https?:|mailto:|#|data:)/.test(url)) continue;
    const clean = url.split("?")[0].split("#")[0];
    if (!clean) continue;
    checked++;
    let target = path.normalize(path.join(dir, decodeURIComponent(clean)));
    if (target.endsWith(path.sep) || clean.endsWith("/")) target = path.join(target, "index.html");
    if (!fs.existsSync(target)) {
      if (!missing.has(url)) missing.set(url, file.replace(ROOT, ""));
    }
  }
}

console.log(`${files.length} páginas, ${checked} links internos verificados`);
if (missing.size) {
  console.log(`${missing.size} destinos ausentes:`);
  for (const [url, from] of [...missing].slice(0, 25)) console.log(`  ${url}  (em ${from})`);
  process.exit(1);
} else {
  console.log("todos os links internos resolvem");
}
