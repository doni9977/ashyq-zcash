// Organizer spends campaign funds with a public purpose (memo). The spend shows up in the
// site's expense report automatically, because the viewing key also reveals outgoing payments.
// Usage: npm run spend -- 0.005 "Корм 15 кг, чек №0412" [recipient-address]
// Without a recipient, the demo donor wallet plays the role of the supplier.
import { loadKeys } from '../src/config.js';
import { parseZat, formatZat } from '../src/ledger.js';
import { openLight, openWallet, importSeedAccount, syncOnce, sendPayment, closeQuietly } from '../src/zcash.js';

const [amountText, memo, toArg] = process.argv.slice(2);
if (!amountText || !memo) {
  console.log('Использование: npm run spend -- 0.005 "Назначение платежа" [адрес получателя]');
  process.exit(1);
}
const amount = parseZat(amountText);
const keys = await loadKeys();
const to = toArg ?? keys.donor.address;

const light = await openLight();
const wallet = await openWallet();
let acc;
try {
  acc = await importSeedAccount(wallet, light, keys.organizer.mnemonic, keys.birthdayHeight, 'organizer');
  console.log('🔄 Синхронизирую кошелёк сбора…');
  await syncOnce(wallet);
  const { amounts } = await wallet.getBalance({ accountId: acc.account.id });
  const spendable = amounts?.ironwood.spendable ?? 0n;
  console.log(`💰 Доступно в сборе: ${formatZat(spendable)} TAZ`);
  if (spendable < amount) {
    console.log('⏳ Недостаточно подтверждённых средств (нужно 3 подтверждения после пожертвования).');
    process.exit(1);
  }
  console.log(`📤 Расход ${formatZat(amount)} TAZ: «${memo}»…`);
  const result = await sendPayment(wallet, acc.account.id, { to, amount, memo, requestId: `spend-${Date.now()}` });
  console.log(`\n✅ Отправлено! txid: ${result.txids.join(', ') || '(ожидает)'}\n   Расход появится в отчёте на сайте через 1–3 минуты.\n`);
} finally {
  await closeQuietly(acc?.binding);
  await wallet.close();
  await closeQuietly(acc?.signer);
}
process.exit(0);
