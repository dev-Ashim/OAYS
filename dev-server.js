/* Local test server (named dev-server.js on purpose: Vercel would run a root "server.js" instead of serving the pages).
   Usage: npm install, put your settings in .env (see .env.example), then  npm run dev
   Not used on Vercel. */
const http = require("http");
const fs = require("fs");
const path = require("path");

try { process.loadEnvFile(path.join(__dirname, ".env")); }
catch { console.warn("No .env file found. Copy .env.example to .env and fill it in (the store loads, but the API will report what's missing)."); }

const PORT = Number(process.env.PORT) || 8080;
const ROOT = __dirname;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2" };
const HIDDEN = /^(\.env|\.git|node_modules|api)(\/|$)/; // never serve these as files

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");

  // /api/<name>  ->  api/<name>.js
  const m = rel.match(/^api\/([a-z-]+)\/?$/);
  if (m) {
    const file = path.join(ROOT, "api", m[1] + ".js");
    if (fs.existsSync(file)) return require(file)(req, res);
  }

  let file = path.normalize(path.join(ROOT, rel || "index.html"));
  if (!file.startsWith(ROOT) || HIDDEN.test(rel)) { res.writeHead(404); return res.end("Not found"); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(data);
  });
}).listen(PORT, () => {
  console.log(`Store:  http://localhost:${PORT}`);
  console.log(`Admin:  http://localhost:${PORT}/admin.html`);
});
