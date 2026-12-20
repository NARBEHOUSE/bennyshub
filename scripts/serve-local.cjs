#!/usr/bin/env node
// Local preview laid out like https://narbehouse.github.io/: this repo at /bennyshub/ and every game repo in
// ../GAMES/<repo> at /<repo>/, so root paths such as /bennyshub/shared/scan-manager.js work as they do online.
//   node scripts/serve-local.cjs [port]        (default 4173, the port the Companion trusts for development), then open http://127.0.0.1:4173/bennyshub/
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const HUB = path.resolve(__dirname, '..');
const GAMES = path.resolve(HUB, '..', 'GAMES');
const PORT = Number(process.argv[2] || process.env.PORT || 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.obj': 'text/plain', '.mtl': 'text/plain', '.csv': 'text/csv',
};
const inside = (dir, p) => p === dir || p.startsWith(dir + path.sep);
function locate(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (!parts.length) return { redirect: '/bennyshub/' };
  const [top, ...rest] = parts;
  const base = top === 'bennyshub' ? HUB : path.join(GAMES, top);
  if (top.startsWith('.') || !fs.existsSync(base)) return null;
  // GitHub Pages adds the slash to a folder address, so a page's relative paths resolve inside it.
  if (!rest.length && !pathname.endsWith('/')) return { redirect: pathname + '/' };
  let file = path.resolve(base, ...rest);
  if (!inside(base, file) || rest.some(p => p.startsWith('.'))) return null;
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!pathname.endsWith('/')) return { redirect: pathname + '/' };
    file = path.join(file, 'index.html');
  }
  return fs.existsSync(file) && fs.statSync(file).isFile() ? { file } : null;
}
// The file an address names, for scripts that run their own server: localFile('/bennyshub/index.html').
const localFile = pathname => locate(pathname)?.file || null;
module.exports = { locate, localFile, TYPES, HUB, GAMES };
if (require.main === module) http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400).end(); return; }
  const hit = locate(pathname);
  if (!hit) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found: ' + pathname); return; }
  if (hit.redirect) { res.writeHead(301, { Location: hit.redirect + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '') }).end(); return; }
  const size = fs.statSync(hit.file).size, type = TYPES[path.extname(hit.file).toLowerCase()] || 'application/octet-stream';
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && size) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(hit.file, { start, end }).pipe(res); return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(hit.file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log('Benny\'s Hub and its games: http://127.0.0.1:' + PORT + '/bennyshub/'));
