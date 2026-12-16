/** A small static server for the showcase: the site's built dist/ plus the showcase's own cards. */
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

async function file(p) {
  try { const s = await stat(p); if (s.isFile()) return { p, s }; } catch { /* next */ }
  try { const q = path.join(p, 'index.html'); const s = await stat(q); if (s.isFile()) return { p: q, s }; } catch { /* none */ }
  return null;
}

/**
 * Serves `dist` at /, and `pages` at /__showcase/. The cards get the site's colour list
 * (the <html> style of the start page), so their sweep draws from the same colours.
 */
export async function serve({ dist, pages, port }) {
  const home = await readFile(path.join(dist, 'index.html'), 'utf8');
  const htmlStyle = /<html[^>]*\sstyle="([^"]*)"/.exec(home)?.[1] ?? '';

  const server = http.createServer(async (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
    const inShowcase = url.startsWith('/__showcase/');
    const base = inShowcase ? pages : dist;
    const rel = inShowcase ? url.slice('/__showcase/'.length) : url;
    const target = path.join(base, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    const found = target.startsWith(base) ? await file(target) : null;
    if (!found) { res.writeHead(404); res.end('Not found'); return; }
    const type = TYPES[path.extname(found.p).toLowerCase()] ?? 'application/octet-stream';
    if (inShowcase && found.p.endsWith('.html')) {
      const text = (await readFile(found.p, 'utf8')).replace('<html ', `<html style="${htmlStyle}" `);
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(text);
      return;
    }
    // Byte ranges, for the film.
    const size = found.s.size;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (m && (m[1] || m[2])) {
      const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
      const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes', 'content-length': end - start + 1 });
      createReadStream(found.p, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes' });
    createReadStream(found.p).pipe(res);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return server;
}
