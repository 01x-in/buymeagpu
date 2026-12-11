// The one profile template: render(profile) -> the whole page for buymeagpu.com/<handle>.
// The profile is what the editor writes (profile.schema.json). Every optional section is left out
// when its field is missing, so a new account with only a goal still gets a whole page.
// The look is the taste-skill kit's, loaded from ../prototype/assets.

const A = '../prototype/assets';

/** @param {unknown} v */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** @param {number} cents */
const usd = (cents) => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
/** @param {number} cents @param {number} price */
const covers = (cents, price) => {
  if (cents >= price) return 'the whole card';
  const pct = Math.max(0.1, Math.round((cents / price) * 1000) / 10);
  return `${pct}% of the card`;
};
const initials = (/** @type {string} */ n) => n.replace(/^(Dr|Prof)\.?\s+/i, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/** The real icon for a source: file, alt text and the kit's shape class. */
const ICONS = {
  github: ['github.svg', 'GitHub', 'ic-ink'], 'hugging-face': ['hugging-face.svg', 'Hugging Face', ''], kaggle: ['kaggle.svg', 'Kaggle', 'ic-wide'],
  arxiv: ['arxiv.svg', 'arXiv', 'ic-tall'], googlescholar: ['googlescholar.svg', 'Google Scholar', ''], orcid: ['orcid.svg', 'ORCID', ''],
  linkedin: ['linkedin.svg', 'LinkedIn', ''], wandb: ['wandb.svg', 'Weights & Biases', ''], googlecolab: ['googlecolab.svg', 'Google Colab', 'ic-land'],
  jupyter: ['jupyter.svg', 'Jupyter', ''], docker: ['docker.svg', 'Docker', 'ic-land'], youtube: ['youtube.svg', 'YouTube', 'ic-land'],
  pytorch: ['pytorch.svg', 'PyTorch', ''], amd: ['amd.svg', 'AMD', 'ic-wide ic-ink'], nvidia: ['nvidia.svg', 'NVIDIA', 'ic-wide'],
};
const icon = (/** @type {string} */ src, alt = '', cls = '') => {
  if (!Object.hasOwn(ICONS, src)) return '';   // only known services; never a path built from input
  const [file, name, shape] = ICONS[src];
  return `<img class="${[cls, shape].filter(Boolean).join(' ')}" src="${A}/icons/${file}" alt="${esc(alt === null ? name : alt)}">`;
};
const sourceName = (/** @type {string} */ s) => (Object.hasOwn(ICONS, s) ? ICONS[s][1] : 'Other');
/** a finite number, or the fallback; never raw input in markup */
const num = (/** @type {unknown} */ v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const PRONOUNS = ['their', 'his', 'her'];
export const TITLES = ['Dr', 'Prof', 'Mr', 'Mrs', 'Ms', 'Miss', 'Mx'];
const AV = ['#e3f0c8', '#e6e9ef', '#f3e9d8', '#eceae4'];

export function render(/** @type {any} */ p) {
  const first = String(p.firstName || '').trim();
  const title = TITLES.includes(p.title) ? p.title : '';
  const fullName = [title, first, String(p.lastName || '').trim()].filter(Boolean).join(' ');
  const his = PRONOUNS.includes(p.pronoun) ? p.pronoun : 'their';
  const g = { ...p.goal, vramGb: num(p.goal.vramGb), priceCents: num(p.goal.priceCents, 1), raisedCents: num(p.goal.raisedCents), supporters: num(p.goal.supporters) };
  const pct = Math.round((g.raisedCents / g.priceCents) * 100);
  const left = g.priceCents - g.raisedCents;
  const sections = [];

  // ---- hero: who, the card, the goal window and a chip-in being paid
  const side = (p.links || []).slice(0, 3).map((l) => `<span>${icon(l.source)}${esc(sourceName(l.source).replace('Google ', ''))}</span>`).join('');
  const rows = p.supporters.map((s, i) => `<div class="d-row"><span class="d-av" style="background:${AV[i % AV.length]}">${esc(initials(s.name))}</span><div><b>${esc(s.name)}</b><small>${esc(s.note || 'No note')}</small></div><span class="num">${usd(num(s.amountCents))}</span><span class="d-chip">Paid</span></div>`).join('\n                ');
  const hero = `
  <section class="hero hero--collage" data-enter aria-labelledby="hero-h">
    <div class="wrap"><div class="hero-text grid hero__grid">
      <div class="hero__text span-5">
        <h1 id="hero-h">${esc(fullName)}'s ${esc(g.shortName)} GPU fund</h1>
        <p class="hero__lead">${esc(p.lead)} Every dollar goes straight to ${his} Stripe account.</p>
        <div class="btn-row"><a class="btn btn--primary" href="#chip-in">Chip in for the GPU</a>${p.projects ? `<a class="btn btn--secondary" href="#work">See ${esc(first)}'s work</a>` : ''}</div>
        <p class="hero__proof">${esc(p.role)}. <span class="t-mono">${usd(g.raisedCents)}</span> of <span class="t-mono">${usd(g.priceCents)}</span> raised from ${g.supporters} supporters.</p>
      </div>
      <div class="hero__art span-6 start-7" data-fx="silk-folds" data-fx-seed="${(String(p.handle).length * 7) % 31}" role="img" aria-label="${esc(first)}'s goal: a ${esc(g.gpuName)} at ${usd(g.priceCents)}, ${usd(g.raisedCents)} raised, with the latest chip-ins and a $25 chip-in being paid">
        <div class="ly-piece ly-piece--main d-win" aria-hidden="true">
          <div class="d-win__bar"><span class="d-win__dots"><i></i><i></i><i></i></span><span>buymeagpu.com/${esc(p.handle)}</span></div>
          <div class="d-win__body">
            <div class="d-side">
              <span class="is-on"><i></i>Goal</span><span><i></i>Supporters</span><span><i></i>Projects</span><span><i></i>Papers</span>
              ${side ? `<span class="d-side__label">Linked</span>\n              ${side}` : ''}
            </div>
            <div class="d-main">
              <div class="d-main__head"><div><h4>${esc(g.gpuName)}, ${g.vramGb} GB</h4><small>Price checked today</small></div><span class="d-chip">Active</span></div>
              <div class="d-goal">
                <div class="d-goal__nums"><span><b>${usd(g.raisedCents)}</b> raised</span><span>of ${usd(g.priceCents)}</span></div>
                <div class="d-bar" style="--v: ${pct}%"><i></i></div>
                <div class="d-goal__nums"><span>${pct}% funded</span><span>${g.supporters} supporters</span></div>
              </div>
              <div class="d-tabs"><span class="is-on">Latest chip-ins</span><span>Top notes</span></div>
              <div class="d-rows">
                ${rows}
              </div>
            </div>
          </div>
        </div>
        <div class="ly-piece ly-piece--note d-card" aria-hidden="true" data-ly-steps="700">
          <div class="d-card__row"><h5>Your chip-in, $25</h5><span class="d-chip" data-step data-step-at="4">Paid</span></div>
          <div class="d-note__line" data-step><i>✓</i><span><b>$25</b> covers ${covers(2500, g.priceCents)}</span></div>
          <div class="d-note__line" data-step><i>✓</i><span>Paid by card on Stripe Checkout</span></div>
          <div class="d-note__line" data-step><i>✓</i><span>Goal now at <b>${Math.round(((g.raisedCents + 2500) / g.priceCents) * 100)}%</b></span></div>
        </div>
      </div>
    </div></div>
  </section>`;
  sections.push(hero);

  // ---- the work: one app window, the list beside the open item
  if (p.projects) {
    const pr = p.projects;
    const counts = {};
    for (const it of pr.items) counts[it.source] = (counts[it.source] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([s]) => s);
    const title = pr.title || `${first}'s projects on ${sourceName(top[0])}${top[1] ? ` and ${sourceName(top[1])}` : ''}`;
    const tabs = [`<span class="is-on">All ${pr.items.length}</span>`, ...top.slice(0, 3).map((s) => `<span>${esc(sourceName(s))} ${counts[s]}</span>`)].join('');
    const list = pr.items.map((it, i) => `<div class="pj__row${i === 0 ? ' is-on' : ''}">${icon(it.source)}<div><b>${esc(it.title)}</b><small>${esc(it.detail)}</small></div><span class="num">${esc(it.metric)}</span></div>`).join('\n            ');
    const f = pr.featured;
    const trs = f.table.rows.map((r) => `<tr><td>${esc(r.label)}</td><td>${r.bar != null ? `<span class="d-bar" style="--v: ${Math.min(100, Math.max(0, num(r.bar)))}%"><i></i></span>` : ''}</td><td>${esc(r.value)}</td></tr>`).join('\n                ');
    sections.push(`
  <section class="section" id="work" aria-labelledby="work-h">
    <div class="wrap">
      <div class="grid">
        <h2 id="work-h" class="span-5">${esc(title)}</h2>
        <div class="span-6 start-7 stack-4">
          <p>${esc(pr.intro)}</p>
          ${p.writing ? `<a class="link" href="#papers">Read ${esc(first)}'s ${esc(writingNoun(p.writing))}</a>` : ''}
        </div>
      </div>
      <div class="ui app fill" role="img" aria-label="${esc(first)}'s ${pr.items.length} projects from ${esc(top.map(sourceName).join(', '))}, with ${esc(f.title)} open">
        <div class="app__pane app__pane--list">
          <div class="pj" aria-hidden="true">
            <div class="pj__bar"><b>Projects</b><span>${pr.items.length} linked</span></div>
            <div class="pj__tabs">${tabs}</div>
            ${list}
          </div>
        </div>
        <div class="app__pane app__pane--open">
          <div class="pj mc" aria-hidden="true">
            <div class="mc__crumb">${icon(f.source)}${[sourceName(f.source), ...(f.path || [])].map(esc).join(' <span>/</span> ')} <span>/</span> <b>${esc(f.title)}</b></div>
            <h4>${esc(f.title)}</h4>
            ${f.tags ? `<div class="mc__tags">${f.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
            ${f.stats ? `<div class="mc__stats">${f.stats.map((s) => `<span><b>${esc(s.value)}</b>${esc(s.label)}</span>`).join('')}</div>` : ''}
            ${f.text ? `<p>${esc(f.text)}</p>` : ''}
            <table>
              <thead><tr><th>${esc(f.table.columns[0])}</th><th></th><th>${esc(f.table.columns[1])}</th></tr></thead>
              <tbody>
                ${trs}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </section>`);
  }

  // ---- the statement: today against the card (the page's moment)
  if (p.compare) {
    const c = p.compare;
    const heading = c.heading || `From ${num(c.todayGb)} GB to ${g.vramGb} GB`;
    sections.push(`
  <section class="section" id="statement" data-moment="letters-assemble" aria-labelledby="statement-h">
    <div class="wrap">
      <h2 id="statement-h" class="mo-la__type">${nb(esc(heading))}</h2>
      <p class="mo-la__sub">What changes for ${esc(first)}'s work once the card is on ${his} desk.</p>
      <ul class="rows rows--spec compare">
        <li><span class="rows__name">${esc(c.today.label)}</span><span class="rows__value">${nb(esc(c.today.value))}</span></li>
        <li><span class="rows__name">${esc(c.funded.label)}</span><span class="rows__value">${nb(esc(c.funded.value))}</span></li>
      </ul>
    </div>
  </section>`);
  }

  // ---- the plan: three jobs, drawn as the lanes of one diagram
  if (p.plan) {
    const pl = p.plan;
    const spec = {
      layout: 'lanes', curve: 'curve',
      alt: `The ${g.shortName} runs ${first}'s queue: ${pl.jobs.map((j) => j.title.toLowerCase()).join('; ')}.`,
      input: { label: 'GPU', icon: 'ui:microchip', meta: `${g.vramGb} GB` },
      core: { label: 'Queue', icon: 'ui:cpu' },
      lanes: pl.jobs.map((j) => ({ label: j.lane, icon: j.icon, meta: j.meta, done: true })),
      output: { label: pl.output?.label || 'Hub', icon: pl.output?.icon || 'hugging-face', done: true },
    };
    sections.push(`
  <section class="section" id="plan" aria-labelledby="plan-h">
    <div class="wrap">
      <div class="grid">
        <div class="span-5 stack-5">
          <h2 id="plan-h">${esc(first)}'s plan for the ${esc(g.shortName)}</h2>
          <p class="t-lead">${esc(pl.intro)}</p>
          <ul class="rows">
            ${pl.jobs.map((j) => `<li><span class="rows__name">${esc(j.title)}</span><p>${esc(j.detail)}</p></li>`).join('\n            ')}
          </ul>
        </div>
        <div class="frame frame--split frame--lit span-6 start-7" style="--ratio: 92%">
          <div class="dg" data-diagram><script type="application/json">${JSON.stringify(spec).replace(/</g, '\\u003c')}</script></div>
        </div>
      </div>
    </div>
  </section>`);
  }

  // ---- chip in: the goal card beside the form (always on the page)
  sections.push(`
  <section class="section" id="chip-in" aria-labelledby="chip-h">
    <div class="wrap">
      <div class="grid">
        <div class="span-5 stack-5">
          <h2 id="chip-h">Chip in for ${esc(first)}'s card</h2>
          <p class="t-lead">Pick an amount, add your name and a note, then pay by card on Stripe. ${esc(first)} sees your note on ${his} dashboard.</p>
          <div class="frame frame--lit goal-frame" role="img" aria-label="The goal: a ${esc(g.gpuName)} with ${g.vramGb} GB at ${usd(g.priceCents)} today, ${usd(g.raisedCents)} raised and ${usd(left)} still needed">
            <div class="d-card goal-card" aria-hidden="true">
              <div class="goal-card__head"><span class="ic-tile ic-tile--40 ic-tile--wide">${icon(g.maker || 'nvidia', '', 'ic ic-40')}</span><div><b>${esc(g.gpuName)}</b><small>${g.vramGb} GB, price checked today</small></div><span class="goal-card__price">${usd(g.priceCents)}</span></div>
              <div class="d-bar" style="--v: ${pct}%"><i></i></div>
              <div class="d-goal__nums"><span><b>${usd(g.raisedCents)}</b> raised</span><span>${usd(left)} to go</span></div>
            </div>
          </div>
        </div>
        <div class="card span-6 start-7">
          <!-- stand-in: the live page posts to /${esc(p.handle)}/checkout, which opens Stripe Checkout -->
          <form class="form" action="mailto:chip-in@buymeagpu.example" method="post" enctype="text/plain" data-endpoint="" data-price="${g.priceCents / 100}" novalidate>
            <fieldset class="amounts">
              <legend>Amount</legend>
              <div class="amounts__row">
                <label><input type="radio" name="amount" value="5">$5</label>
                <label><input type="radio" name="amount" value="25" checked>$25</label>
                <label><input type="radio" name="amount" value="100">$100</label>
                <label><input type="radio" name="amount" value="other">Other</label>
              </div>
            </fieldset>
            <p class="covers" data-covers aria-live="polite"><span class="t-mono">$25</span> covers ${covers(2500, g.priceCents)}.</p>
            <div class="field field--full"><label for="f-other">Your own amount, in dollars</label>
              <input id="f-other" name="other" type="text" inputmode="decimal" autocomplete="off" aria-describedby="f-other-err">
              <p class="field__error" id="f-other-err" hidden>Write an amount of at least $1, like 40.</p></div>
            <div class="field field--full"><label for="f-name">Your name</label>
              <input id="f-name" name="name" type="text" autocomplete="name" aria-describedby="f-name-err">
              <p class="field__error" id="f-name-err" hidden>Write the name ${esc(first)} should see.</p></div>
            <div class="field field--full"><label for="f-note">A note for ${esc(first)}</label>
              <textarea id="f-note" name="note" autocomplete="off" maxlength="140" rows="3" aria-describedby="f-note-err"></textarea>
              <p class="field__error" id="f-note-err" hidden>Keep the note under 140 characters.</p></div>
            <div class="btn-row"><button class="btn btn--primary" type="submit">Chip in for the GPU</button></div>
            <p class="form__status" role="status" data-form-status></p>
            <p class="t-small">The money goes to ${esc(first)}'s Stripe account. Buy me a GPU never holds it.</p>
          </form>
        </div>
      </div>
    </div>
  </section>`);

  // ---- papers, notebooks, talks: rows, the accounts and one chart
  if (p.writing) {
    const w = p.writing;
    const title = w.title || `${first}'s papers and accounts`;
    const items = w.items.map((it) => `<li><span class="rows__name">${icon(it.source, null)}${esc(it.title)}</span><span class="rows__value muted">${esc(it.kind)}</span><p>${esc(it.detail)}</p></li>`).join('\n            ');
    const chips = (p.links || []).map((l) => `<span class="ic-chip">${icon(l.source, '', 'ic ic-20')}${esc(l.label)}</span>`).join('\n            ');
    sections.push(`
  <section class="section" id="papers" aria-labelledby="papers-h">
    <div class="wrap">
      <div class="grid">
        <div class="span-5 stack-5">
          <h2 id="papers-h">${esc(title)}</h2>
          <ul class="rows papers">
            ${items}
          </ul>
          ${chips ? `<div class="ic-chip-row" aria-label="Linked accounts">\n            ${chips}\n          </div>` : ''}
        </div>
        ${w.chart ? `<div class="frame frame--split frame--lit span-6 start-7">\n          ${chart(w.chart)}\n        </div>` : ''}
      </div>
    </div>
  </section>`);
  }

  const navWords = [p.projects && ['work', 'Projects'], p.plan && ['plan', 'Plan'], p.writing && ['papers', writingNav(p.writing)]].filter(Boolean);
  const nav = navWords.map(([id, w]) => `<div class="nav__item"><a class="nav__link" href="#${id}">${esc(w)}</a></div>`).join('\n      ');
  const footLinks = navWords.map(([id, w]) => `<li><a href="#${id}">${esc(w)}</a></li>`).join('');

  return `<!doctype html>
<html lang="en" data-type="software" data-radius="soft" data-ground="sage" data-buttons="solid" data-motion>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(fullName)}: GPU fund for a ${esc(g.shortName)} | Buy me a GPU</title>
<meta name="description" content="${esc(fullName)}, ${esc(p.role.toLowerCase())}, is raising ${usd(g.priceCents)} for a ${esc(g.gpuName)}. Chip in by card; the money goes straight to ${esc(first)}.">
<meta property="og:type" content="profile">
<meta property="og:title" content="Help ${esc(fullName)} buy a ${esc(g.shortName)}">
<meta property="og:description" content="${usd(g.raisedCents)} of ${usd(g.priceCents)} raised for a ${esc(g.gpuName)}. Chip in by card.">
<meta property="og:image" content="share-${esc(p.handle)}.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#ffffff">
<!-- served at https://buymeagpu.com/${esc(p.handle)}; generated by profile_prototype/build.mjs from data/${esc(p.handle)}.json -->
<meta name="site-kind" content="software">
<meta name="page-type" content="software">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400..700&family=JetBrains+Mono:wght@400..500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${A}/system.css">
<link rel="stylesheet" href="${A}/ui/cards.css">
<link rel="stylesheet" href="${A}/motion/motion.css">
<link rel="stylesheet" href="${A}/backgrounds/backgrounds.css">
<link rel="stylesheet" href="${A}/layout/layout.css">
<link rel="stylesheet" href="${A}/icons/icon.css">
<!-- start.mjs brand --page software --bg #ffffff --ink #0b0b0b --accent #76b900 --type manrope --radius soft, set in the brand's Outfit -->
<style>
:root {
  --p-bg: #ffffff; --p-surface: #f1f1f1; --p-ink: #0b0b0b; --p-muted: #6c6c6c;
  --p-accent: #76b900; --p-accent-ink: #0b0b0b; --p-action: #76b900; --p-action-ink: #0b0b0b;
  --p-inv-bg: #0b0b0b; --p-inv-surface: #181818; --p-inv-ink: #ffffff; --p-inv-muted: #979797;
  --p-inv-accent: #76b900; --p-inv-accent-ink: #0b0b0b; --p-inv-action: #76b900; --p-inv-action-ink: #0b0b0b;
  --font-display: "Outfit", system-ui, sans-serif;
  --font-text: "Outfit", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --display-weight: 500;
  --display-tracking: -0.035em;
  --display-tracking-xl: -0.045em;
  --ly-scale: 0.97;
}
</style>
<link rel="stylesheet" href="${A}/ui/base.css">
<link rel="stylesheet" href="${A}/diagrams/diagram.css">
<link rel="stylesheet" href="profile.css">
<script>document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700)</script>
<script src="${A}/backgrounds/backgrounds.js"></script>
${p.compare ? `<script>document.documentElement.classList.add('mo-js');setTimeout(()=>document.documentElement.classList.add('mo-safe'),2500)</script>
<link rel="modulepreload" href="${A}/moments/moments.js">
<link rel="modulepreload" href="${A}/moments/lib.js">
<link rel="modulepreload" href="${A}/moments/letters-assemble/moment.js">` : ''}
</head>
<body>
<!-- type: software (a public profile page in the Buy me a GPU app)
     deal: hero collage, nav nav-centre, close close-type, footer footer-dark, rhythm space, buttons solid,
     mark: the client's own GPU mark, ground sage, effect silk-folds (hero art), palette: the client's brand
     moments: letters-assemble in #statement -->
<header class="nav nav--centre">
  <div class="wrap nav__bar">
    <a class="skip-link" href="#top">Skip to content</a>
    <a class="nav__logo" href="#top"><img src="favicon.svg" alt="" width="28" height="28">Buy me a GPU</a>
    <nav class="nav__links" aria-label="Main">
      ${nav}
    </nav>
    <div class="nav__actions">
      <a class="btn btn--primary" href="#chip-in">Chip in for the GPU</a>
    </div>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
    </button>
  </div>
</header>

<main id="top">${sections.join('\n')}
</main>

<footer class="footer closing footer--dark ground-inverse" id="contact" aria-labelledby="close-h">
  <div class="wrap">
    <div class="closing__cta close--type">
      <div class="section-head">
        <h2 id="close-h">The ${esc(g.shortName)} is ${usd(left)} away</h2>
        <p>Every chip-in goes straight to ${esc(first)}'s Stripe account.</p>
      </div>
      <a class="btn btn--primary btn--xl" href="#chip-in">Chip in for the GPU</a>
    </div>
    <div class="closing__links">
      <div class="grid">
        <div class="span-4 stack-4">
          <a class="nav__logo" href="#top"><img src="favicon.svg" alt="" width="28" height="28">Buy me a GPU</a>
          <p class="footer__lede">Pick a graphics card as your goal and let the people who use your work chip in.</p>
        </div>
        <div class="span-2 start-7 footer__col"><h3>This page</h3><ul>${footLinks}</ul></div>
        <div class="span-3 start-10 footer__col"><h3>Buy me a GPU</h3><ul><li><a href="https://buymeagpu.com/start">Start your own GPU goal</a></li><li><a href="https://buymeagpu.com/catalog">See the GPU catalog</a></li></ul></div>
      </div>
      <div class="footer__legal">
        <span>&copy; 2026 Buy me a GPU</span>
        <span>Product names and logos are trademarks of their owners</span>
      </div>
    </div>
  </div>
</footer>

<nav class="actionbar" aria-label="Quick actions">
  <a class="btn btn--primary" href="#chip-in">Chip in for the GPU</a>
</nav>

<script src="profile.js"></script>
<script type="module" src="${A}/system.js"></script>
<script type="module" src="${A}/motion/motion.js"></script>
<script type="module" src="${A}/layout/layout.js"></script>
${p.plan ? `<script type="module" src="${A}/diagrams/mount.js"></script>` : ''}
</body>
</html>
`;
}

/** keep a number with its unit: 32 GB never breaks */
const nb = (/** @type {string} */ s) => s.replace(/(\d) (GB|px|h)\b/g, '$1&nbsp;$2');
const writingNoun = (/** @type {any} */ w) => (w.title ? w.title.replace(/^.*?'s\s+/, '').split(/\s+and\s+|,\s*/)[0] : 'papers');
const writingNav = (/** @type {any} */ w) => { const n = writingNoun(w); return n[0].toUpperCase() + n.slice(1); };

/** a tracker chart (Weights & Biases style) drawn as a still SVG from the series */
function chart(/** @type {any} */ c) {
  const COLS = ['#3f6400', '#76b900', '#1f6feb', '#d97706', '#0e7490', '#b42318'];
  c = { ...c, min: c.min == null ? null : num(c.min), max: c.max == null ? null : num(c.max), series: c.series.map((s) => ({ ...s, values: s.values.map((v) => num(v)) })) };
  const all = c.series.flatMap((s) => s.values);
  const min = c.min ?? Math.min(...all), max = c.max ?? Math.max(...all);
  const x0 = 48, x1 = 510, y0 = 20, y1 = 230;
  const y = (v) => y1 - ((v - min) / (max - min || 1)) * (y1 - y0);
  const fmt = (v) => `${+v.toFixed(v < 10 && max - min < 5 ? 2 : 0)}${esc(c.unit || '')}`;
  const ticks = [0, 1, 2, 3].map((i) => max - ((max - min) * i) / 3);
  const lines = c.series.map((s, i) => {
    const pts = s.values.map((v, k) => `${Math.round(x0 + ((x1 - x0) * k) / (s.values.length - 1))},${Math.round(y(v))}`).join(' ');
     return `<polyline style="--c:${COLS[i % COLS.length]}" points="${pts}"/>`;
  }).join('\n              ');
  const legend = c.series.map((s, i) => `<span style="--c:${COLS[i % COLS.length]}">${esc(s.label)} ${fmt(s.values[s.values.length - 1])}</span>`).join('');
  const last = c.series.map((s) => `${s.label} ${+s.values[s.values.length - 1].toFixed(2)}${c.unit || ''}`).join(', ');
  return `<div class="ui wb" role="img" aria-label="${esc(sourceName(c.source))} chart: ${esc(c.title)}. Last values: ${esc(last)}">
            <div class="wb__bar" aria-hidden="true">${icon(c.source)}<span>${esc(c.repo)}</span><b>${esc(c.title)}</b></div>
            <div class="wb__legend" aria-hidden="true">${legend}</div>
            <svg class="wb__chart" viewBox="0 0 520 280" aria-hidden="true">
              <g class="wb__grid">${ticks.map((t) => `<line x1="${x0}" y1="${Math.round(y(t))}" x2="${x1}" y2="${Math.round(y(t))}"/>`).join('')}</g>
              <g class="wb__axis">${ticks.map((t) => `<text x="${x0 - 8}" y="${Math.round(y(t)) + 4}">${fmt(t)}</text>`).join('')}<text x="${x0}" y="262" text-anchor="start">${esc(c.from || 'Run 1')}</text><text x="${x1}" y="262" text-anchor="end">${esc(c.to || `Run ${c.series[0].values.length}`)}</text></g>
              ${lines}
            </svg>
          </div>`;
}

export { esc, usd, covers };
