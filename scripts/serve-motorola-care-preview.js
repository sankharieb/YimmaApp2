"use strict";
// Local development transport for an Expo export:embed bundle. No lesson/data writes.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
function createPreviewServer(bundlePath) {
 const resolved = path.resolve(bundlePath);
 if (!fs.statSync(resolved).isFile()) throw Error('Expected an exported development bundle.');
 // Pin one export for the server lifetime, including its diagnostic digest.
 const bytes = fs.readFileSync(resolved);
 const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
 return http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/status') { response.end('packager-status:running'); return; }
  if (!pathname.endsWith('.bundle')) { response.writeHead(404); response.end(); return; }
  const size = bytes.length;
  console.log(`[Motorola preview] bundle request ${pathname}; bytes=${size}; sha256=${sha256}`);
  response.writeHead(200, { 'Content-Type': 'application/javascript', 'Content-Length': size, 'Cache-Control': 'no-store' });
  response.end(bytes);
 });
}
if (require.main === module) {
 const bundle = process.argv[2]; const port = Number(process.argv[3] || 8095);
 if (!bundle || !Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Usage: node scripts/serve-motorola-care-preview.js <bundle> [port]');
 createPreviewServer(bundle).listen(port, '0.0.0.0', () => console.log(`[Motorola preview] ready; IPv4 port=${port}; pid=${process.pid}`));
}
module.exports = { createPreviewServer };
