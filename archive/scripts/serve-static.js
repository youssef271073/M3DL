/**
 * Static file server for E2E testing.
 * Serves the www directory on a configurable port.
 * Used by Playwright to test frontend HTML pages.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.STATIC_PORT || 8080;
const WWW_DIR = path.resolve(__dirname, '..', 'www');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml',
  '.map': 'application/json',
};

const server = http.createServer((req, res) => {
  let filePath = path.join(WWW_DIR, req.url === '/' ? 'index.html' : req.url);

  // Remove query strings
  filePath = filePath.split('?')[0];

  // Security: prevent directory traversal
  if (!filePath.startsWith(WWW_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        // Try to serve from www/css/ or www/js/ subdirectories
        const altPaths = [
          path.join(WWW_DIR, 'css', path.basename(filePath)),
          path.join(WWW_DIR, 'js', path.basename(filePath)),
          path.join(WWW_DIR, 'svg', path.basename(filePath)),
        ];
        let tried = 0;
        const tryNext = () => {
          if (tried >= altPaths.length) {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }
          const altPath = altPaths[tried++];
          fs.readFile(altPath, (err2, data2) => {
            if (err2) {
              tryNext();
            } else {
              const altExt = path.extname(altPath);
              res.writeHead(200, { 'Content-Type': MIME_TYPES[altExt] || contentType });
              res.end(data2);
            }
          });
        };
        tryNext();
      } else {
        res.writeHead(500);
        res.end('Internal Server Error');
      }
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`Static file server running on http://localhost:${PORT}`);
  console.log(`Serving: ${WWW_DIR}`);
});

module.exports = server;