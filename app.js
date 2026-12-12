'use strict';
const KEY = 'hadaf-tala-v1';
const TYPES = ['پراپ', 'ولت واقعی', 'کیف پول', 'صرافی'];
const PHASES = { p1: 'مرحله اول', p2: 'مرحله دوم', funded: 'حساب واقعی', tournament: 'تورنمنت' };
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = v => { const n = parseFloat(String(v).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/,/g, '.')); return isNaN(n) ? null : n; };
const fmt = n => '$' + Number(n || 0).toLocaleString('fa-IR', { maximumFractionDigits: 2 });
const fmtPct = n => Number(n || 0).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + '٪';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);
const faDate = d => { try { return new Date(d + 'T00:00:00').toLocaleDateString('fa-IR'); } catch { return d; } };

let state = load();
let openHistory = new Set();
let statsFilter = 'all';
let rates = null;

function starter() {
  return {
    accounts: [
      { id: uid(), name: 'پراپ فنفیکس', type: 'پراپ', start: 1000, goal: 1100, keep: 1000, ddDaily: 5, ddTotal: 12, phase: 'p1', maxTrades: 2, lossCap: 20 },
      { id: uid(), name: 'ولت واقعی', type: 'ولت واقعی', start: 35.51, goal: 80, keep: 40 },
      { id: uid(), name: 'تراست ولت', type: 'کیف پول', start: 0, goal: 100, keep: 0 },
      { id: uid(), name: 'بیت‌پین', type: 'صرافی', start: 50.9, goal: 100, keep: 0 },
      { id: uid(), name: 'تورنمنت ای‌پلنت', type: 'پراپ', start: 1000, goal: 5000, keep: 1000, ddDaily: 10, ddTotal: 15, phase: 'tournament', maxTrades: 3, lossCap: 100 }
    ],
    entries: [],
    seededBitpin: true,
    seededTournament: true
  };
}
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) { const s = starter(); localStorage.setItem(KEY, JSON.stringify(s)); return s; }
    const s = JSON.parse(raw);
    if (!Array.isArray(s.accounts) || !Array.isArray(s.entries)) throw 0;
    let changed = false;
    const starterTether = s.accounts.find(a => a.name === 'تتر' && a.type === 'کیف پول' && a.start === 0 && a.goal === 100);
    if (starterTether) { starterTether.name = 'تراست ولت'; changed = true; }
    if (!s.seededBitpin) {
      if (!s.accounts.some(a => a.type === 'صرافی'))
        s.accounts.push({ id: uid(), name: 'بیت‌پین', type: 'صرافی', start: 50.9, goal: 100, keep: 0 });
      s.seededBitpin = true;
      changed = true;
    }
    if (!s.seededTournament) {
      if (!s.accounts.some(a => a.name && a.name.includes('تورنمنت')))
        s.accounts.push({ id: uid(), name: 'تورنمنت ای‌پلنت', type: 'پراپ', start: 1000, goal: 5000, keep: 1000, ddDaily: 10, ddTotal: 15, phase: 'tournament', maxTrades: 3, lossCap: 100 });
      s.seededTournament = true;
      changed = true;
    }
    if (!s.tournamentGoal5k) {
      const t = s.accounts.find(a => a.name === 'تورنمنت ای‌پلنت' && a.goal === 2000);
      if (t) t.goal = 5000;
      s.tournamentGoal5k = true;
      changed = true;
    }
    if (changed) localStorage.setItem(KEY, JSON.stringify(s));
    return s;
  } catch { return starter(); }
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
function account(id) { return state.accounts.find(a => a.id === id); }
function entryDelta(e) {
  if (e.kind === 'trade') return e.result || 0;
  if (e.kind === 'deposit') return e.amount || 0;
  return -(e.amount || 0);
}
function balance(acc) {
  return acc.start + state.entries.filter(e => e.accountId === acc.id).reduce((s, e) => s + entryDelta(e), 0);
}
function ddOf(acc) {
  return { daily: acc.ddDaily ?? 5, total: acc.ddTotal ?? 12 };
}
function ddClass(ratio, remain) {
  if (remain <= 0 || ratio < 0.25) return 'danger';
  if (ratio <= 0.5) return 'warn';
  return 'ok';
}
function ddLine(label, remain, allowance) {
  const ratio = allowance > 0 ? remain / allowance : 0;
  const cls = ddClass(ratio, remain);
  const w = Math.max(0, Math.min(100, ratio * 100));
  const amt = (remain < 0 ? '−' : '') + fmt(Math.abs(remain));
  return `<div class="dd-line">
    <div class="dd-row"><span>${label}</span><b class="${cls}">${amt}</b></div>
    <div class="dd-bar"><div class="${cls}" style="width:${w}%"></div></div>
  </div>`;
}
function propDdHtml(acc, bal) {
  const dd = ddOf(acc);
  const totalAllowance = acc.start * dd.total / 100;
  const remainTotal = bal - (acc.start - totalAllowance);
  const dailyAllowance = acc.start * dd.daily / 100;
  const dayDelta = state.entries
    .filter(e => e.accountId === acc.id && e.date === today())
    .reduce((s, e) => s + entryDelta(e), 0);
  const dayOpen = bal - dayDelta;
  const remainDaily = bal - (dayOpen - dailyAllowance);
  return `<div class="dd-box">
    ${ddLine('مانده تا دراداون روزانه', remainDaily, dailyAllowance)}
    ${ddLine('مانده تا کال شدن', remainTotal, totalAllowance)}
  </div>`;
}
const signed = n => (n < 0 ? '−' : n > 0 ? '+' : '') + fmt(Math.abs(n));
function dayLineHtml(acc) {
  if (acc.type !== 'پراپ' && acc.type !== 'ولت واقعی') return '';
  const maxT = acc.maxTrades ?? 2;
  const cap = acc.lossCap ?? 20;
  const trades = state.entries.filter(e => e.accountId === acc.id && e.kind === 'trade' && e.date === today());
  const net = trades.reduce((s, e) => s + (e.result || 0), 0);
  const done = trades.length >= maxT || net <= -cap;
  return `${done ? '<div class="day-banner">🛑 روز تمومه</div>' : ''}
    <div class="day-line ${done ? 'done' : ''}">
      <span>ترید امروز: ${trades.length.toLocaleString('fa-IR')} از ${maxT.toLocaleString('fa-IR')}</span>
      <span class="${net >= 0 ? 'pos' : 'neg'}">${signed(net)}</span>
    </div>`;
}
function statsHtml() {
  const chips = [`<button class="chip ${statsFilter === 'all' ? 'on' : ''}" data-act="statsFilter" data-id="all">همه</button>`]
    .concat(state.accounts.map(a =>
      `<button class="chip ${statsFilter === a.id ? 'on' : ''}" data-act="statsFilter" data-id="${a.id}">${esc(a.name)}</button>`)).join('');
  const trades = state.entries.filter(e => e.kind === 'trade' && (statsFilter === 'all' || e.accountId === statsFilter));
  let body;
  if (!trades.length) {
    body = '<div class="hist-empty">هنوز معامله‌ای ثبت نشده</div>';
  } else {
    const wins = trades.filter(t => t.result > 0);
    const losses = trades.filter(t => t.result < 0);
    const avgWin = wins.length ? wins.reduce((s, t) => s + t.result, 0) / wins.length : 0;
    const avgLoss = losses.length ? Math.abs(losses.reduce((s, t) => s + t.result, 0) / losses.length) : 0;
    const net = trades.reduce((s, t) => s + t.result, 0);
    const byDay = {};
    trades.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + t.result; });
    const days = Object.entries(byDay).sort((a, b) => b[1] - a[1]);
    const best = days[0], worst = days[days.length - 1];
    const tile = (l, v, cls = '') => `<div class="stat-tile"><span>${l}</span><b class="${cls}">${v}</b></div>`;
    body = `<div class="stat-grid">
      ${tile('تعداد ترید', trades.length.toLocaleString('fa-IR'))}
      ${tile('نرخ برد', fmtPct(wins.length / trades.length * 100))}
      ${tile('میانگین سود', wins.length ? fmt(avgWin) : '—', 'pos')}
      ${tile('میانگین ضرر', losses.length ? fmt(avgLoss) : '—', 'neg')}
      ${tile('ریوارد به ریسک واقعی', avgLoss > 0 ? '۱ : ' + (avgWin / avgLoss).toLocaleString('fa-IR', { maximumFractionDigits: 2 }) : '—')}
      ${tile('سود خالص', signed(net), net >= 0 ? 'pos' : 'neg')}
      ${tile('بهترین روز', signed(best[1]) + ' (' + faDate(best[0]) + ')', 'pos')}
      ${tile('بدترین روز', signed(worst[1]) + ' (' + faDate(worst[0]) + ')', 'neg')}
    </div>`;
  }
  return `<h2 class="stats-title">📊 آمار عملکرد</h2><div class="chips">${chips}</div>${body}`;
}
function chartHtml(acc) {
  const list = state.entries.filter(e => e.accountId === acc.id)
    .slice().sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));
  if (list.length < 2)
    return '<div class="chart-box"><div class="chart-title">📈 نمودار رشد بالانس</div><div class="hist-empty">داده کافی نیست</div></div>';
  let run = acc.start;
  const pts = [run];
  list.forEach(e => { run += entryDelta(e); pts.push(run); });
  const min = Math.min(...pts), max = Math.max(...pts);
  const range = (max - min) || 1;
  const W = 300, H = 80, pad = 6;
  const xy = pts.map((v, i) => [pad + i * (W - 2 * pad) / (pts.length - 1), H - pad - (v - min) / range * (H - 2 * pad)]);
  const line = xy.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const area = `M${xy[0][0].toFixed(1)},${H} ` + xy.map(p => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ` L${xy[xy.length - 1][0].toFixed(1)},${H} Z`;
  const cls = pts[pts.length - 1] >= pts[0] ? 'up' : 'down';
  return `<div class="chart-box">
    <div class="chart-title">📈 نمودار رشد بالانس</div>
    <svg class="chart ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <path class="area" d="${area}"></path>
      <polyline class="line" points="${line}"></polyline>
    </svg>
    <div class="chart-labels"><span>کمینه ${fmt(min)}</span><span>بیشینه ${fmt(max)}</span><span>الان ${fmt(pts[pts.length - 1])}</span></div>
  </div>`;
}
function renderCoin() {
  const el = $('#coinBody');
  if (!el) return;
  if (!rates) { el.innerHTML = '<div class="hist-empty">نرخ سکه در دسترس نیست</div>'; return; }
  const exchanges = state.accounts.filter(a => a.type === 'صرافی');
  const bitpin = exchanges.find(a => a.name === 'بیت‌پین') || exchanges[0];
  const tether = bitpin ? balance(bitpin) : 0;
  const coin = rates.coinToman, dollar = rates.dollarToman;
  const mine = tether * dollar;
  const remainT = Math.max(0, coin - mine);
  const remainU = dollar > 0 ? remainT / dollar : 0;
  const pct = coin > 0 ? Math.max(0, Math.min(100, mine / coin * 100)) : 0;
  const tom = n => Math.round(n).toLocaleString('fa-IR') + ' تومان';
  const usdt = n => n.toLocaleString('fa-IR', { maximumFractionDigits: 2 }) + ' تتر';
  el.innerHTML = `
    <div class="gp-row"><span>سکه یک گرمی (تقریبی)</span><b>${tom(coin)}</b></div>
    <div class="gp-row"><span>موجودی ${bitpin ? esc(bitpin.name) : 'بیت‌پین'}</span><b>${tom(mine)} (${usdt(tether)})</b></div>
    <div class="progress"><div style="width:${pct}%"></div></div>
    ${remainT <= 0
      ? '<div class="remaining">به سکه رسیدی 🎯</div>'
      : `<div class="remaining">مانده تا سکه: <b>${tom(remainT)}</b> ≈ <b>${usdt(remainU)}</b></div>`}`;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}
function buzz() { if (navigator.vibrate) navigator.vibrate(12); }

/* ---------- render ---------- */
function render() {
  const total = state.accounts.reduce((s, a) => s + balance(a), 0);
  $('#totalBalance').textContent = fmt(total);
  $('#emptyMsg').hidden = state.accounts.length > 0;

  $('#accounts').innerHTML = state.accounts.map((acc, i) => {
    const bal = balance(acc);
    const pct = acc.goal > 0 ? Math.max(0, Math.min(100, bal / acc.goal * 100)) : 0;
    const reached = acc.goal > 0 && bal >= acc.goal;
    const remain = Math.max(0, acc.goal - bal);
    const withdrawable = Math.max(0, bal - acc.keep);
    const goalHtml = acc.goal > 0 ? `
      <div class="acc-goal-line"><span>هدف: ${fmt(acc.goal)}</span><span>${fmtPct(pct)}</span></div>
      <div class="progress"><div style="width:${pct}%"></div></div>
      ${reached
        ? `<div class="goal-plan">
             <div class="gp-title">هدف رسید 🎯</div>
             <div class="gp-row"><span>🪙 مبلغ برداشت و تبدیل به طلا</span><b>${fmt(withdrawable)}</b></div>
             <div class="gp-row"><span>میمونه تو حساب</span><b>${fmt(acc.keep)}</b></div>
             <button class="btn primary wide" data-act="goalWithdraw" data-id="${acc.id}">ثبت برداشت و هدف جدید</button>
           </div>`
        : `<div class="remaining">مانده تا هدف: <b>${fmt(remain)}</b></div>`}`
      : '<div class="remaining">حساب واقعی — بدون هدف سود</div>';
    return `<article class="account ${reached ? 'reached' : ''}" style="animation-delay:${i * 60}ms">
      <div class="acc-head"><span class="acc-name">${esc(acc.name)}</span><span class="acc-type">${esc(acc.type)}${acc.type === 'پراپ' ? ' • ' + (PHASES[acc.phase ?? 'p1'] || PHASES.p1) : ''}</span></div>
      <div class="acc-balance">${fmt(bal)}</div>
      ${goalHtml}
      ${acc.type === 'پراپ' ? propDdHtml(acc, bal) : ''}
      ${dayLineHtml(acc)}
      ${chartHtml(acc)}
      <div class="acc-btns">
        <button class="btn small" data-act="trade" data-id="${acc.id}">📈 معامله</button>
        <button class="btn small" data-act="move" data-id="${acc.id}">⇅ واریز/برداشت</button>
        <button class="btn small" data-act="history" data-id="${acc.id}">🕘 تاریخچه</button>
        <button class="btn small" data-act="editAcc" data-id="${acc.id}">✏️ ویرایش</button>
      </div>
      ${openHistory.has(acc.id) ? historyHtml(acc) : ''}
    </article>`;
  }).join('');
  $('#stats').innerHTML = statsHtml();
  renderCoin();
}

function historyHtml(acc) {
  const list = state.entries.filter(e => e.accountId === acc.id)
    .slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  if (!list.length) return '<div class="history"><div class="hist-empty">هنوز چیزی ثبت نشده</div></div>';
  return '<div class="history">' + list.map((e, i) => {
    const d = entryDelta(e);
    let icon, title, sub;
    if (e.kind === 'trade') {
      icon = e.dir === 'buy' ? '🟢' : '🔴';
      title = `${e.dir === 'buy' ? 'بای' : 'سل'} ${Number(e.lot || 0).toLocaleString('fa-IR')} لات`;
      sub = [faDate(e.date),
        (e.entry != null && e.exit != null) ? `${Number(e.entry).toLocaleString('fa-IR')} ← ${Number(e.exit).toLocaleString('fa-IR')}` : '',
        e.reason || ''].filter(Boolean).join(' • ');
    } else if (e.kind === 'deposit') {
      icon = '⬇️'; title = 'واریز'; sub = [faDate(e.date), e.note || ''].filter(Boolean).join(' • ');
    } else {
      icon = '⬆️'; title = 'برداشت'; sub = [faDate(e.date), e.note || ''].filter(Boolean).join(' • ');
    }
    return `<div class="entry" data-act="editEntry" data-id="${e.id}" style="animation-delay:${i * 35}ms">
      <span class="e-icon">${icon}</span>
      <span class="e-main"><span class="e-title">${esc(title)}</span><br><span class="e-sub">${esc(sub)}</span></span>
      <span class="e-amt ${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '+' : '−'}${fmt(Math.abs(d)).slice(1)}$</span>
      <button class="e-del" data-act="delEntry" data-id="${e.id}" aria-label="حذف">🗑</button>
    </div>`;
  }).join('') + '</div>';
}

/* ---------- sheet ---------- */
function openSheet(title, html, onSubmit) {
  $('#sheetTitle').textContent = title;
  const form = $('#sheetForm');
  form.innerHTML = html;
  $('#backdrop').hidden = false;
  $('#sheet').hidden = false;
  document.body.style.overflow = 'hidden';
  form.onsubmit = ev => { ev.preventDefault(); onSubmit(new FormData(form), form); };
  const first = form.querySelector('input:not([type=hidden])');
  if (first && matchMedia('(pointer:fine)').matches) setTimeout(() => first.focus(), 350);
}
function closeSheet() {
  $('#backdrop').hidden = true;
  $('#sheet').hidden = true;
  document.body.style.overflow = '';
}
$('#backdrop').addEventListener('click', closeSheet);

const field = (label, inner, hint = '') =>
  `<div class="field"><label>${label}</label>${inner}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
const numInput = (name, ph, val = '') =>
  `<input class="num" name="${name}" type="text" inputmode="decimal" placeholder="${ph}" value="${val}" autocomplete="off">`;

/* ---------- account form ---------- */
function accountForm(acc) {
  const isNew = !acc;
  acc = acc || { name: '', type: 'پراپ', start: '', goal: '', keep: '', ddDaily: 5, ddTotal: 12, phase: 'p1', maxTrades: 2, lossCap: 20 };
  openSheet(isNew ? 'حساب جدید' : 'ویرایش حساب', `
    ${field('اسم حساب', `<input name="name" type="text" placeholder="مثلاً پراپ فنفیکس" value="${esc(acc.name)}" autocomplete="off">`)}
    ${field('نوع حساب', `<select name="type">${TYPES.map(t => `<option ${t === acc.type ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}
    <div id="phaseField">${field('مرحله پراپ', `<select name="phase">${Object.entries(PHASES).map(([v, l]) => `<option value="${v}" ${v === (acc.phase ?? 'p1') ? 'selected' : ''}>${l}</option>`).join('')}</select>`, 'مرحله اول هدف +۱۰٪، مرحله دوم +۵٪ خودکار میشه')}</div>
    <div class="field-row">
      ${field('موجودی شروع ($)', numInput('start', '1000', acc.start))}
      ${field('هدف ($)', numInput('goal', '1100', acc.goal))}
    </div>
    ${field('بعد هدف تو حساب بمونه ($)', numInput('keep', 'مثل موجودی شروع', acc.keep), 'خالی بذاری = موجودی شروع')}
    <div class="field-row" id="ddFields">
      ${field('دراداون روزانه ٪', numInput('ddDaily', '5', acc.ddDaily ?? 5))}
      ${field('دراداون کل ٪', numInput('ddTotal', '12', acc.ddTotal ?? 12))}
    </div>
    <div class="field-row" id="limitFields">
      ${field('حداکثر ترید روزانه', numInput('maxTrades', '2', acc.maxTrades ?? 2))}
      ${field('سقف ضرر روزانه خودم $', numInput('lossCap', '20', acc.lossCap ?? 20))}
    </div>
    <button class="btn primary" type="submit">${isNew ? 'ساختن حساب' : 'ذخیره'}</button>
    ${isNew ? '' : '<button class="btn danger-wide" type="button" id="delAcc">حذف حساب</button>'}
  `, fd => {
    const name = String(fd.get('name') || '').trim();
    const start = num(fd.get('start')), goal = num(fd.get('goal'));
    const type = fd.get('type');
    const phase = fd.get('phase') || 'p1';
    if (!name) return toast('اسم حساب رو بنویس');
    if (start === null) return toast('موجودی شروع رو بنویس');
    if ((goal === null || goal <= 0) && !(type === 'پراپ' && phase === 'funded'))
      return toast('هدف رو بنویس');
    const keep = num(fd.get('keep'));
    const ddDaily = num(fd.get('ddDaily'));
    const ddTotal = num(fd.get('ddTotal'));
    const maxTrades = num(fd.get('maxTrades'));
    const lossCap = num(fd.get('lossCap'));
    const data = {
      name, type, start, goal: goal === null ? 0 : goal, phase,
      keep: keep === null ? start : keep,
      ddDaily: ddDaily === null ? 5 : Math.max(0, Math.min(100, ddDaily)),
      ddTotal: ddTotal === null ? 12 : Math.max(0, Math.min(100, ddTotal)),
      maxTrades: maxTrades === null ? 2 : Math.max(1, Math.round(maxTrades)),
      lossCap: lossCap === null ? 20 : Math.max(0, lossCap)
    };
    if (isNew) { state.accounts.push({ id: uid(), ...data }); toast('حساب ساخته شد ✅'); }
    else { Object.assign(acc, data); toast('ذخیره شد ✅'); }
    save(); closeSheet(); render(); buzz();
  });
  const form = $('#sheetForm');
  const typeSel = form.querySelector('select[name=type]');
  const phaseSel = form.querySelector('select[name=phase]');
  const ddFields = form.querySelector('#ddFields');
  const phaseField = form.querySelector('#phaseField');
  const limitFields = form.querySelector('#limitFields');
  const paintDd = () => {
    const isProp = typeSel.value === 'پراپ';
    ddFields.style.display = isProp ? '' : 'none';
    phaseField.style.display = isProp ? '' : 'none';
    limitFields.style.display = (isProp || typeSel.value === 'ولت واقعی') ? '' : 'none';
  };
  typeSel.addEventListener('change', paintDd);
  phaseSel.addEventListener('change', () => {
    const start = num(form.start.value);
    if (start !== null && (phaseSel.value === 'p1' || phaseSel.value === 'p2'))
      form.goal.value = String(Math.round(start * (phaseSel.value === 'p1' ? 1.10 : 1.05) * 100) / 100);
  });
  paintDd();
  const del = $('#delAcc');
  if (del) del.onclick = () => {
    if (!confirm(`حساب «${acc.name}» و همه تاریخچه‌ش حذف بشه؟`)) return;
    state.accounts = state.accounts.filter(a => a.id !== acc.id);
    state.entries = state.entries.filter(e => e.accountId !== acc.id);
    save(); closeSheet(); render(); toast('حساب حذف شد'); buzz();
  };
}

/* ---------- trade form ---------- */
function tradeForm(acc, entry) {
  const isNew = !entry;
  entry = entry || { date: today(), dir: 'buy', lot: '', entry: '', exit: '', result: '', reason: '' };
  let dir = entry.dir;
  let resultTouched = !isNew;
  openSheet((isNew ? 'ثبت معامله — ' : 'ویرایش معامله — ') + acc.name, `
    ${field('جهت', `<div class="seg" id="dirSeg">
      <button type="button" data-dir="buy">🟢 بای</button>
      <button type="button" data-dir="sell">🔴 سل</button></div>`)}
    <div class="field-row">
      ${field('لات', numInput('lot', '0.01', entry.lot))}
      ${field('تاریخ', `<input name="date" type="date" value="${entry.date || today()}">`)}
    </div>
    <div class="field-row">
      ${field('قیمت ورود', numInput('entry', '3713', entry.entry ?? ''))}
      ${field('قیمت خروج', numInput('exit', '3728', entry.exit ?? ''))}
    </div>
    ${field('نتیجه ($)', numInput('result', 'خودکار حساب میشه', entry.result), 'از ورود و خروج خودکار حساب میشه؛ دستی هم میتونی عوضش کنی')}
    ${field('دلیل ورود', `<input name="reason" type="text" placeholder="چرا وارد شدی؟" value="${esc(entry.reason || '')}" autocomplete="off">`)}
    <button class="btn primary" type="submit">${isNew ? 'ثبت معامله' : 'ذخیره'}</button>
  `, (fd, form) => {
    const lot = num(fd.get('lot'));
    const en = num(fd.get('entry')), ex = num(fd.get('exit'));
    let result = num(fd.get('result'));
    if (result === null && lot !== null && en !== null && ex !== null)
      result = (dir === 'buy' ? ex - en : en - ex) * lot * 100;
    if (result === null) return toast('نتیجه معامله رو بنویس یا ورود و خروج رو کامل کن');
    const data = {
      accountId: acc.id, kind: 'trade', date: fd.get('date') || today(), dir,
      lot: lot ?? 0, entry: en, exit: ex, result: Math.round(result * 100) / 100,
      reason: String(fd.get('reason') || '').trim()
    };
    if (isNew) { state.entries.push({ id: uid(), ...data }); toast(result >= 0 ? 'معامله ثبت شد 🎉' : 'معامله ثبت شد'); }
    else { Object.assign(entry, data); toast('ذخیره شد ✅'); }
    save(); openHistory.add(acc.id); closeSheet(); render(); buzz();
  });

  const form = $('#sheetForm');
  const seg = form.querySelector('#dirSeg');
  const paint = () => seg.querySelectorAll('button').forEach(b =>
    b.className = b.dataset.dir === dir ? (dir === 'buy' ? 'on-buy' : 'on-sell') : '');
  const recalc = () => {
    if (resultTouched) return;
    const lot = num(form.lot.value), en = num(form.entry.value), ex = num(form.exit.value);
    if (lot !== null && en !== null && ex !== null)
      form.result.value = String(Math.round((dir === 'buy' ? ex - en : en - ex) * lot * 100 * 100) / 100);
  };
  seg.querySelectorAll('button').forEach(b => b.onclick = () => { dir = b.dataset.dir; paint(); recalc(); buzz(); });
  ['lot', 'entry', 'exit'].forEach(n => form[n].addEventListener('input', recalc));
  form.result.addEventListener('input', () => { resultTouched = form.result.value.trim() !== ''; });
  paint();
}

/* ---------- deposit / withdraw form ---------- */
function moveForm(acc, entry) {
  const isNew = !entry;
  entry = entry || { kind: 'deposit', date: today(), amount: '', note: '' };
  let kind = entry.kind === 'withdraw' ? 'withdraw' : 'deposit';
  openSheet((isNew ? 'واریز / برداشت — ' : 'ویرایش — ') + acc.name, `
    ${field('نوع', `<div class="seg" id="kindSeg">
      <button type="button" data-kind="deposit">⬇️ واریز</button>
      <button type="button" data-kind="withdraw">⬆️ برداشت</button></div>`)}
    <div class="field-row">
      ${field('مبلغ ($)', numInput('amount', '50', entry.amount))}
      ${field('تاریخ', `<input name="date" type="date" value="${entry.date || today()}">`)}
    </div>
    ${field('توضیح', `<input name="note" type="text" placeholder="مثلاً برداشت سود" value="${esc(entry.note || '')}" autocomplete="off">`)}
    <button class="btn primary" type="submit">${isNew ? 'ثبت' : 'ذخیره'}</button>
  `, fd => {
    const amount = num(fd.get('amount'));
    if (amount === null || amount <= 0) return toast('مبلغ رو بنویس');
    const data = { accountId: acc.id, kind, date: fd.get('date') || today(), amount, note: String(fd.get('note') || '').trim() };
    if (isNew) { state.entries.push({ id: uid(), ...data }); toast(kind === 'deposit' ? 'واریز ثبت شد ✅' : 'برداشت ثبت شد ✅'); }
    else { Object.assign(entry, data); toast('ذخیره شد ✅'); }
    save(); openHistory.add(acc.id); closeSheet(); render(); buzz();
  });
  const seg = $('#sheetForm').querySelector('#kindSeg');
  const paint = () => seg.querySelectorAll('button').forEach(b => b.className = b.dataset.kind === kind ? 'on' : '');
  seg.querySelectorAll('button').forEach(b => b.onclick = () => { kind = b.dataset.kind; paint(); buzz(); });
  paint();
}

/* ---------- actions ---------- */
document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const { act, id } = btn.dataset;
  if (act === 'statsFilter') { statsFilter = id; render(); buzz(); return; }
  if (act === 'delEntry') {
    ev.stopPropagation();
    if (!confirm('این مورد حذف بشه؟')) return;
    state.entries = state.entries.filter(e => e.id !== id);
    save(); render(); toast('حذف شد'); buzz();
    return;
  }
  if (act === 'editEntry') {
    const e = state.entries.find(x => x.id === id);
    if (!e) return;
    const acc = account(e.accountId);
    if (e.kind === 'trade') tradeForm(acc, e); else moveForm(acc, e);
    return;
  }
  const acc = account(id);
  if (!acc) return;
  if (act === 'trade') tradeForm(acc);
  else if (act === 'move') moveForm(acc);
  else if (act === 'editAcc') accountForm(acc);
  else if (act === 'history') {
    openHistory.has(id) ? openHistory.delete(id) : openHistory.add(id);
    render(); buzz();
  } else if (act === 'goalWithdraw') {
    const bal = balance(acc);
    const withdrawable = Math.round(Math.max(0, bal - acc.keep) * 100) / 100;
    if (withdrawable <= 0) return toast('مبلغی برای برداشت نیست');
    if (!confirm(`${fmt(withdrawable)} برداشت ثبت بشه؟`)) return;
    state.entries.push({ id: uid(), accountId: acc.id, kind: 'withdraw', date: today(), amount: withdrawable, note: 'برداشت سود هدف 🎯' });
    save(); render(); toast('برداشت ثبت شد 🎯'); buzz();
    setTimeout(() => accountForm(acc), 350);
  }
});

$('#addAccountBtn').onclick = () => accountForm(null);

/* ---------- backup ---------- */
$('#exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'hadaf-tala-backup-' + today() + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('پشتیبان دانلود شد ✅'); buzz();
};
$('#importBtn').onclick = () => $('#importFile').click();
$('#importFile').addEventListener('change', ev => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  file.text().then(txt => {
    const data = JSON.parse(txt);
    if (!Array.isArray(data.accounts) || !Array.isArray(data.entries)) throw 0;
    if (!confirm('داده‌های فعلی با این پشتیبان جایگزین بشه؟')) return;
    state = data; save(); render(); toast('بازیابی شد ✅'); buzz();
  }).catch(() => toast('فایل پشتیبان معتبر نیست'));
});

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- live prices ---------- */
function fetchPrices() {
  const load = (sym, el) => {
    fetch('https://api.gold-api.com/price/' + sym)
      .then(r => r.json())
      .then(d => { if (d && d.price) el.textContent = fmt(d.price); })
      .catch(() => {});
  };
  load('XAU', $('#goldPrice'));
  load('BTC', $('#btcPrice'));
}
fetchPrices();
setInterval(fetchPrices, 60000);

/* ---------- coin goal rates (his hesabdari-rates repo) ---------- */
function fetchRates() {
  fetch('https://raw.githubusercontent.com/mmdgk123/hesabdari-rates/main/rates.json')
    .then(r => r.json())
    .then(d => {
      const g = d && d.items && d.items.geram18 && d.items.geram18.p;
      const dl = d && d.items && d.items.price_dollar_rl && d.items.price_dollar_rl.p;
      if (g && dl) { rates = { coinToman: g / 10, dollarToman: dl / 10 }; renderCoin(); }
      const tomFmt = n => Math.round(n).toLocaleString('fa-IR') + ' تومان';
      if (dl) $('#dollarPrice').textContent = tomFmt(dl / 10);
      const th = d && d.items && ((d.items['crypto-tether-irr'] && d.items['crypto-tether-irr'].p)
        || (d.items.tether && d.items.tether.p) || (d.items.price_tether && d.items.price_tether.p));
      if (th) { $('#tetherPrice').textContent = tomFmt(th / 10); }
      else if (dl) {
        $('#tetherPrice').textContent = tomFmt(dl / 10);
        $('#tetherLabel').textContent = '💵 تتر (تقریبی)';
      }
    })
    .catch(() => {});
}
fetchRates();
setInterval(fetchRates, 300000);
