import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLedger, publicLedger, formatZat, parseZat, cleanMemo } from '../src/ledger.js';

const ME = 'acct-1';
const out = (o) => ({ pool: 'ironwood', outputIndex: 0, address: null, addressSource: 'unknown', isChange: false,
  changeClassification: 'recorded', receivingAccountIds: [], sendingAccountIds: [], memo: { kind: 'empty' }, ...o });

// Mock wallet: two donations, one expense with change back to us, one unconfirmed donation.
const txs = {
  d1: { minedHeight: 100, blockTime: 1000, outputs: [out({ value: 5_000_000n, receivingAccountIds: [ME], memo: { kind: 'text', text: 'Держитесь!' } })] },
  d2: { minedHeight: 105, blockTime: 2000, outputs: [out({ value: 1_000_000n, receivingAccountIds: [ME], memo: { kind: 'empty' } })] },
  e1: { minedHeight: 110, blockTime: 3000, outputs: [
    out({ value: 2_000_000n, sendingAccountIds: [ME], address: 'utest1supplieraddressxxxxxxxxxxxxxxxxxxx', memo: { kind: 'text', text: 'Корм, чек №12' } }),
    out({ outputIndex: 1, value: 3_990_000n, sendingAccountIds: [ME], receivingAccountIds: [ME], isChange: true }),
  ] },
  d3: { minedHeight: null, blockTime: null, outputs: [out({ value: 500_000n, receivingAccountIds: [ME], memo: { kind: 'text', text: '  <b>hi</b>\u0007 ' } })] },
};
const wallet = {
  async getHistory({ accountId, cursor }) {
    assert.equal(accountId, ME);
    const ids = Object.keys(txs);
    const page = cursor ? ids.slice(2) : ids.slice(0, 2);
    return { items: page.map(txid => ({ txid, minedHeight: txs[txid].minedHeight, blockTime: txs[txid].blockTime })), nextCursor: cursor ? null : 'p2' };
  },
  async getTransaction({ txid }) {
    return { txid, outputs: txs[txid].outputs.map(o => ({ ...o, txid })) };
  },
};

test('builds donations and expenses, excluding change, across history pages', async () => {
  const ledger = await buildLedger(/** @type {any} */ (wallet), ME);
  assert.equal(ledger.donations.length, 3);
  assert.equal(ledger.expenses.length, 1);
  assert.equal(ledger.raised, 6_500_000n);
  assert.equal(ledger.spent, 2_000_000n);
  // newest first, unconfirmed on top
  assert.equal(ledger.donations[0].txid, 'd3');
  assert.equal(ledger.donations[0].confirmed, false);
  const pub = publicLedger(ledger);
  assert.equal(pub.raised, '0.065');
  assert.equal(pub.available, '0.045');
  assert.equal(pub.expenses[0].memo, 'Корм, чек №12');
  assert.match(pub.expenses[0].to, /…/);
  // donations never expose a sender address
  for (const d of pub.donations) assert.equal('to' in d || 'from' in d, false);
  // memo is cleaned (control chars stripped, trimmed); HTML is escaped by the client, not here
  assert.equal(pub.donations[0].memo, '<b>hi</b>');
});

test('zatoshi formatting round-trips', () => {
  assert.equal(formatZat(parseZat('0.00000001')), '0.00000001');
  assert.equal(formatZat(parseZat('12.5')), '12.5');
  assert.equal(formatZat(100_000_000n), '1');
  assert.throws(() => parseZat('1.123456789'));
});

test('cleanMemo ignores binary/empty memos and caps length', () => {
  assert.equal(cleanMemo({ kind: 'binary', bytes: new Uint8Array([1]) }), null);
  assert.equal(cleanMemo({ kind: 'empty' }), null);
  assert.equal(cleanMemo({ kind: 'text', text: 'x'.repeat(400) }).length, 281);
});
