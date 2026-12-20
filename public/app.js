const $ = id => document.getElementById(id);
const seen = new Set();
let first = true;
let state = null;
let selected = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text; // always textContent: memos are untrusted
  return e;
}

function ago(ms) {
  if (!ms) return 'только что';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'только что';
  const m = Math.round(s / 60); if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60); if (h < 24) return `${h} ч назад`;
  return new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

function toast(text) {
  const t = $('toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 1800);
}

async function copy(text, label) {
  try { await navigator.clipboard.writeText(text); toast(`${label} скопирован(а)`); }
  catch { toast('Не удалось скопировать'); }
}

function renderList(ul, items, kind) {
  ul.replaceChildren();
  if (!items.length) {
    ul.append(el('li', 'empty', kind === 'in' ? 'Пока пусто — стань первым.' : 'Расходов пока нет.'));
    return;
  }
  for (const it of items) {
    const li = el('li');
    if (!first && !seen.has(it.id)) li.classList.add('new');
    seen.add(it.id);
    li.append(el('div', `ava${kind === 'out' ? ' out' : ''}`, kind === 'in' ? '🤍' : '🧾'));
    const mid = el('div');
    mid.append(el('div', 'who', kind === 'in' ? 'Анонимный донор' : (it.memo || 'Расход без описания')));
    if (kind === 'in' && it.memo) mid.append(el('div', 'msg', `«${it.memo}»`));
    const meta = el('div', 'meta');
    const status = it.confirmed ? `блок ${it.height}` : 'ожидает подтверждения…';
    meta.textContent = `${ago(it.time)} · ${status} · tx ${it.txid.slice(0, 10)}…${kind === 'out' && it.to ? ` · получатель ${it.to}` : ''}`;
    if (!it.confirmed) meta.classList.add('pending');
    mid.append(meta);
    li.append(mid);
    li.append(el('div', `amt${kind === 'out' ? ' out' : ''}`, `${kind === 'in' ? '+' : '−'}${it.zec} ZEC`));
    ul.append(li);
  }
}

function render(s) {
  const c = s.campaign;
  document.title = `${c.title} — Ashyq`;
  $('demo-banner').hidden = !s.demo;
  $('simulate').hidden = !s.demo;
  $('c-title').textContent = c.title;
  $('c-sub').textContent = `${c.city} · ${c.subtitle}`;
  $('c-story').textContent = c.story;
  $('c-org').textContent = `Организатор: ${c.organizer}`;
  $('goal').textContent = c.goalZec;
  $('address').textContent = s.address;
  $('ufvk').textContent = s.ufvk ?? (s.demo ? 'В демо-режиме ключа нет. После npm run setup здесь будет настоящий UFVK.' : '—');
  $('birthday').textContent = s.birthdayHeight ? `Сканируй с блока ${s.birthdayHeight} (дата создания кошелька сбора).` : '';
  $('net-name').textContent = s.demo ? 'demo' : 'testnet';
  $('height').textContent = s.tipHeight ?? '—';

  const dot = $('net-dot'); const nt = $('net-text');
  dot.className = 'dot';
  if (s.phase === 'live' && !s.lastError) { dot.classList.add('ok'); nt.textContent = s.demo ? 'демо-данные' : 'Zcash testnet · синхронизировано'; }
  else if (s.phase === 'error' || s.lastError) { dot.classList.add('err'); nt.textContent = 'нет связи с testnet, повторяю…'; }
  else { dot.classList.add('wait'); nt.textContent = 'синхронизация с блокчейном…'; }
  $('sync-note').textContent = s.lastSyncAt ? `обновлено ${new Date(s.lastSyncAt).toLocaleTimeString('ru-RU')}` : '';

  const L = s.ledger;
  if (!L) return;
  $('raised').textContent = L.raised;
  $('donors').textContent = L.donorCount;
  $('spent').textContent = L.spent;
  $('available').textContent = L.available;
  const pct = Math.min(100, (Number(L.raised) / Number(c.goalZec)) * 100 || 0);
  $('bar').style.width = `${pct}%`;
  renderList($('donations'), L.donations, 'in');
  renderList($('expenses'), L.expenses, 'out');
  first = false;
}

async function poll() {
  try {
    const r = await fetch('/api/state');
    state = await r.json();
    if (!$('amounts').childElementCount) setupAmounts(state.campaign.presets);
    render(state);
  } catch { /* server restarting */ }
}

function setupAmounts(presets) {
  const box = $('amounts');
  for (const p of presets) {
    const b = el('button', 'chip', `${p} ZEC`);
    b.onclick = () => { selected = p; $('amount').value = ''; markChips(); updateQr(); };
    b.dataset.v = p;
    box.append(b);
  }
  selected = presets[1] ?? presets[0];
  markChips();
  updateQr();
}

function markChips() {
  for (const b of $('amounts').children) b.classList.toggle('on', b.dataset.v === selected && !$('amount').value);
}

function currentAmount() { return $('amount').value.trim().replace(',', '.') || selected; }

let qrTimer; let lastUri = '';
function updateQr() {
  clearTimeout(qrTimer);
  qrTimer = setTimeout(async () => {
    const q = new URLSearchParams({ amount: currentAmount() ?? '', memo: $('memo').value });
    const r = await fetch(`/api/request?${q}`);
    const data = await r.json();
    if (!r.ok) { $('qr').textContent = 'Проверь сумму'; lastUri = ''; return; }
    $('qr').innerHTML = data.svg; // SVG generated by our server from a validated URI
    lastUri = data.uri;
  }, 200);
}

$('amount').addEventListener('input', () => { markChips(); updateQr(); });
$('memo').addEventListener('input', updateQr);
$('copy-uri').onclick = () => lastUri && copy(lastUri, 'Ссылка');
$('copy-addr').onclick = () => state && copy(state.address, 'Адрес');
$('copy-ufvk').onclick = () => state?.ufvk && copy(state.ufvk, 'Ключ');
$('simulate').onclick = async () => {
  await fetch('/api/demo/donate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ amount: currentAmount(), memo: $('memo').value }) });
  toast('Демо: пожертвование отправлено');
  $('memo').value = ''; updateQr();
  poll();
};

poll();
setInterval(poll, 4000);
