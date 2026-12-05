// Local server for the brand folder. It serves the folder and accepts PUT for
// generated .svg, .png and .json files inside it, so build.html can write logo/*.svg.
// It binds to 127.0.0.1 only.
//
//   node brand/source/serve.mjs
//   open http://localhost:4174/source/build.html and press "Export all"
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 4174;
const types = {
  '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.md': 'text/plain; charset=utf-8',
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = path.normalize(decodeURIComponent(url.pathname)).replace(/^\/+/, '');
  const file = path.join(root, rel || 'index.html');
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }

  if (req.method === 'PUT') {
    if (!/\.(svg|png|json)$/.test(file)) { res.writeHead(400); res.end('only svg, png, json'); return; }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.concat(chunks));
      res.writeHead(200); res.end('wrote ' + rel);
    });
    return;
  }

  fs.readFile(file, (err, body) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  });
}).listen(port, '127.0.0.1', () => console.log(`brand server on http://localhost:${port}/source/build.html`));
