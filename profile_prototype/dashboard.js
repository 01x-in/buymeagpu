// The owner's dashboard prototype: overview, payments, payouts. Demo data: Dr Stephan Strange's goal
// (data/strange.json) and 39 chip-ins made up to match it (37 paid summing to its $1,016, one refunded, one disputed).
import { CATALOG, withPickedCard } from './catalog.js';

const NOW = Date.UTC(2026, 11, 11, 18, 0);
const DAY = 86400000;
const PAGE = 12;

const MORE = [
  ['Imani Okeke', 'Your bedcast notebook saved my week', 2500], ['Lars Nyberg', '', 5000], ['Rhea Kapoor', 'For the full TFT', 2500],
  ['Tomasz Wrona', 'Great talk at PyData', 1000], ['Anonymous', '', 500], ['Mei Lin', 'Forecasts for our ward, thank you', 5000],
  ['Diego Alvarez', '', 2500], ['Grace Mwangi', 'Keep the dashboard free', 5000], ['Hiro Tanaka', 'From one Kaggler to another', 2500],
  ['Anonymous', 'Thanks', 500], ['Fatima Zahra', 'Used time-split at work', 2500], ['Ben Carter', '', 1000],
  ['Olu Adeyemi', 'Train the big one', 5000], ['Sara Lindqvist', 'For the hospital data work', 2500], ['Anonymous', '', 500],
  ['Kenji Mori', '', 2500], ['Priyanka Das', 'Brilliant leaderboard finish', 5000], ['Mateo Rossi', 'Small but sincere', 1600],
  ['Hannah Weiss', 'Love the Space', 2500], ['Anonymous', '', 500], ['Yusuf Demir', 'For the ICU paper', 5000],
  ['Chloé Martin', '', 2500], ['Arjun Mehta', 'Your cross validation post', 1000], ['Lucia Gómez', 'From a nurse who uses it', 5000],
  ['Anonymous', '', 500], ['Noah Becker', '', 2500], ['Amara Nwosu', 'Go get that 4090', 5000],
  ['Elif Kaya', 'Thanks for the dataset', 2500], ['Anonymous', 'Good luck', 500], ['Jonas Berg', '', 1000],
  ['Sven Olsen', 'Forecasts helped our planning', 2500],
];

let profile, rows, hidden;
let statusFilter = 'all', q = '', page = 0, lastFocus = null;
const $ = (s) => document.querySelector(s);
const usd = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const when = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const whenFull = (t) => new Date(t).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const initials = (n) => (n === 'Anonymous' ? 'A' : n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase());
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};
const STATUS = { succeeded: ['Paid', 'st--ok'], refunded: ['Refunded', 'st--refunded'], disputed: ['Disputed', 'st--disputed'] };

function makeRows(p) {
  const base = [...p.supporters.map((s) => [s.name, s.note || '', s.amountCents]), ...MORE];
  // newest first; gaps of a few hours to two days, so the 30-day chart has quiet days too
  let t = NOW - 3 * 3600000;
  const out = base.map(([name, note, amount], i) => {
    const r = { id: `ch_${(9871 - i * 37).toString(36)}${i}`, pi: `pi_3Q${(482193 + i * 7919).toString(36).toUpperCase()}`, name, note, amount, status: 'succeeded', at: t };
    t -= (i % 5 === 0 ? 2.1 : i % 3 === 0 ? 0.6 : 1.3) * DAY;
    return r;
  });
  out.splice(9, 0, { id: 'ch_rf1', pi: 'pi_3QREFUND1', name: 'Viktor Hale', note: 'Paid twice by mistake', amount: 2500, status: 'refunded', at: out[8].at - 0.4 * DAY });
  out.splice(3, 0, { id: 'ch_dp1', pi: 'pi_3QDISPUTE', name: 'M. Kent', note: '', amount: 5000, status: 'disputed', at: out[2].at - 0.3 * DAY });
  return out;
}

// ---- overview
function overview() {
  const g = profile.goal;
  const paid = rows.filter((r) => r.status === 'succeeded');
  const raised = paid.reduce((s, r) => s + r.amount, 0);
  const pct = Math.round((raised / g.priceCents) * 100);
  $('#ov-handle').textContent = profile.handle;
  $('#goal-name').textContent = g.gpuName;
  $('#goal-maker').src = `../prototype/assets/icons/${g.maker || 'nvidia'}.svg`;
  $('#goal-sub').textContent = `${g.vramGb} GB · price checked today · lowest in 30 days ${usd(g.priceCents)}`;
  $('#goal-raised').textContent = usd(raised);
  $('#goal-price').textContent = usd(g.priceCents);
  $('#goal-left').textContent = `${usd(g.priceCents - raised)} to go · ${pct}% funded`;
  $('#goal-bar').style.width = `${pct}%`;
  $('#goal-bar-label').setAttribute('aria-label', `${pct}% funded`);
  $('#side-goal').replaceChildren(el('b', {}, `${pct}% funded`), el('span', {}, `${usd(raised)} of ${usd(g.priceCents)}`), el('div', { class: 'bar-track' }, el('i', { style: `width:${pct}%` })));

  const month = paid.filter((r) => new Date(r.at).getUTCMonth() === new Date(NOW).getUTCMonth()).reduce((s, r) => s + r.amount, 0);
  const top = paid.reduce((m, r) => (r.amount > m.amount ? r : m), paid[0]);
  const figs = [
    ['Raised', usd(raised), `${paid.length} paid chip-ins`],
    ['Supporters', String(paid.length), `${paid.filter((r) => r.note).length} left a note`],
    ['This month', usd(month), new Date(NOW).toLocaleDateString('en-US', { month: 'long' })],
    ['Largest chip-in', usd(top.amount), top.name],
  ];
  $('#figs').replaceChildren(...figs.map(([k, v, s]) => el('dl', { class: 'fig' }, el('dt', {}, k), el('dd', {}, v, el('small', {}, s)))));

  // last 30 days, one bar a day
  const days = Array.from({ length: 30 }, (_, i) => { const start = NOW - (29 - i) * DAY; return paid.filter((r) => r.at <= start && r.at > start - DAY).reduce((s, r) => s + r.amount, 0); });
  const max = Math.max(...days, 1), W = 600, H = 150, bw = W / 30;
  const svg = $('#chart');
  svg.querySelectorAll('rect,text,line').forEach((n) => n.remove());
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, a) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
  svg.append(mk('line', { x1: 0, y1: H, x2: W, y2: H }));
  days.forEach((v, i) => { const h = v ? Math.max(4, (v / max) * (H - 16)) : 3; svg.append(mk('rect', { class: `b${v ? '' : ' is-zero'}`, x: i * bw + 3, y: H - h, width: bw - 6, height: h, rx: 3 })); });
  const lab = (i, a) => { const t = mk('text', { x: i * bw + bw / 2, y: H + 22, 'text-anchor': a }); t.textContent = new Date(NOW - (29 - i) * DAY).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); return t; };
  svg.append(lab(0, 'start'), lab(29, 'end'));
  const total = days.reduce((a, b) => a + b, 0);
  $('#chart-total').textContent = `${usd(total)} in 30 days`;
  $('#chart-desc').textContent = `Chip-ins per day over the last 30 days, ${usd(total)} in all, the most on one day ${usd(max)}.`;

  $('#latest').replaceChildren(...rows.slice(0, 5).map((r) => el('li', {}, el('span', { class: 'av', 'aria-hidden': 'true' }, initials(r.name)), el('div', {}, el('b', {}, r.name), el('small', {}, noteText(r))), el('span', { class: `amt${r.status === 'succeeded' ? '' : ' is-out'}` }, usd(r.amount)))));

  const dispute = rows.find((r) => r.status === 'disputed');
  const n = $('#notice');
  if (dispute) {
    n.hidden = false;
    n.replaceChildren(el('span', {}, el('b', {}, `A chip-in from ${dispute.name} is disputed.`), ' Answer it in Stripe. Until then its ', usd(dispute.amount), ' is not counted.'),
      el('button', { type: 'button', class: 'btn btn--quiet btn--sm', onclick: () => go('payouts') }, 'Go to payouts'));
  }
  $('#side-count').textContent = String(rows.length);
}
const noteText = (r) => (hidden.has(r.id) ? 'Note hidden from your page' : r.note || 'No note');

// ---- payments
function filtered() {
  const needle = q.trim().toLowerCase();
  return rows.filter((r) => (statusFilter === 'all' || r.status === statusFilter) && (!needle || r.name.toLowerCase().includes(needle) || r.note.toLowerCase().includes(needle)));
}
function payments() {
  const list = filtered();
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  page = Math.min(page, pages - 1);
  const slice = list.slice(page * PAGE, page * PAGE + PAGE);
  $('#rows').replaceChildren(...slice.map((r) => {
    const [label, cls] = STATUS[r.status];
    const tr = el('tr', { onclick: (e) => { if (!e.target.closest('button')) open(r, tr.querySelector('.open')); } },
      el('td', {}, el('div', { class: 'who' }, el('span', { class: 'av', 'aria-hidden': 'true' }, initials(r.name)), el('div', {}, el('b', {}, r.name), el('small', { class: hidden.has(r.id) ? 'is-hidden' : null }, noteText(r))))),
      el('td', {}, el('span', { class: `amt${r.status === 'succeeded' ? '' : ' is-out'}` }, usd(r.amount))),
      el('td', {}, el('span', { class: `st ${cls}` }, label)),
      el('td', { class: 'date' }, when(r.at)),
      el('td', {}, el('button', { type: 'button', class: 'open', 'aria-label': `Open the chip-in from ${r.name}, ${usd(r.amount)}`, onclick: (e) => open(r, e.currentTarget) },
        Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'svg'), { innerHTML: '<path d="M6 4l4 4-4 4"/>' }))));
    tr.querySelector('svg').setAttribute('viewBox', '0 0 16 16');
    return tr;
  }));
  $('#empty').hidden = list.length > 0;
  $('#page-info').textContent = list.length ? `${page * PAGE + 1} to ${Math.min(list.length, (page + 1) * PAGE)} of ${list.length}` : '';
  $('#prev').disabled = page === 0;
  $('#next').disabled = page >= pages - 1;
  // counts on the filters
  document.querySelectorAll('#filters .chip-btn').forEach((b) => {
    const s = b.dataset.status, n = s === 'all' ? rows.length : rows.filter((r) => r.status === s).length;
    b.replaceChildren(b.dataset.label || (b.dataset.label = b.textContent), el('span', {}, n));
  });
}
$('#filters').addEventListener('click', (e) => {
  const b = e.target.closest('.chip-btn'); if (!b) return;
  statusFilter = b.dataset.status; page = 0;
  document.querySelectorAll('#filters .chip-btn').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  payments();
});
$('#q').addEventListener('input', (e) => { q = e.target.value; page = 0; payments(); });
$('#prev').addEventListener('click', () => { page--; payments(); });
$('#next').addEventListener('click', () => { page++; payments(); });

// CSV: the rows the filters show; a cell starting with = + - @ is prefixed with ' so a spreadsheet never runs it
$('#csv').addEventListener('click', () => {
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [['Date', 'Supporter', 'Note', 'Amount (USD)', 'Status', 'Stripe payment'], ...filtered().map((r) => [new Date(r.at).toISOString(), r.name, hidden.has(r.id) ? '' : r.note, (r.amount / 100).toFixed(2), STATUS[r.status][0], r.pi])];
  const a = el('a', { href: URL.createObjectURL(new Blob([lines.map((l) => l.map(cell).join(',')).join('\n')], { type: 'text/csv' })), download: `buymeagpu-${profile.handle}-payments.csv` });
  a.click(); URL.revokeObjectURL(a.href);
});

// ---- one payment
function open(r, from) {
  lastFocus = from || document.activeElement;
  const [label, cls] = STATUS[r.status];
  const price = profile.goal.priceCents;
  const pct = Math.round((r.amount / price) * 1000) / 10;
  const sw = el('input', { type: 'checkbox', checked: hidden.has(r.id), disabled: !r.note, onchange: (e) => { e.target.checked ? hidden.add(r.id) : hidden.delete(r.id); localStorage.setItem(`bmag-hidden-${profile.handle}`, JSON.stringify([...hidden])); note.className = `dr-note${e.target.checked ? ' is-hidden' : ''}`; payments(); overview(); } });
  const note = el('p', { class: `dr-note${hidden.has(r.id) ? ' is-hidden' : ''}` }, r.note ? `“${r.note}”` : 'No note');
  $('#dr-h').textContent = `Chip-in from ${r.name}`;
  $('#dr-body').replaceChildren(...[
    el('div', {}, el('div', { class: 'dr-amt' }, usd(r.amount)), el('p', { class: 'muted' }, r.status === 'succeeded' ? `Covers ${pct}% of the ${profile.goal.shortName}` : 'Not counted in your total')),
    el('dl', { class: 'kv' },
      el('div', {}, el('dt', {}, 'Status'), el('dd', {}, el('span', { class: `st ${cls}` }, label))),
      el('div', {}, el('dt', {}, 'Date'), el('dd', {}, whenFull(r.at))),
      el('div', {}, el('dt', {}, 'Goal'), el('dd', {}, profile.goal.gpuName)),
      el('div', {}, el('dt', {}, 'Stripe payment'), el('dd', { class: 'mono small' }, r.pi))),
    note,
    el('label', { class: 'switch' }, el('span', {}, 'Hide this note on your page', el('small', {}, r.note ? 'Only the note is hidden. The chip-in still counts.' : 'This chip-in has no note.')), sw, el('span', { class: 'switch__track', 'aria-hidden': 'true' })),
    r.status === 'disputed' ? el('p', { class: 'notice' }, 'Answer this dispute in your Stripe dashboard. Stripe decides it.') : null,
    el('button', { type: 'button', class: 'btn btn--quiet', onclick: stripeLogin }, 'Open in Stripe')].filter(Boolean));
  $('#scrim').hidden = false; $('#drawer').hidden = false;
  $('#dr-close').focus();
}
function close() { $('#scrim').hidden = true; $('#drawer').hidden = true; lastFocus?.focus(); }
$('#dr-close').addEventListener('click', close);
$('#scrim').addEventListener('click', close);
document.addEventListener('keydown', (e) => {
  if ($('#drawer').hidden) return;
  if (e.key === 'Escape') close();
  if (e.key === 'Tab') { // keep focus inside the open panel
    const f = [...$('#drawer').querySelectorAll('button, input:not([disabled]), a[href]')];
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
});

// ---- your card: the catalog, and a switch confirmed in place
const makerIcon = (m) => el('span', { class: 'tile' }, el('img', { src: `../prototype/assets/icons/${m}.svg`, alt: m === 'amd' ? 'AMD' : 'NVIDIA' }));
function cardPage() {
  const g = profile.goal;
  const raised = rows.filter((r) => r.status === 'succeeded').reduce((n, r) => n + r.amount, 0);
  const pct = Math.round((raised / g.priceCents) * 100);
  $('#current').replaceChildren(
    el('div', { class: 'current__top' }, el('div', { class: 'goal__card' }, makerIcon(g.maker || 'nvidia'), el('div', {}, el('b', {}, g.gpuName), el('small', {}, `${g.vramGb} GB · ${usd(g.priceCents)} today`))), el('span', { class: 'badge' }, 'Current card')),
    el('div', { class: 'goal__nums' }, el('span', {}, el('b', { class: 'mono' }, usd(raised)), ' raised of ', el('span', { class: 'mono' }, usd(g.priceCents))), el('span', {}, `${pct}% funded`)),
    el('div', { class: 'bar-track', role: 'img', 'aria-label': `${pct}% funded` }, el('i', { style: `width:${Math.min(100, pct)}%` })));
  $('#catalog-count').textContent = `${CATALOG.length} cards`;
  $('#catalog').replaceChildren(...CATALOG.map((c) => {
    const current = c.gpuName === g.gpuName;
    return el('li', { class: current ? 'is-current' : null }, makerIcon(c.maker),
      el('div', {}, el('b', {}, c.gpuName), el('small', {}, `${c.vramGb} GB · ${raised >= c.priceCents ? 'already covered by what you raised' : `${Math.round((raised / c.priceCents) * 100)}% funded at this price`}`)),
      el('div', { class: 'act' }, el('span', { class: 'price' }, usd(c.priceCents)),
        current ? el('span', { class: 'badge' }, 'Current') : el('button', { type: 'button', class: 'btn btn--quiet btn--sm', 'aria-label': `Set the ${c.gpuName} as my goal`, onclick: (e) => askSwitch(c, raised, e.currentTarget) }, 'Set as my goal')));
  }));
}
function askSwitch(c, raised, from) {
  const box = $('#confirm');
  const done = () => { box.hidden = true; from?.focus(); };
  box.replaceChildren(
    el('h2', { id: 'confirm-h' }, `Switch your goal to the ${c.gpuName}?`),
    el('p', {}, `Your goal becomes ${usd(c.priceCents)} (${c.vramGb} GB). The ${usd(raised)} already raised stays yours and counts toward it. Your page and badge change at once.`),
    el('div', { class: 'row' },
      el('button', { type: 'button', class: 'btn btn--primary', onclick: () => {
        localStorage.setItem(`bmag-card-${profile.handle}`, c.id);
        const { id: _id, ...rest } = c; profile.goal = { ...profile.goal, ...rest };
        box.hidden = true; overview(); cardPage(); $('#current').setAttribute('tabindex', '-1'); $('#current').focus();
      } }, `Switch to the ${c.shortName}`),
      el('button', { type: 'button', class: 'btn btn--quiet', onclick: done }, `Keep the ${profile.goal.shortName}`)));
  box.hidden = false;
  box.scrollIntoView({ block: 'nearest' });
  box.querySelector('.btn--primary').focus();
}

// ---- payouts
function stripeLogin() {
  $('#stripe-login-note').textContent = 'In the app, this asks Stripe for a one-time login link and opens your Stripe Express dashboard in a new tab.';
  if ($('#drawer').hidden) return;
  close(); go('payouts');
}
$('#stripe-login').addEventListener('click', stripeLogin);

// ---- tabs from the address
function go(tab) { if (location.hash !== `#${tab}`) location.hash = tab; else show(); }
function show() {
  const tab = ['overview', 'payments', 'card', 'payouts'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `view-${tab}`; });
  document.querySelectorAll('.side [data-tab]').forEach((a) => { const on = a.dataset.tab === tab; a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = `${{ overview: 'Overview', payments: 'Payments', card: 'Your card', payouts: 'Payouts' }[tab]} | Buy me a GPU`;
  $('#main').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', show);

profile = withPickedCard(await (await fetch('data/strange.json')).json());
hidden = new Set(JSON.parse(localStorage.getItem(`bmag-hidden-${profile.handle}`) || '[]'));
rows = makeRows(profile);
overview(); payments(); cardPage(); show();
