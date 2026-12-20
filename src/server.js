// Ashyq web server: serves the campaign page and a small JSON API.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import QRCode from 'qrcode';
import { ROOT, PORT, PUBLIC_PATH, readJson, loadCampaign } from './config.js';
import { paymentUri } from './zip321.js';

const DEMO = process.env.DEMO === '1';
const STATIC_DIR = join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const DEMO_ADDRESS = 'utest1demo0address0not0real0run0npm0run0setup0for0a0real0testnet0campaign0address';

const campaign = await loadCampaign();
const pub = await readJson(PUBLIC_PATH, null);

if (!DEMO && !pub) {
  console.error('\n❌ Кампания ещё не создана. Выполни сначала:  npm run setup\n   (или запусти демо без сети:  npm run demo)\n');
  process.exit(1);
}

let tracker;
if (DEMO) {
  const { DemoTracker } = await import('./demo.js');
  tracker = new DemoTracker();
} else {
  const { Tracker } = await import('./tracker.js');
  tracker = new Tracker({ ufvk: pub.ufvk, birthdayHeight: pub.birthdayHeight });
}
const address = pub?.address ?? DEMO_ADDRESS;

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req, limit = 4096) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new Error('body too large'); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/state') {
      return send(res, 200, {
        network: 'testnet', demo: DEMO, campaign, address,
        ufvk: pub?.ufvk ?? null, birthdayHeight: pub?.birthdayHeight ?? null,
        endpoint: DEMO ? null : (await import('./zcash.js')).activeEndpoint,
        ...tracker.state,
      });
    }
    if (url.pathname === '/api/request') {
      const amount = url.searchParams.get('amount') || undefined;
      const memo = (url.searchParams.get('memo') || '').trim().slice(0, 280) || undefined;
      let uri;
      try { uri = paymentUri({ address, amount, memo }); }
      catch (e) { return send(res, 400, { error: e.message }); }
      const svg = await QRCode.toString(uri, { type: 'svg', errorCorrectionLevel: 'L', margin: 1, color: { dark: '#1b1b1f', light: '#ffffff' } });
      return send(res, 200, { uri, svg });
    }
    if (url.pathname === '/api/demo/donate' && req.method === 'POST') {
      if (!DEMO) return send(res, 404, { error: 'demo only' });
      const { amount, memo } = await readBody(req);
      try { /** @type {any} */ (tracker).simulate(String(amount), typeof memo === 'string' ? memo : null); }
      catch (e) { return send(res, 400, { error: e.message }); }
      return send(res, 200, { ok: true });
    }
    // static files
    const rel = url.pathname === '/' ? 'index.html' : normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (rel.includes('..')) return send(res, 400, 'bad path', 'text/plain');
    const file = join(STATIC_DIR, rel);
    const body = await readFile(file).catch(() => null);
    if (!body) return send(res, 404, 'not found', 'text/plain');
    return send(res, 200, body, TYPES[extname(file)] ?? 'application/octet-stream');
  } catch (error) {
    console.error(error);
    return send(res, 500, { error: 'internal error' });
  }
});

server.listen(PORT, '127.0.0.1', async () => {
  console.log(`\n✅ Ashyq запущен: http://localhost:${PORT}  ${DEMO ? '(ДЕМО-режим, данные симулированы)' : '(Zcash testnet)'}\n`);
  try { await tracker.start(); }
  catch (error) { console.error('❌ Не удалось подключиться к Zcash testnet:', error?.message ?? error); }
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await tracker.stop(); process.exit(0); });
