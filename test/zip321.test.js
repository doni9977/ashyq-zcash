import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paymentUri, encodeMemo, decodeMemo, normalizeAmount } from '../src/zip321.js';

const UA = 'utest1abc123';

test('builds a ZIP-321 URI with amount and base64url memo (no padding)', () => {
  const uri = paymentUri({ address: UA, amount: '0.050', memo: 'Держитесь! 🐾' });
  const [, query] = uri.split('?');
  const params = new URLSearchParams(query);
  assert.equal(uri.startsWith(`zcash:${UA}?`), true);
  assert.equal(params.get('amount'), '0.05');
  assert.equal(params.get('memo').includes('='), false);
  assert.equal(decodeMemo(params.get('memo')), 'Держитесь! 🐾');
});

test('omits empty params', () => {
  assert.equal(paymentUri({ address: UA }), `zcash:${UA}`);
});

test('normalizes amounts and rejects bad ones', () => {
  assert.equal(normalizeAmount('007.10'), '7.1');
  assert.equal(normalizeAmount('1'), '1');
  assert.throws(() => normalizeAmount('0'));
  assert.throws(() => normalizeAmount('1.123456789'));
  assert.throws(() => normalizeAmount('-1'));
  assert.throws(() => normalizeAmount('1e3'));
});

test('rejects memo to transparent address and memos over 512 bytes', () => {
  assert.throws(() => paymentUri({ address: 'tmABC', memo: 'hi' }));
  assert.throws(() => encodeMemo('я'.repeat(300))); // 600 bytes
});
