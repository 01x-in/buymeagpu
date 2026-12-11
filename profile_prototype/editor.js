// The profile editor prototype: one form per section of profile.schema.json, and a live preview
// rendered in the browser by the same template.mjs that builds the pages.
import { render } from './template.mjs';

const CATALOG = [
  { id: 'rtx-5090', maker: 'nvidia', gpuName: 'GeForce RTX 5090', shortName: 'RTX 5090', vramGb: 32, priceCents: 199900 },
  { id: 'rtx-4090', maker: 'nvidia', gpuName: 'GeForce RTX 4090', shortName: 'RTX 4090', vramGb: 24, priceCents: 159900 },
  { id: 'rtx-5080', maker: 'nvidia', gpuName: 'GeForce RTX 5080', shortName: 'RTX 5080', vramGb: 16, priceCents: 99900 },
  { id: 'rx-7900-xtx', maker: 'amd', gpuName: 'Radeon RX 7900 XTX', shortName: 'RX 7900 XTX', vramGb: 24, priceCents: 99900 },
  { id: 'rtx-5070-ti', maker: 'nvidia', gpuName: 'GeForce RTX 5070 Ti', shortName: 'RTX 5070 Ti', vramGb: 16, priceCents: 74900 },
  { id: 'rx-9070-xt', maker: 'amd', gpuName: 'Radeon RX 9070 XT', shortName: 'RX 9070 XT', vramGb: 16, priceCents: 59900 },
  { id: 'rtx-5070', maker: 'nvidia', gpuName: 'GeForce RTX 5070', shortName: 'RTX 5070', vramGb: 12, priceCents: 54900 },
  { id: 'rtx-5060-ti', maker: 'nvidia', gpuName: 'GeForce RTX 5060 Ti', shortName: 'RTX 5060 Ti', vramGb: 16, priceCents: 42900 },
];
const SOURCES = [['github', 'GitHub'], ['hugging-face', 'Hugging Face'], ['kaggle', 'Kaggle'], ['arxiv', 'arXiv'], ['googlescholar', 'Google Scholar'], ['orcid', 'ORCID'], ['linkedin', 'LinkedIn'], ['wandb', 'Weights & Biases'], ['googlecolab', 'Google Colab'], ['jupyter', 'Jupyter'], ['docker', 'Docker'], ['youtube', 'YouTube'], ['pytorch', 'PyTorch']];
const GLYPHS = [['ui:calendar', 'Calendar'], ['ui:gauge', 'Gauge'], ['ui:server', 'Server'], ['ui:tags', 'Tags'], ['ui:bot', 'Robot'], ['ui:zap', 'Energy'], ['ui:cpu', 'Chip']];
const ICON_FILE = { github: 'github', 'hugging-face': 'hugging-face', kaggle: 'kaggle', arxiv: 'arxiv', googlescholar: 'googlescholar', orcid: 'orcid', linkedin: 'linkedin', wandb: 'wandb', googlecolab: 'googlecolab', jupyter: 'jupyter', docker: 'docker', youtube: 'youtube', pytorch: 'pytorch' };
const iconSrc = (s) => (ICON_FILE[s] ? `../prototype/assets/icons/${ICON_FILE[s]}.svg` : s?.startsWith('ui:') ? `../prototype/assets/icons/ui-${s.slice(3)}.svg` : '');

const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'class') el.className = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
};
const ICON = {
  up: '<path d="M8 12V4M4 8l4-4 4 4"/>', down: '<path d="M8 4v8M4 8l4 4 4-4"/>', del: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M5 4.5l.5 8.5h5l.5-8.5"/>', chev: '<path d="M4 6l4 4 4-4"/>',
};
const svg = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICON[name]; return s; };

// ---- state: the profile being edited, and what an optional section held before it was switched off
let state = {};
const stash = {};
const get = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), state);
const set = (path, value) => {
  const keys = path.split('.'); let o = state;
  keys.slice(0, -1).forEach((k, i) => { if (o[k] == null) o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {}; o = o[k]; });
  const last = keys.at(-1);
  if (value === '' || value == null || (Array.isArray(value) && !value.length)) { if (Array.isArray(o)) o[last] = value; else delete o[last]; } else o[last] = value;
};

// ---- fields
let uid = 0;
/** a labelled input bound to a path; kind: text, area, num, csv (list of words), csvnum (list of numbers), select */
function field(path, label, opts = {}) {
  const id = `f${++uid}`;
  const raw = get(path);
  const shown = opts.kind === 'csv' || opts.kind === 'csvnum' ? (raw || []).join(', ') : raw ?? '';
  const count = opts.max ? h('span', { class: 'f__count', 'aria-hidden': 'true' }) : null;
  const common = { id, name: path, placeholder: opts.placeholder, readonly: opts.readonly, 'aria-describedby': opts.help ? `${id}-help` : null };
  let input;
  if (opts.kind === 'select') {
    input = h('select', common, ...(opts.options || []).map(([v, t]) => h('option', { value: v, selected: v === raw }, t)));
  } else if (opts.kind === 'area') {
    input = h('textarea', { ...common, rows: opts.rows || 3 }); input.value = shown;
  } else {
    input = h('input', { ...common, type: 'text', inputmode: opts.kind === 'num' || opts.kind === 'csvnum' ? 'decimal' : null, autocomplete: 'off' }); input.value = shown;
  }
  const sync = () => {
    if (count) { const n = input.value.length; count.textContent = `${n}/${opts.max}`; count.classList.toggle('is-over', n > opts.max); input.setAttribute('aria-invalid', n > opts.max ? 'true' : 'false'); }
  };
  input.addEventListener('input', () => {
    const v = input.value;
    const val = opts.kind === 'num' ? (v.trim() === '' ? '' : Number(v)) : opts.kind === 'csv' ? v.split(',').map((s) => s.trim()).filter(Boolean) : opts.kind === 'csvnum' ? v.split(',').map((s) => Number(s.trim())).filter((n) => !Number.isNaN(n)) : v;
    set(path, val); sync(); opts.onchange?.(val); changed();
  });
  sync();
  const box = opts.prefix ? h('div', { class: 'f__prefix' }, h('span', {}, opts.prefix), input) : input;
  return h('div', { class: 'f' }, h('div', { class: 'f__top' }, h('label', { for: id }, label), count), box, opts.help ? h('p', { class: 'f__help', id: `${id}-help` }, opts.help) : null);
}
const row = (cls, ...kids) => h('div', { class: cls }, ...kids);
const sourceSelect = (path, label = 'Where it lives') => field(path, label, { kind: 'select', options: SOURCES, onchange: rebuildSoon });

/** a list of items, each a small card that opens; add, move, remove; min and max from the schema */
function list(path, { min = 0, max = 9, title, fields, blank, addLabel }) {
  const items = get(path) || [];
  const wrap = h('div', { class: 'list' });
  items.forEach((it, i) => {
    const p = `${path}.${i}`;
    const ic = it.source || it.icon;
    const body = h('div', { class: 'item__body' }, fields(p, it));
    const card = h('div', { class: 'item' },
      h('div', { class: 'item__head' },
        h('span', { class: 'item__num' }, String(i + 1)),
        ic && iconSrc(ic) ? h('img', { src: iconSrc(ic), alt: '' }) : null,
        h('span', { class: 'item__name' }, title(it) || 'New item'),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move item ${i + 1} up`, disabled: i === 0, onclick: () => move(path, i, -1) }, svg('up')),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move item ${i + 1} down`, disabled: i === items.length - 1, onclick: () => move(path, i, 1) }, svg('down')),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove item ${i + 1}`, disabled: items.length <= min, onclick: () => { items.splice(i, 1); changed(); rebuild(); } }, svg('del')),
        h('button', { type: 'button', class: 'icon-btn item__toggle', 'aria-label': `Edit item ${i + 1}`, 'aria-expanded': 'false', onclick: (e) => { const open = card.classList.toggle('is-open'); e.currentTarget.setAttribute('aria-expanded', String(open)); openItems.add(p); if (!open) openItems.delete(p); } }, svg('chev'))),
      body);
    if (openItems.has(p)) { card.classList.add('is-open'); $('.item__toggle', card).setAttribute('aria-expanded', 'true'); }
    wrap.append(card);
  });
  wrap.append(h('button', { type: 'button', class: 'add', disabled: items.length >= max, onclick: () => { const arr = get(path) || []; arr.push(structuredClone(blank)); set(path, arr); openItems.add(`${path}.${arr.length - 1}`); changed(); rebuild(); } },
    items.length >= max ? `${max} at most` : `+ ${addLabel}`));
  return wrap;
}
const openItems = new Set();
function move(path, i, d) { const a = get(path); [a[i], a[i + d]] = [a[i + d], a[i]]; changed(); rebuild(); }

// ---- the sections, in the order the page shows them; target is the section id on the page
const SECTIONS = [
  { key: 'basics', name: 'About you', target: 'top', help: 'The top of your page.', build: () => [
    row('row2', field('name', 'Name', { max: 40 }), field('role', 'Role', { max: 40, placeholder: 'Data scientist' })),
    row('row2', field('handle', 'Page address', { prefix: 'buymeagpu.com/', help: 'Letters, numbers and dashes.' }), field('firstName', 'First name in headings', { max: 20, placeholder: 'From your name' })),
    field('lead', 'What you work on, and on what today', { kind: 'area', max: 200, help: 'One or two sentences. The page adds where the money goes.' }),
    field('pronoun', 'Pronoun in lines about you', { kind: 'select', options: [['their', 'their'], ['his', 'his'], ['her', 'her']] }),
  ] },
  { key: 'goal', name: 'Your card', target: 'chip-in', help: 'Pick from the catalog. Prices are checked daily.', build: () => {
    const cur = CATALOG.find((c) => c.gpuName === state.goal?.gpuName)?.id;
    return [
      h('div', { class: 'gpus', role: 'radiogroup', 'aria-label': 'Card' }, CATALOG.map((c) => h('label', { class: 'gpu' },
        h('input', { type: 'radio', name: 'gpu', value: c.id, checked: c.id === cur, onchange: () => { state.goal = { ...state.goal, ...c, id: undefined }; delete state.goal.id; changed(); } }),
        h('span', {}, h('b', {}, c.gpuName), h('small', {}, `${c.vramGb} GB`)), h('span', {}, `$${(c.priceCents / 100).toLocaleString('en-US')}`)))),
      h('div', { class: 'lockline' }, `Raised so far: $${((state.goal?.raisedCents || 0) / 100).toLocaleString('en-US')} from ${state.goal?.supporters || 0} supporters. This comes from Stripe and stays with the card you pick.`),
    ];
  } },
  { key: 'links', name: 'Linked accounts', target: 'papers', help: 'The first three show beside your goal.', build: () => [
    list('links', { max: 6, title: (l) => l.label, addLabel: 'Link an account', blank: { source: 'github', label: '' },
      fields: (p) => row('row2', sourceSelect(`${p}.source`, 'Service'), field(`${p}.label`, 'Shown as', { max: 24 })) }),
  ] },
  { key: 'projects', optional: true, name: 'Projects', target: 'work', help: 'Your work in one window. The first item opens beside the list.', build: () => [
    field('projects.title', 'Heading', { max: 52, placeholder: 'From your top two sources' }),
    field('projects.intro', 'Line under the heading', { kind: 'area', max: 170, rows: 2 }),
    h('p', { class: 'group-label' }, 'Items', h('small', {}, '6 to 9, pulled from your accounts')),
    list('projects.items', { min: 6, max: 9, title: (it) => it.title, addLabel: 'Add a project', blank: { source: 'github', title: '', detail: '', metric: '' },
      fields: (p) => [row('row2', sourceSelect(`${p}.source`), field(`${p}.metric`, 'Count', { max: 10, placeholder: '412 ★' })), field(`${p}.title`, 'Name', { max: 36, onchange: rebuildSoon }), field(`${p}.detail`, 'Detail', { max: 44 })] }),
    h('p', { class: 'group-label' }, 'The open item', h('small', {}, 'a model card, a repository, a competition')),
    row('row2', sourceSelect('projects.featured.source'), field('projects.featured.title', 'Name', { max: 40 })),
    field('projects.featured.path', 'Path before the name', { kind: 'csv', placeholder: 'your-username', help: 'Separate parts with commas.' }),
    field('projects.featured.tags', 'Tags', { kind: 'csv', help: 'Up to four, separated by commas.' }),
    field('projects.featured.text', 'One line about it', { kind: 'area', max: 160, rows: 2 }),
    h('p', { class: 'group-label' }, 'Figures', h('small', {}, 'up to three')),
    list('projects.featured.stats', { max: 3, title: (s) => `${s.value || ''} ${s.label || ''}`.trim(), addLabel: 'Add a figure', blank: { value: '', label: '' },
      fields: (p) => row('row2', field(`${p}.value`, 'Figure', { max: 10 }), field(`${p}.label`, 'Label', { max: 28 })) }),
    h('p', { class: 'group-label' }, 'Results table', h('small', {}, 'up to six rows')),
    row('row2', field('projects.featured.table.columns.0', 'First column'), field('projects.featured.table.columns.1', 'Value column')),
    list('projects.featured.table.rows', { max: 6, title: (r) => `${r.label || ''}  ${r.value || ''}`, addLabel: 'Add a row', blank: { label: '', value: '' },
      fields: (p) => row('row3', field(`${p}.label`, 'Row'), field(`${p}.value`, 'Value'), field(`${p}.bar`, 'Bar, 0 to 100', { kind: 'num' })) }),
  ] },
  { key: 'compare', optional: true, name: 'Today against the card', target: 'statement', help: 'Set very large on the page.', build: () => [
    row('row2', field('compare.heading', 'Heading', { max: 28, placeholder: `From ${state.compare?.todayGb || 8} GB to ${state.goal?.vramGb || 24} GB` }), field('compare.todayGb', 'Memory today, GB', { kind: 'num' })),
    row('row2', field('compare.today.label', 'What you use today', { max: 32 }), field('compare.today.value', 'What it can do', { max: 44 })),
    row('row2', field('compare.funded.label', 'With the card', { max: 32 }), field('compare.funded.value', 'What it can do', { max: 44 })),
  ] },
  { key: 'plan', optional: true, name: 'Plan for the card', target: 'plan', help: 'Three jobs. They become the diagram.', build: () => [
    field('plan.intro', 'Line under the heading', { kind: 'area', max: 110, rows: 2 }),
    list('plan.jobs', { min: 3, max: 3, title: (j) => j.title, addLabel: 'Add a job', blank: { title: '', detail: '', lane: '', meta: '', icon: 'pytorch' },
      fields: (p) => [field(`${p}.title`, 'Job', { max: 40, onchange: rebuildSoon }), field(`${p}.detail`, 'Detail', { max: 80 }),
        row('row3', field(`${p}.lane`, 'Diagram label', { max: 11 }), field(`${p}.meta`, 'Small text', { max: 12 }), field(`${p}.icon`, 'Icon', { kind: 'select', options: [...SOURCES, ...GLYPHS], onchange: rebuildSoon }))] }),
    row('row2', field('plan.output.label', 'Where results go', { max: 10, placeholder: 'Hub' }), field('plan.output.icon', 'Its icon', { kind: 'select', options: SOURCES })),
  ] },
  { key: 'writing', optional: true, name: 'Papers, notebooks, talks', target: 'papers', help: 'Up to three, with one chart from a tracker.', build: () => [
    field('writing.title', 'Heading', { max: 40, placeholder: 'Your papers and accounts' }),
    list('writing.items', { max: 3, title: (it) => it.title, addLabel: 'Add a paper or notebook', blank: { source: 'arxiv', title: '', kind: '', detail: '' },
      fields: (p) => [row('row2', sourceSelect(`${p}.source`), field(`${p}.kind`, 'Kind or year', { max: 12 })), field(`${p}.title`, 'Title', { max: 38, onchange: rebuildSoon }), field(`${p}.detail`, 'Detail', { max: 60 })] }),
    h('p', { class: 'group-label' }, 'Chart', h('small', {}, 'from a linked tracker')),
    row('row2', sourceSelect('writing.chart.source', 'Tracker'), field('writing.chart.repo', 'Project')),
    field('writing.chart.title', 'Chart title', { max: 44 }),
    row('row2', field('writing.chart.from', 'First point'), field('writing.chart.to', 'Last point')),
    row('row2', field('writing.chart.min', 'Lowest value', { kind: 'num' }), field('writing.chart.max', 'Highest value', { kind: 'num' })),
    list('writing.chart.series', { max: 6, title: (s) => s.label, addLabel: 'Add a line', blank: { label: '', values: [0, 1] },
      fields: (p) => [field(`${p}.label`, 'Line', { max: 22, onchange: rebuildSoon }), field(`${p}.values`, 'Values', { kind: 'csvnum', help: 'Numbers separated by commas, oldest first.' })] }),
  ] },
  { key: 'supporters', name: 'Supporters', target: 'top', help: 'From Stripe. Supporters write their own notes.', build: () => [
    h('table', { class: 'ro' }, h('tbody', {}, (state.supporters || []).map((s) => h('tr', {}, h('td', {}, s.name, h('small', {}, s.note || 'No note')), h('td', {}, `$${s.amountCents / 100}`))))),
    h('div', { class: 'lockline' }, 'You can hide a note from your dashboard. You cannot edit it.'),
  ] },
];

// ---- building the form
const form = $('#form'), steps = $('#steps');
function rebuild() {
  const y = $('.panel').scrollTop;
  form.replaceChildren(); steps.replaceChildren();
  for (const s of SECTIONS) {
    const on = !s.optional || state[s.key] != null;
    const sw = s.optional ? h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => toggle(s.key, e.target.checked) }), h('span', { class: 'switch__track', 'aria-hidden': 'true' }), 'On page') : h('span', { class: 'sec__badge' }, s.key === 'supporters' ? 'Read only' : 'Required');
    form.append(h('section', { class: `sec${on ? '' : ' is-off'}`, id: `sec-${s.key}`, 'data-target': s.target, 'aria-labelledby': `h-${s.key}` },
      h('div', { class: 'sec__head' }, h('div', {}, h('h2', { id: `h-${s.key}` }, s.name), h('p', {}, s.help)), sw),
      h('div', { class: 'sec__body' }, on ? s.build() : [])));
    steps.append(h('a', { href: `#sec-${s.key}`, class: on ? '' : 'is-off', 'data-key': s.key }, s.name));
  }
  $('.panel').scrollTop = y;
}
let rebuildTimer;
function rebuildSoon() { clearTimeout(rebuildTimer); rebuildTimer = setTimeout(() => { const f = document.activeElement?.name; rebuild(); if (f) form.querySelector(`[name="${CSS.escape(f)}"]`)?.focus(); }, 600); }
function toggle(key, on) {
  if (on) state[key] = stash[key] || structuredClone(BLANK[key]); else { stash[key] = state[key]; delete state[key]; }
  changed(); rebuild();
}
const BLANK = {
  projects: { intro: '', items: Array.from({ length: 6 }, () => ({ source: 'github', title: 'New project', detail: '', metric: '' })), featured: { source: 'github', path: [], title: 'New project', table: { columns: ['Item', 'Value'], rows: [] } } },
  compare: { todayGb: 8, today: { label: 'Today', value: '' }, funded: { label: 'With the card', value: '' } },
  plan: { intro: '', jobs: Array.from({ length: 3 }, (_, i) => ({ title: `Job ${i + 1}`, detail: '', lane: `Job ${i + 1}`, meta: '', icon: 'pytorch' })) },
  writing: { items: [] },
};

// ---- the preview: the real template, in an iframe scaled to the stage
const frame = $('#frame'), stage = $('#stage');
let width = 1440, timer, lastTarget = 'top';
function changed() {
  $('#status').textContent = 'Unsaved changes';
  $('#url-handle').textContent = state.handle || '';
  clearTimeout(timer); timer = setTimeout(paint, 350);
}
function paint() {
  const y = frame.contentWindow?.scrollY || 0;
  let html;
  try { html = render(state); } catch (err) { $('#status').textContent = `Preview paused: ${err.message}`; return; }
  const base = new URL('./', location.href).href;
  html = html.replace('<head>', `<head><base href="${base}">`).replace('</body>', '<style>html{scroll-behavior:auto}</style></body>');
  frame.onload = () => { frame.contentWindow.scrollTo(0, y); };
  frame.srcdoc = html;
}
function fit() {
  // the frame keeps a real screen's size (1440x900 or 390x844), so one-screen sections look as they will, and is scaled to the stage
  const vh = width === 390 ? 844 : 900;
  const scale = Math.min(1, (stage.clientWidth - 24) / width, (stage.clientHeight - 24) / vh);
  frame.style.width = `${width}px`;
  frame.style.height = `${vh}px`;
  frame.style.transform = `translate(-50%, 12px) scale(${scale})`;
}
new ResizeObserver(fit).observe(stage);
for (const b of document.querySelectorAll('.seg__btn')) b.addEventListener('click', () => {
  width = +b.dataset.width;
  document.querySelectorAll('.seg__btn').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  fit(); paint();
});

// editing a section scrolls the preview to it
form.addEventListener('focusin', (e) => {
  const sec = e.target.closest('.sec'); if (!sec) return;
  form.querySelectorAll('.sec.is-active').forEach((s) => s.classList.remove('is-active')); sec.classList.add('is-active');
  steps.querySelectorAll('a').forEach((a) => a.classList.toggle('is-on', a.dataset.key === sec.id.slice(4)));
  const t = sec.dataset.target;
  if (t === lastTarget) return; lastTarget = t;
  const doc = frame.contentDocument, el = t === 'top' ? null : doc?.getElementById(t);
  frame.contentWindow?.scrollTo({ top: el ? el.offsetTop : 0, behavior: 'smooth' });
});

// ---- load, save, download
async function load(handle) {
  const saved = localStorage.getItem(`bmag-draft-${handle}`);
  state = saved ? JSON.parse(saved) : await (await fetch(`data/${handle}.json`)).json();
  for (const k of Object.keys(stash)) delete stash[k];
  openItems.clear();
  rebuild(); changed();
  $('#status').textContent = saved ? 'Draft loaded from this browser' : 'Example loaded';
}
$('#example').addEventListener('change', (e) => load(e.target.value));
$('#save').addEventListener('click', () => {
  localStorage.setItem(`bmag-draft-${state.handle}`, JSON.stringify(state));
  $('#status').textContent = `Draft saved in this browser at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
});
$('#download').addEventListener('click', () => {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })), download: `${state.handle || 'profile'}.json` });
  a.click(); URL.revokeObjectURL(a.href);
});

load(new URLSearchParams(location.search).get('example') || 'strange');
