// Shows addresses and balances of both test wallets. Usage: npm run status
import { loadKeys } from '../src/config.js';
import { formatZat } from '../src/ledger.js';
import { openLight, openWallet, importSeedAccount, syncOnce, closeQuietly } from '../src/zcash.js';

const keys = await loadKeys();
const light = await openLight();
console.log(`Высота блока testnet: ${(await light.getTip()).height}\n`);
for (const role of ['organizer', 'donor']) {
  const wallet = await openWallet();
  let acc;
  try {
    acc = await importSeedAccount(wallet, light, keys[role].mnemonic, keys.birthdayHeight, role);
    await syncOnce(wallet);
    const { amounts } = await wallet.getBalance({ accountId: acc.account.id });
    const label = role === 'organizer' ? '📮 Сбор ' : '🧑 Донор';
    console.log(`${label}: всего ${amounts ? formatZat(amounts.total) : '?'} TAZ, доступно ${amounts ? formatZat(amounts.ironwood.spendable) : '?'} TAZ`);
    console.log(`   ${keys[role].address}\n`);
  } finally {
    await closeQuietly(acc?.binding);
    await wallet.close();
    await closeQuietly(acc?.signer);
  }
}
process.exit(0);
