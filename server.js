const http = require('http');
const fs = require('fs');
const path = require('path');
const { handleApi } = require('./src/api');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

// Klienci SSE (aktualizacje na żywo)
const sseClients = new Set();

function broadcast(event, payload) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Keep-alive dla SSE co 25s
setInterval(() => {
  for (const res of sseClients) {
    try {
      res.write(': ping\n\n');
    } catch {
      sseClients.delete(res);
    }
  }
}, 25000).unref();

function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Zabroniony dostęp');
  }

  const targetFile = fs.existsSync(resolved) && fs.statSync(resolved).isFile()
    ? resolved
    : path.join(PUBLIC_DIR, 'index.html');

  const ext = path.extname(targetFile).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(targetFile, (err, content) => {
    if (err) {
      res.writeHead(500);
      return res.end('Błąd odczytu pliku');
    }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  // SSE stream
  if (req.method === 'GET' && urlObj.pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
    return;
  }

  // REST API
  if (urlObj.pathname.startsWith('/api/')) {
    return handleApi(req, res, urlObj, broadcast);
  }

  // Pliki statyczne frontendu
  return serveStatic(req, res, urlObj.pathname);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n[WoloGo] Serwer uruchomiony: http://localhost:${PORT}`);
  console.log('  Konta testowe:\n  - Admin (admin@wologo.pl / admin123)\n  - Wolontariusz (marek@wolontariusz.pl / wolo123)\n  - Instytucja / Biblioteka (kontakt@biblioteka-mickiewicza.pl / inst123)\n');
});
