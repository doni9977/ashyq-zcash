// Demo mode: simulated data so the UI can be shown without a network connection.
// Always labeled as "ДЕМО" in the UI — it never pretends to be real chain data.
import { summarize, publicLedger, parseZat } from './ledger.js';

const MESSAGES = [
  'Держитесь, хвостики! 🐾', null, 'От студентов AITU', 'На корм для щенков', null,
  'Рахмет, что вы есть', 'Пусть всем найдётся дом', null, 'Из Алматы с любовью', 'На прививки',
];
const AMOUNTS = ['0.01', '0.05', '0.02', '0.1', '0.015', '0.05', '0.03', '0.25', '0.01', '0.04'];

export class DemoTracker {
  constructor() {
    const now = Date.now();
    this.height = 3_412_000;
    this.donations = AMOUNTS.slice(0, 6).map((a, i) => ({
      id: `demo-d${i}`, txid: `demo${i}`.padEnd(64, '0'), zat: parseZat(a), memo: MESSAGES[i],
      height: this.height - (6 - i) * 40, time: now - (6 - i) * 3_600_000, confirmed: true,
    }));
    this.expenses = [{
      id: 'demo-e0', txid: 'demoe0'.padEnd(64, '0'), zat: parseZat('0.08'), memo: 'Корм «Чаппи» 4×15 кг, чек №0412 (ТОО «ЗооМаркет»)',
      to: 'utest1qxy7demo0address0for0shelter0supplier0store9kq', height: this.height - 30, time: now - 2_400_000, confirmed: true,
    }];
    this.n = 6;
  }

  async start() {
    setInterval(() => this.tick(), 20_000).unref();
  }

  tick() {
    this.height += 1;
    // mark pending donations as confirmed, then maybe add a new pending one
    for (const d of this.donations) if (!d.confirmed) { d.confirmed = true; d.height = this.height; }
    if (Math.random() < 0.6) {
      const i = this.n++ % AMOUNTS.length;
      this.donations.push({
        id: `demo-d${this.n}`, txid: `demo${this.n}`.padEnd(64, '0'), zat: parseZat(AMOUNTS[i]), memo: MESSAGES[i],
        height: null, time: Date.now(), confirmed: false,
      });
    }
  }

  /** Lets the UI's "simulate donation" button add a donation instantly (demo only). */
  simulate(amount, memo) {
    this.donations.push({
      id: `demo-d${++this.n}`, txid: `demo${this.n}`.padEnd(64, '0'), zat: parseZat(amount), memo: memo?.slice(0, 280) || null,
      height: null, time: Date.now(), confirmed: false,
    });
  }

  get state() {
    return {
      phase: 'live', tipHeight: this.height, scannedHeight: this.height, lastSyncAt: Date.now(), lastError: null,
      ledger: publicLedger(summarize([...this.donations], [...this.expenses])),
    };
  }

  async stop() {}
}
