// One-time setup on Zcash testnet:
//  1) creates two fresh test wallets: the CAMPAIGN (organizer) and a DONOR used for the demo
//  2) saves seed phrases to private/keys.json (never committed, never shown on the site)
//  3) exports the campaign's public viewing key + address to private/public.json
import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { KEYS_PATH, PUBLIC_PATH, readJson, writeJson } from '../src/config.js';
import { openLight, openWallet, importSeedAccount, exportUfvk, syncOnce, receiveAddress, closeQuietly } from '../src/zcash.js';

const FAUCET = 'https://faucet.testnet.valargroup.dev';

const existing = await readJson(KEYS_PATH, null);
let keys = existing;
console.log('🔌 Подключаюсь к Zcash testnet…');
const light = await openLight();

if (!keys) {
  const tip = await light.getTip();
  keys = {
    network: 'testnet',
    birthdayHeight: tip.height - 10,
    organizer: { mnemonic: generateMnemonic(wordlist, 256) },
    donor: { mnemonic: generateMnemonic(wordlist, 256) },
  };
  await writeJson(KEYS_PATH, keys, { secret: true }); // save seeds BEFORE anything else
  console.log(`🆕 Созданы два тестовых кошелька (высота блока ${keys.birthdayHeight}). Сид-фразы: private/keys.json`);
} else {
  console.log('ℹ️  Кошельки уже созданы ранее — использую private/keys.json');
}

let ufvk;
for (const role of ['organizer', 'donor']) {
  const wallet = await openWallet();
  let acc;
  try {
    acc = await importSeedAccount(wallet, light, keys[role].mnemonic, keys.birthdayHeight, role);
    await syncOnce(wallet);
    keys[role].address = await receiveAddress(wallet, acc.account.id);
    if (role === 'organizer') ufvk = await exportUfvk(acc.signer, light.network);
  } finally {
    await closeQuietly(acc?.binding);
    await wallet.close();
    await closeQuietly(acc?.signer);
  }
}
await writeJson(KEYS_PATH, keys, { secret: true });
await writeJson(PUBLIC_PATH, { network: 'testnet', birthdayHeight: keys.birthdayHeight, address: keys.organizer.address, ufvk });

console.log(`
✅ Готово!

📮 Адрес СБОРА (сюда жертвуют, он будет на сайте):
${keys.organizer.address}

🧑 Адрес ТЕСТОВОГО ДОНОРА (пополни его с крана, чтобы показать пожертвование в демо):
${keys.donor.address}

👉 Дальше:
  1. Открой кран ${FAUCET} и отправь тестовые TAZ на адрес донора (выше).
  2. Запусти сайт:      npm start      → http://localhost:3000
  3. Через ~5 минут (3 подтверждения) пожертвуй:  npm run donate -- 0.01 "Держитесь!"
`);
process.exit(0);
