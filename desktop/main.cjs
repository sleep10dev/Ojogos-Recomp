/* Shell desktop opcional (Electron) para o O Jogos Reborn.
   Uso: npm i -D electron && npm run desktop */

const { app, BrowserWindow, shell } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let rel = decodeURIComponent(req.url.split("?")[0]);
      if (rel.endsWith("/")) rel += "index.html";
      const file = path.normalize(path.join(ROOT, rel));
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
        res.writeHead(404, { "content-type": MIME[".html"] });
        fs.createReadStream(path.join(ROOT, "404.html")).pipe(res);
        return;
      }
      res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

let win;
let server;

async function createWindow() {
  server = await startServer();
  const { port } = server.address();
  win = new BrowserWindow({
    width: 1360,
    height: 900,
    backgroundColor: "#ffffff",
    autoHideMenuBar: true,
    title: "O Jogos Reborn",
    icon: path.join(ROOT, "assets", "img", "icon-512.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      // o embed dos jogos precisa de plugins e tela cheia
      plugins: true,
    },
  });

  win.loadURL(`http://127.0.0.1:${port}/`);

  // links externos abrem no navegador do sistema
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  win.on("closed", () => {
    win = null;
  });
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
process.on("exit", () => server && server.close());
