// Live tracker: imports the campaign's public viewing key into an in-memory watch-only
// wallet, keeps it synced with Zcash testnet and rebuilds the public ledger.
import { openLight, openWallet, importViewingKey, syncOnce } from './zcash.js';
import { buildLedger, publicLedger } from './ledger.js';

const POLL_MS = Number(process.env.POLL_MS ?? 15_000);

export class Tracker {
  constructor({ ufvk, birthdayHeight }) {
    this.ufvk = ufvk;
    this.birthdayHeight = birthdayHeight;
    this.state = { phase: 'starting', tipHeight: null, scannedHeight: null, lastSyncAt: null, lastError: null, ledger: null };
    this.stopped = false;
  }

  async start() {
    // Retry the initial connection: the light server may be briefly unreachable.
    while (!this.stopped) {
      try {
        this.light = await openLight();
        this.wallet = await openWallet();
        this.account = await importViewingKey(this.wallet, this.light, this.ufvk, this.birthdayHeight);
        break;
      } catch (error) {
        this.state.phase = 'error';
        this.state.lastError = `Нет связи с Zcash testnet: ${error?.message ?? error}`;
        console.error('[start]', this.state.lastError, '— повтор через 15 с');
        try { await this.wallet?.close(); } catch { /* ignore */ }
        this.wallet = undefined;
        await new Promise(r => setTimeout(r, POLL_MS));
      }
    }
    this.loop();
  }

  async loop() {
    while (!this.stopped) {
      try {
        this.state.phase = this.state.ledger ? 'live' : 'syncing';
        const status = await syncOnce(this.wallet);
        const ledger = await buildLedger(this.wallet, this.account.id);
        this.state = {
          phase: 'live',
          tipHeight: status.scan.tipHeight,
          scannedHeight: status.scan.fullyScannedHeight ?? status.scan.maxScannedHeight,
          lastSyncAt: Date.now(),
          lastError: null,
          ledger: publicLedger(ledger),
        };
        console.log(`[sync] высота ${this.state.tipHeight}: собрано ${this.state.ledger.raised} ZEC, пожертвований ${this.state.ledger.donorCount}`);
      } catch (error) {
        this.state.lastError = error?.message ?? String(error);
        this.state.phase = this.state.ledger ? 'live' : 'error';
        console.error('[sync] ошибка:', this.state.lastError);
      }
      await new Promise(r => setTimeout(r, POLL_MS));
    }
  }

  async stop() {
    this.stopped = true;
    try { await this.wallet?.close(); } catch { /* ignore */ }
  }
}
