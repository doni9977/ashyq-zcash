// Thin helpers around @zcashlabs/zcash.js (testnet, in-memory wallets).
// In-memory storage is used on purpose: persistent Node wallets in the SDK currently need
// Linux + flock, and memory wallets work the same on macOS. Each run rescans from the
// campaign's birthday height, which is fast because the birthday is recent.
import {
  accountIndex, createLightClient, createWalletClient, resolveBirthday, viewing,
} from '@zcashlabs/zcash.js';
import { ENDPOINTS } from './config.js';

/** Endpoint chosen by openLight(); wallets reuse it. */
export let activeEndpoint = ENDPOINTS[0];

/** Ironwood-only unified address (Orchard receiver encoding) — matches the SDK's default spend policy. */
export const ADDRESS_REQUEST = /** @type {const} */ ({
  format: 'unified', transparent: 'omit', sapling: 'omit', ironwood: 'require',
});

/** Connects to the first reachable testnet light server (checked with a tip request). */
export async function openLight() {
  const errors = [];
  for (const endpoint of ENDPOINTS) {
    try {
      const light = await createLightClient(endpoint, { network: 'testnet' });
      await light.getTip({ signal: AbortSignal.timeout(15_000) });
      activeEndpoint = endpoint;
      return light;
    } catch (error) {
      errors.push(`${endpoint}: ${error?.message ?? error}`);
    }
  }
  throw new Error(`Ни один сервер testnet не ответил:\n  ${errors.join('\n  ')}`);
}

export async function openWallet() {
  return createWalletClient(activeEndpoint, { network: 'testnet', storage: { kind: 'memory' } });
}

/** @param {import('@zcashlabs/zcash.js').LightClient} light @param {number} height */
export async function birthdayAt(light, height) {
  return resolveBirthday({ light, firstScanHeight: height });
}

/** Imports a seed-phrase account and attaches its signer so it can send. */
/** @param {import('@zcashlabs/zcash.js').WalletClient} wallet @param {import('@zcashlabs/zcash.js').LightClient} light @param {string} mnemonicText @param {number} birthdayHeight @param {string} name */
export async function importSeedAccount(wallet, light, mnemonicText, birthdayHeight, name) {
  const mnemonic = new TextEncoder().encode(mnemonicText);
  try {
    const { account, signer } = await wallet.accounts.import({
      mnemonic, accountIndex: accountIndex(0), birthday: await birthdayAt(light, birthdayHeight), name,
    });
    const binding = await wallet.accounts.attachSigner({ accountId: account.id, signer });
    if (binding.state !== 'ready') throw new Error(`signer not ready: ${binding.state}`);
    return { account, signer, binding };
  } finally {
    mnemonic.fill(0);
  }
}

/** Imports a public viewing key as a watch-only account (cannot spend). */
/** @param {import('@zcashlabs/zcash.js').WalletClient} wallet @param {import('@zcashlabs/zcash.js').LightClient} light @param {string} ufvk @param {number} birthdayHeight */
export async function importViewingKey(wallet, light, ufvk, birthdayHeight) {
  return wallet.accounts.import({
    viewingKey: ufvk, birthday: await birthdayAt(light, birthdayHeight), viewOnly: true, name: 'Ashyq campaign (watch-only)',
  });
}

/** Exports the account's Unified Full Viewing Key (lets anyone audit, never spend). */
/** @param {import('@zcashlabs/zcash.js').MemorySigner} signer @param {import('@zcashlabs/zcash.js').Network} network */
export async function exportUfvk(signer, network) {
  const descriptor = await signer.getAccount({ network, selector: { kind: 'derived', accountIndex: accountIndex(0) } });
  try {
    return await viewing.export({ account: descriptor, format: 'ufvk', acknowledge: 'discloses-viewing-authority' });
  } finally {
    await descriptor.viewing.dispose();
  }
}

/** @param {import('@zcashlabs/zcash.js').WalletClient} wallet */
export async function syncOnce(wallet, timeoutMs = 300_000) {
  const status = await wallet.sync({ signal: AbortSignal.timeout(timeoutMs) });
  if (!status.targetReached) throw new Error('Синхронизация не дошла до конца — попробуй ещё раз');
  return status;
}

/** @param {import('@zcashlabs/zcash.js').WalletClient} wallet @param {import('@zcashlabs/zcash.js').AccountId} accountId */
export async function receiveAddress(wallet, accountId) {
  const current = await wallet.addresses.current({ accountId, request: ADDRESS_REQUEST });
  if (current) return current;
  return (await wallet.addresses.next({ accountId, request: ADDRESS_REQUEST })).address;
}

/** Sends and returns as soon as the transaction is dispatched (does not wait for mining). */
/** @param {import('@zcashlabs/zcash.js').WalletClient} wallet @param {import('@zcashlabs/zcash.js').AccountId} accountId @param {{to: string, amount: bigint, memo?: string, requestId: string}} p */
export async function sendPayment(wallet, accountId, { to, amount, memo, requestId }) {
  const pending = await wallet.send({
    accountId, to, amount, ...(memo ? { memo: { text: memo } } : {}), idempotencyKey: requestId,
  });
  const state = await pending.snapshot();
  return { operationId: pending.operationId, txids: state.steps.map(s => s.txid).filter(Boolean), phase: state.phase };
}

export async function closeQuietly(...things) {
  for (const t of things) { try { await t?.dispose?.(); } catch { /* ignore */ } }
}
