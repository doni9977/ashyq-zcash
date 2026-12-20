import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PRIVATE_DIR = join(ROOT, 'private');
export const KEYS_PATH = join(PRIVATE_DIR, 'keys.json');       // seed phrases — never commit
export const PUBLIC_PATH = join(PRIVATE_DIR, 'public.json');   // address + viewing key (safe to publish)
// Light servers to try in order. Override with ZCASH_LIGHTWALLETD (comma-separated).
export const ENDPOINTS = (process.env.ZCASH_LIGHTWALLETD ?? 'https://testnet.zec.rocks:443,https://lwd.testnet.zec.pro:443')
  .split(',').map(s => s.trim()).filter(Boolean);
export const PORT = Number(process.env.PORT ?? 3000);

export async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

/** Atomic write; `secret` files get mode 0600. */
export async function writeJson(path, value, { secret = false } = {}) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n', { mode: secret ? 0o600 : 0o644 });
  await rename(tmp, path);
}

export async function loadCampaign() {
  return readJson(join(ROOT, 'campaign.json'));
}

export async function loadKeys() {
  try { return await readJson(KEYS_PATH); }
  catch (error) {
    if (error.code === 'ENOENT') throw new Error('Нет кошельков. Сначала выполни: npm run setup');
    throw error;
  }
}
