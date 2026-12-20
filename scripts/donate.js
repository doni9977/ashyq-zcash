// Demo donor: sends a shielded testnet donation with a message (memo) to the campaign.
// Usage: npm run donate -- 0.01 "Держитесь, хвостики!"
import { loadKeys, readJson, PUBLIC_PATH } from '../src/config.js';
import { parseZat, formatZat } from '../src/ledger.js';
import { openLight, openWallet, importSeedAccount, syncOnce, sendPayment, closeQuietly } from '../src/zcash.js';

const [amountText = '0.01', memo = ''] = process.argv.slice(2);
const amount = parseZat(amountText);
if (amount <= 0n || amount > parseZat('1')) throw new Error('Сумма должна быть от 0 до 1 TAZ');

const keys = await loadKeys();
const pub = await readJson(PUBLIC_PATH);
const light = await openLight();
const wallet = await openWallet();
let acc;
try {
  acc = await importSeedAccount(wallet, light, keys.donor.mnemonic, keys.birthdayHeight, 'donor');
  console.log('🔄 Синхронизирую кошелёк донора…');
  await syncOnce(wallet);
  const { amounts } = await wallet.getBalance({ accountId: acc.account.id });
  const spendable = amounts?.ironwood.spendable ?? 0n;
  console.log(`💰 Доступно у донора: ${formatZat(spendable)} TAZ${amounts ? ` (всего ${formatZat(amounts.total)})` : ''}`);
  if (spendable < amount) {
    console.log(`\n⏳ Недостаточно доступных средств. Пополни адрес донора с крана и подожди ~5 минут (3 подтверждения):\n${keys.donor.address}\n`);
    process.exit(1);
  }
  console.log(`📤 Отправляю ${formatZat(amount)} TAZ${memo ? ` с сообщением «${memo}»` : ''}… (первый раз может занять минуту)`);
  const result = await sendPayment(wallet, acc.account.id, { to: pub.address, amount, memo, requestId: `donate-${Date.now()}` });
  console.log(`\n✅ Отправлено! txid: ${result.txids.join(', ') || '(ожидает)'}\n   Через 1–3 минуты пожертвование появится на сайте.\n`);
} finally {
  await closeQuietly(acc?.binding);
  await wallet.close();
  await closeQuietly(acc?.signer);
}
process.exit(0);
