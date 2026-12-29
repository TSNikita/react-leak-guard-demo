import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';

const production = process.argv.includes('--production');
const port = Number(process.env.PORT || 5184);
const root = resolve('dist');
const vite = production ? null : await createViteServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'spa' });
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/order') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.write('{"status":"');
    const timer = setTimeout(() => res.end('ready"}'), 4000);
    res.on('close', () => clearTimeout(timer));
    return;
  }
  if (vite) return vite.middlewares(req, res);
  const path = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(path);
    const mime = path.endsWith('.html') ? 'text/html' : path.endsWith('.css') ? 'text/css' : 'application/javascript';
    res.writeHead(200, { 'content-type': mime }); res.end(body);
  } catch { res.writeHead(404).end(); }
});
const sockets = new WebSocketServer({ server, path: '/demo/ws' });
sockets.on('connection', socket => {
  socket.send(JSON.stringify({ status: 'connected' }));
  const timer = setInterval(() => { if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ status: 'tick' })); }, 400);
  socket.on('close', () => clearInterval(timer));
});
server.listen(port, '127.0.0.1', () => console.log('PulseDesk: http://127.0.0.1:' + port));
