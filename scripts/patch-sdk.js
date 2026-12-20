// Runs after `npm install`. @zcashlabs/zcash.js 2.0.1 accepts light-server protocol
// v0.5.0, v0.6.0 and v0.7.0-pq.1, but testnet.zec.rocks now reports the final v0.7.0.
// v0.7.0 is the released form of v0.7.0-pq.1, so we add it to the accepted list.
// Idempotent; does nothing once the SDK supports v0.7.0 itself.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', '@zcashlabs', 'zcash.js', 'dist');
const patches = [
  { file: join(root, 'src', 'clients', 'light-server-observation.js'), from: "['v0.5.0', 'v0.6.0', 'v0.7.0-pq.1']", to: "['v0.5.0', 'v0.6.0', 'v0.7.0', 'v0.7.0-pq.1']" },
];

for (const { file, from, to } of patches) {
  let text;
  try { text = await readFile(file, 'utf8'); } catch { console.warn(`[patch-sdk] не найден ${file}, пропускаю`); continue; }
  if (text.includes(to) || /['"]v0\.7\.0['"]/.test(text)) { console.log('[patch-sdk] SDK уже поддерживает протокол v0.7.0'); continue; }
  if (!text.includes(from)) { console.warn('[patch-sdk] версия SDK изменилась, патч не применён'); continue; }
  await writeFile(file, text.replace(from, to));
  console.log('[patch-sdk] добавлена поддержка протокола lightwalletd v0.7.0 (testnet.zec.rocks)');
}
