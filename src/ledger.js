// Turns a watch-only wallet's history into a public ledger:
//   donations — outputs received from outside (amount, time, memo; never the sender)
//   expenses  — outputs the campaign sent to someone else (amount, recipient, memo/purpose)
// Change outputs and self-transfers are excluded.

export const ZAT_PER_ZEC = 100_000_000n;
const MEMO_MAX_CHARS = 280;

/** bigint zatoshis -> "0.0125" */
export function formatZat(zat) {
  const neg = zat < 0n; const v = neg ? -zat : zat;
  const whole = v / ZAT_PER_ZEC; const frac = (v % ZAT_PER_ZEC).toString().padStart(8, '0').replace(/0+$/, '');
  return `${neg ? '-' : ''}${whole}${frac ? `.${frac}` : ''}`;
}

/** "0.0125" -> 1250000n */
export function parseZat(text) {
  const m = /^(\d+)(?:\.(\d{1,8}))?$/.exec(String(text).trim());
  if (!m) throw new RangeError(`invalid ZEC amount: ${text}`);
  return BigInt(m[1]) * ZAT_PER_ZEC + BigInt((m[2] ?? '').padEnd(8, '0'));
}

/** @param {import('@zcashlabs/zcash.js').Memo | null | undefined} memo */
export function cleanMemo(memo) {
  if (!memo || memo.kind !== 'text') return null;
  // Strip control chars (keep newlines), trim, cap length. Rendering escapes HTML on the client.
  const text = memo.text.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
  if (!text) return null;
  return text.length > MEMO_MAX_CHARS ? `${text.slice(0, MEMO_MAX_CHARS)}…` : text;
}

/** @param {import('@zcashlabs/zcash.js').WalletClient} wallet @param {import('@zcashlabs/zcash.js').AccountId} accountId */
export async function readAllHistory(wallet, accountId) {
  const items = [];
  let cursor;
  do {
    const page = await wallet.getHistory({ accountId, limit: 200, ...(cursor ? { cursor } : {}) });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return items;
}

/** @param {import('@zcashlabs/zcash.js').WalletClient} wallet @param {import('@zcashlabs/zcash.js').AccountId} accountId */
export async function buildLedger(wallet, accountId) {
  const history = await readAllHistory(wallet, accountId);
  const donations = []; const expenses = [];
  for (const entry of history) {
    const tx = await wallet.getTransaction({ txid: entry.txid });
    if (!tx) continue;
    const base = {
      txid: String(entry.txid),
      height: entry.minedHeight,
      time: entry.blockTime ? entry.blockTime * 1000 : null,
      confirmed: entry.minedHeight !== null,
    };
    for (const out of tx.outputs) {
      if (out.value === null || out.isChange === true) continue;
      const toUs = out.receivingAccountIds.includes(accountId);
      const fromUs = out.sendingAccountIds.includes(accountId);
      if (toUs && !fromUs) {
        donations.push({ ...base, id: `${base.txid}:${out.pool}:${out.outputIndex}`, zat: out.value, memo: cleanMemo(out.memo) });
      } else if (fromUs && !toUs) {
        expenses.push({ ...base, id: `${base.txid}:${out.pool}:${out.outputIndex}`, zat: out.value, memo: cleanMemo(out.memo), to: out.address });
      }
    }
  }
  return summarize(donations, expenses);
}

export function summarize(donations, expenses) {
  const byNewest = (a, b) => (b.height ?? Infinity) - (a.height ?? Infinity) || (b.time ?? 0) - (a.time ?? 0);
  donations.sort(byNewest); expenses.sort(byNewest);
  const raised = donations.reduce((s, d) => s + d.zat, 0n);
  const spent = expenses.reduce((s, e) => s + e.zat, 0n);
  return { donations, expenses, raised, spent };
}

/** JSON-safe public view of a ledger (bigint -> ZEC strings). */
export function publicLedger(ledger) {
  const shortAddr = a => (a && a.length > 24 ? `${a.slice(0, 12)}…${a.slice(-8)}` : a ?? null);
  return {
    raised: formatZat(ledger.raised),
    spent: formatZat(ledger.spent),
    available: formatZat(ledger.raised - ledger.spent),
    donorCount: ledger.donations.length,
    donations: ledger.donations.map(d => ({ id: d.id, zec: formatZat(d.zat), memo: d.memo, time: d.time, height: d.height, confirmed: d.confirmed, txid: d.txid })),
    expenses: ledger.expenses.map(e => ({ id: e.id, zec: formatZat(e.zat), memo: e.memo, time: e.time, height: e.height, confirmed: e.confirmed, txid: e.txid, to: shortAddr(e.to) })),
  };
}
