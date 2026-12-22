#!/usr/bin/env node
/* Servidor estático mínimo para o O Jogos Reborn.
   Uso: node tools/serve.mjs [porta] */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.argv[2] || process.env.PORT || 4181);
const HOST = process.env.HOST || "127.0.0.1";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

function resolve(urlPath) {
  let rel = decodeURIComponent(urlPath.split("?")[0]);
  if (rel.endsWith("/")) rel += "index.html";
  const target = path.normalize(path.join(ROOT, rel));
  if (!target.startsWith(ROOT)) return null;
  return target;
}

const server = http.createServer((req, res) => {
  let file = resolve(req.url);
  if (!file) {
    res.writeHead(403).end("403");
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // tenta /caminho/index.html e depois 404
    const alt = path.join(file, "index.html");
    if (fs.existsSync(alt)) file = alt;
    else {
      const notFound = path.join(ROOT, "404.html");
      res.writeHead(404, { "content-type": MIME[".html"] });
      fs.createReadStream(notFound).pipe(res);
      return;
    }
  }
  const ext = path.extname(file).toLowerCase();
  const headers = {
    "content-type": MIME[ext] || "application/octet-stream",
    "cache-control": ext === ".html" ? "no-cache" : "public, max-age=3600",
    "access-control-allow-origin": "*",
  };
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`O Jogos Reborn → http://${HOST}:${PORT}/`);
});
