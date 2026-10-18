"use strict";
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPreviewServer } = require('../../scripts/serve-motorola-care-preview');
(async () => {
 const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yimma-preview-'));
 const file = path.join(directory, 'preview.bundle');
 const bytes = Buffer.from('var __DEV__=true; // Narration and authored source stay unchanged.\n');
 fs.writeFileSync(file, bytes);
 const server = createPreviewServer(file);
 fs.writeFileSync(file,'A later build must not alter an already running preview.');
 await new Promise(resolve => server.listen(0, '0.0.0.0', resolve));
 try {
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal(await (await fetch(base + '/status')).text(), 'packager-status:running');
  const response = await fetch(base + '/node_modules/expo-router/entry.bundle?platform=android&dev=true');
  assert.equal(response.status,200); assert.equal(response.headers.get('content-length'), String(bytes.length));
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
  assert.equal((await fetch(base+'/unavailable.png')).status,404);
  assert.equal((await fetch(base+'/file.bundle/private')).status,404);
 } finally { await new Promise(resolve=>server.close(resolve)); fs.rmSync(directory,{recursive:true}); }
 console.log('Motorola transport PASS: reachable IPv4 status, exact exported bytes, unknown routes rejected.');
})().catch(error=>{console.error(error);process.exitCode=1;});
