/**
 * Serves the production build over plain HTTP, with no dependencies.
 *
 *   npm run build && npm run serve        # http://localhost:4173
 *   PORT=5000 npm run serve               # somewhere else
 *
 * Why this exists: port 3000 is shared by every JavaScript project on a
 * machine, so the browser may hold a stale service worker or an HTTPS upgrade
 * for that origin and refuse to load anything, which looks exactly like the
 * app being broken. This gives a clean origin with no cache and no worker.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.argv[2] || path.join(__dirname, 'build');
const PORT = Number(process.argv[3] || process.env.PORT || 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(ROOT, url);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end('no'); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // Single-page app: unknown paths get the shell so client routing works.
    file = path.join(ROOT, 'index.html');
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`static build on http://localhost:${PORT}`));
