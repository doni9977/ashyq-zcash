// ZIP-321 payment request URIs: https://zips.z.cash/zip-0321
// zcash:<address>?amount=<ZEC>&memo=<base64url, no padding>

export const MEMO_MAX_BYTES = 512;

/** UTF-8 text -> base64url without padding (ZIP-321 memo encoding). */
export function encodeMemo(text) {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.length > MEMO_MAX_BYTES) throw new RangeError(`memo is ${bytes.length} bytes; max ${MEMO_MAX_BYTES}`);
  return bytes.toString('base64url');
}

export function decodeMemo(encoded) {
  return Buffer.from(encoded, 'base64url').toString('utf8');
}

/** Validates a decimal ZEC amount string (max 8 decimals) and normalizes it. */
export function normalizeAmount(amount) {
  const text = String(amount).trim();
  if (!/^\d{1,8}(\.\d{1,8})?$/.test(text)) throw new RangeError('amount must be a decimal ZEC value with up to 8 decimals');
  const [whole, frac = ''] = text.split('.');
  const wholeNorm = whole.replace(/^0+(?=\d)/, '');
  const fracNorm = frac.replace(/0+$/, '');
  const out = fracNorm ? `${wholeNorm}.${fracNorm}` : wholeNorm;
  if (out === '0') throw new RangeError('amount must be greater than zero');
  return out;
}

/** Builds a single-recipient ZIP-321 URI. Memo is only allowed for shielded recipients. */
/** @param {{address: string, amount?: string, memo?: string, message?: string}} p */
export function paymentUri({ address, amount, memo, message }) {
  if (!address || !/^[a-z0-9]+$/i.test(address)) throw new TypeError('invalid address');
  if (memo && address.startsWith('t')) throw new TypeError('memo is not allowed for transparent addresses');
  const params = [];
  if (amount !== undefined && amount !== null && amount !== '') params.push(`amount=${normalizeAmount(amount)}`);
  if (memo) params.push(`memo=${encodeMemo(memo)}`);
  if (message) params.push(`message=${encodeURIComponent(message)}`);
  return `zcash:${address}${params.length ? `?${params.join('&')}` : ''}`;
}
