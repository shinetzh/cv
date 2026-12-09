import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { build, root } from './build.mjs';

const args = process.argv.slice(2);
const preview = args.includes('--preview');
const argument = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const port = Number(argument('--port', '4173'));
const host = argument('--host', '127.0.0.1');
if (!preview) await build();
const directory = path.join(root, 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.bib': 'text/plain; charset=utf-8' };
let rebuild;

const server = http.createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405); response.end(); return; }
  let filename;
  try {
    let pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    // Rebuild on refresh, without OS file watchers or background polling.
    if (!preview && pathname === '/index.html') {
      rebuild ??= build().finally(() => { rebuild = undefined; });
      await rebuild;
    }
    filename = path.resolve(directory, '.' + pathname);
    if (!filename.startsWith(directory + path.sep)) throw new Error('Invalid path');
    const file = await stat(filename);
    if (!file.isFile()) throw new Error('Not a file');
    const headers = { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
    let start = 0, end = file.size - 1, status = 200;
    if (request.headers.range) {
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
      if (!range || (!range[1] && !range[2])) { response.writeHead(416, { 'Content-Range': `bytes */${file.size}` }); response.end(); return; }
      if (!range[1]) start = Math.max(0, file.size - Number(range[2]));
      else { start = Number(range[1]); if (range[2]) end = Math.min(Number(range[2]), end); }
      if (start > end || start >= file.size) { response.writeHead(416, { 'Content-Range': `bytes */${file.size}` }); response.end(); return; }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${file.size}`;
    }
    headers['Content-Length'] = end - start + 1;
    response.writeHead(status, headers);
    if (request.method === 'HEAD') { response.end(); return; }
    createReadStream(filename, { start, end }).on('error', () => response.destroy()).pipe(response);
  } catch { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Page not found'); }
});
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
server.listen(port, host, () => console.log(`Personal website: http://${host}:${port}\n${preview ? 'Serving production build.' : 'Edit content/ and refresh to see updates.'}`));
