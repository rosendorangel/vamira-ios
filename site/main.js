// vamira.app: the opening story, the hands-on sample, the unclear date, the two workspaces, the source viewer and the early-access email.
import { DOCS, FACTS, LIBRARY, QUESTIONS, esc, pageHTML, search } from './sample.js';

const byId = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(.2, .7, .2, 1)';

// Arrow keys and one tab stop for a set of radio buttons.
function choices(buttons, pick) {
  const set = (b) => { buttons.forEach((x) => { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; }); pick(b); };
  buttons.forEach((b, i) => {
    b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
    b.addEventListener('click', () => set(b));
    b.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = buttons[(i + step + buttons.length) % buttons.length];
      next.focus(); set(next);
    });
  });
}

// ---- Source viewer. The native dialog keeps focus inside and hands it back to the link that opened it ----
(() => {
  const dlg = byId('viewer'), body = byId('v-body');
  let opener;
  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('[data-open]');
    const f = link && FACTS[link.dataset.open];
    if (!f) return;
    opener = link;
    const pages = DOCS[f.doc].pages;
    byId('v-title').textContent = DOCS[f.doc].title;
    byId('v-where').textContent = `Showing page ${f.page} of ${pages.length}`;
    body.innerHTML = pages.map((_, i) => `<div class="sheet"><div class="paper" role="group" aria-label="Page ${i + 1}"><div class="pg">${pageHTML(f.doc, i + 1, i + 1 === f.page ? f.id : '')}</div><p class="pg-no">Page ${i + 1} of ${pages.length}</p></div></div>`).join('');
    dlg.showModal();
    const hit = body.querySelector('.is-on');
    hit.scrollIntoView({ block: 'center', behavior: 'instant' });
    hit.setAttribute('role', 'mark'); hit.tabIndex = -1; hit.focus({ preventScroll: true });
  });
  byId('v-back').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { body.textContent = ''; opener?.focus({ preventScroll: true }); });
})();

// ---- From paperwork to proof: five seconds on one timeline. The page's own markup is the last frame, so ending early is always safe ----
(() => {
  const stage = byId('stage'), inner = stage.querySelector('.stage__in'), replay = byId('replay');
  const root = document.documentElement;
  const TOTAL = 5000, at = (s) => s / 5;
  let running = [], onScreen = false, played = false;

  const finish = () => { running.forEach((a) => a.cancel()); running = []; replay.textContent = 'Replay'; };
  const $ = (s) => inner.querySelector(s);
  /** frames: [seconds, styles]. Before the first frame its styles hold, after the last one the page's own styles do. */
  const run = (el, frames, pseudoElement) => {
    if (!el) return;
    const kf = frames.map(([s, st]) => ({ easing: EASE, ...st, offset: at(s) }));
    if (kf[0].offset > 0) kf.unshift({ ...kf[0], offset: 0, easing: 'linear' });
    if (kf.at(-1).offset < 1) kf.push({ ...kf.at(-1), offset: 1 });
    running.push(el.animate(kf, { duration: TOTAL, pseudoElement }));
  };

  function play() {
    finish();
    const wide = getComputedStyle($('.filed')).display !== 'none';
    const S = inner.getBoundingClientRect(), A = $('.sheet--a'), a = A.getBoundingClientRect();
    const rel = (r) => ({ x: r.left - a.left, y: r.top - a.top, w: r.width });
    const slot = (name) => { const r = rel($(`[data-slot=${name}]`).getBoundingClientRect()); return `translate(${r.x}px, ${r.y}px) rotate(0deg) scale(${r.w / a.width})`; };
    const fact = (id) => A.querySelector(`[data-fact=${id}]`);

    if (wide) {
      // Papers fan out in the middle, the invoice comes forward and is read, then all three settle into named rows.
      const mid = (S.width - a.width) / 2 - (a.left - S.left);
      const put = (dx, dy, deg, s) => `translate(${mid + dx}px, ${dy}px) rotate(${deg}deg) scale(${s})`;
      const pile = put(a.width * .17, 70, 0, .66);
      run(A, [[0, { transform: pile }], [.7, { transform: put(a.width * .17, 58, -2, .68) }], [1.05, { transform: put(0, 0, 0, 1) }], [1.55, { transform: put(0, 0, 0, 1) }], [2.15, { transform: slot('a') }], [3.15, { transform: slot('a') }], [3.85, { transform: 'none' }]]);
      run($('.sheet--b'), [[0, { opacity: 1, transform: pile }], [.7, { opacity: 1, transform: put(-a.width * .3, 104, -13, .62) }], [1.5, { opacity: 1, transform: put(-a.width * .36, 110, -13, .62) }], [2.15, { opacity: 1, transform: slot('b') }], [3.1, { opacity: 1, transform: slot('b') }], [3.4, { opacity: 0, transform: slot('b') }]]);
      run($('.sheet--c'), [[0, { opacity: 1, transform: pile }], [.7, { opacity: 1, transform: put(a.width * .74, 66, 11, .62) }], [1.5, { opacity: 1, transform: put(a.width * .82, 70, 11, .62) }], [2.15, { opacity: 1, transform: slot('c') }], [3.1, { opacity: 1, transform: slot('c') }], [3.4, { opacity: 0, transform: slot('c') }]]);
      run($('.filed'), [[1.9, { opacity: 0 }], [2.25, { opacity: 1 }], [3.1, { opacity: 1 }], [3.4, { opacity: 0 }]]);
    } else {
      run(A, [[0, { transform: 'translateY(46px) rotate(-3deg)' }], [.7, { transform: 'none' }]]);
    }

    run($('.scan'), [[wide ? 1 : .7, { opacity: 0, transform: 'translateY(-130px)' }], [wide ? 1.05 : .75, { opacity: 1, transform: 'translateY(-130px)', easing: 'cubic-bezier(.4, 0, .6, 1)' }], [1.5, { opacity: 1, transform: `translateY(${A.offsetHeight - 60}px)` }], [1.58, { opacity: 0, transform: `translateY(${A.offsetHeight - 60}px)` }]]);
    // The value itself keeps its place on the paper. Its highlight appears as the scan passes and turns solid when it becomes the source.
    const token = (n) => getComputedStyle(root).getPropertyValue(n).trim(), ink = token('--ink'), source = token('--source');
    const plain = { backgroundColor: `${source}00`, color: ink }, read = { backgroundColor: `${source}29`, color: ink };
    run(fact('total'), [[1.2, plain], [1.32, read], [3.9, read], [4.4, plain]]);
    run(fact('due'), [[1.26, plain], [1.38, read], [4.1, read], [4.55, { backgroundColor: source, color: '#fff' }]]);
    run(A.querySelector('.pg-head'), [[1.05, { color: ink }], [1.2, { color: source }], [1.7, { color: ink }]]);

    // A value lifts off the paper (or its row) into the card that uses it.
    const lift = (card, from, start) => {
      const c = $(card), end = c.getBoundingClientRect(), o = $(from)?.getBoundingClientRect() ?? end;
      const x = wide ? o.left - end.left : 0, y = wide ? o.top - end.top : -36;
      run(c, [[start, { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${wide ? .55 : 1})`, transformOrigin: '0 0' }], [start + .22, { opacity: 1 }], [start + .8, { opacity: 1, transform: 'none', transformOrigin: '0 0' }]]);
    };
    lift('.reminder', '[data-from=due]', 2.3);
    lift('.factline', '[data-from=total]', 3.1);
    run($('.bubble'), [[3.95, { opacity: 0, transform: 'translateY(12px)' }], [4.2, { opacity: 1, transform: 'none' }]]);
    run($('.answer'), [[4.3, { opacity: 0, transform: 'translateY(14px)' }], [4.7, { opacity: 1, transform: 'none' }]]);

    root.classList.remove('will-play');
    replay.textContent = 'Skip';
    const mine = running;
    // All share one start, so they are one timeline. When the longest ends the page is simply itself.
    Promise.all(mine.map((x) => x.finished)).then(() => { if (running === mine) finish(); }, () => {});
    if (!onScreen) running.forEach((x) => x.pause());
  }

  if (!stage.animate || !('IntersectionObserver' in window)) { root.classList.remove('will-play'); return; }
  replay.hidden = false;
  replay.addEventListener('click', () => (running.length ? finish() : (onScreen = true, play())));
  // Anyone who reaches for the example gets the finished one at once.
  for (const type of ['pointerdown', 'keydown']) stage.addEventListener(type, (e) => { if (e.target !== replay && running.length) finish(); });
  document.querySelector('[data-try]').addEventListener('click', finish);
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; finish(); } });
  calm.addEventListener('change', () => { if (calm.matches) finish(); });
  new IntersectionObserver(([x]) => {
    onScreen = x.isIntersecting;
    if (onScreen && !played) { played = true; if (calm.matches) root.classList.remove('will-play'); else document.fonts.ready.then(play); }
    else running.forEach((a) => (onScreen ? a.play() : a.pause()));
  }, { threshold: .15 }).observe(stage);
})();

// ---- Hands-on sample ----
(() => {
  const out = byId('ask-out'), page = byId('ask-page');
  let shown = FACTS.due.page;
  choices([...document.querySelectorAll('[data-q]')], (b) => {
    const q = QUESTIONS.find((x) => x.id === b.dataset.q), f = FACTS[q.fact];
    out.innerHTML = `<p class="out__big">${esc(q.big())}</p><p>${esc(q.a)}</p><button class="cite" type="button" data-open="${f.id}"><b>Page ${f.page}</b> ${esc(f.quote)}</button>`;
    page.innerHTML = pageHTML(f.doc, f.page, f.id);
    byId('ask-no').textContent = `Page ${f.page} of ${DOCS[f.doc].pages.length}`;
    if (f.page !== shown && !calm.matches) page.animate([{ opacity: 0, transform: `translateX(${f.page > shown ? 24 : -24}px)` }, { opacity: 1, transform: 'none' }], { duration: 180, easing: EASE });
    shown = f.page;
  });
})();

// ---- The unclear date, with the same three choices as the app ----
(() => {
  const body = byId('rv-body'), acts = byId('rv-acts'), form = byId('rv-form'), input = byId('rv-input'), badge = document.querySelector('#review .badge');
  const row = byId('rv-row'), date = byId('rv-date'), how = byId('rv-how');
  const start = { body: body.innerHTML, acts: acts.innerHTML };
  const say = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const settle = (value, note, html) => {
    form.hidden = true; acts.hidden = false; row.classList.remove('is-unsure'); badge.textContent = 'Date settled'; badge.classList.add('is-done');
    date.textContent = value; how.textContent = note; body.innerHTML = html;
    acts.innerHTML = '<button class="btn btn--small btn--line" type="button" data-rv="again">Start again</button>';
    acts.firstElementChild.focus({ preventScroll: true });
  };
  const confirm = (iso, note) => {
    const [month, day] = say(iso).split(/[ ,]+/);
    settle(say(iso), note, `<div class="reminder"><span class="stamp" aria-hidden="true">${month.slice(0, 3)}<b>${day}</b></span><p><b>Renewal</b><span>Now it can go in your reminders, ${say(iso)}</span></p></div>`);
  };
  byId('review').addEventListener('click', (e) => {
    const what = e.target.closest('[data-rv]')?.dataset.rv;
    if (what === 'confirm') confirm('2027-04-05', 'Confirmed by you');
    if (what === 'none') settle('None', 'Your choice', '<p>Kept as a document only. No reminder is made.</p>');
    if (what === 'change') { acts.hidden = true; form.hidden = false; input.focus(); }
    if (what === 'cancel') { form.hidden = true; acts.hidden = false; byId('rv-err').textContent = ''; acts.querySelector('[data-rv=change]').focus(); }
    if (what === 'again') {
      body.innerHTML = start.body; acts.innerHTML = start.acts; row.classList.add('is-unsure'); date.textContent = 'April 5, 2027?'; how.textContent = 'Not confirmed';
      badge.textContent = 'Needs your review'; badge.classList.remove('is-done'); input.value = '2027-05-04'; acts.firstElementChild.focus({ preventScroll: true });
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = input.checkValidity();
    byId('rv-err').textContent = ok ? '' : 'Enter a full date from 2027 to 2030.';
    input.setAttribute('aria-invalid', String(!ok));
    if (ok) confirm(input.value, 'Changed by you'); else input.focus();
  });
})();

// ---- Two workspaces. Each search remembers which workspace asked; a switch makes any reply still on its way void ----
(() => {
  const field = byId('workspaces'), form = byId('find'), input = byId('find-q'), say = byId('find-say'), list = byId('find-list'), tries = byId('find-tries');
  let ws = 'Personal', turn = 0;
  const show = (docs) => { list.innerHTML = docs.map((d) => `<li><i class="thumb"></i><span><b>${esc(d.title)}</b>${esc(d.category)}</span>${d.review ? '<em class="badge">Needs your review</em>' : ''}</li>`).join(''); };
  const all = (lead = '') => { show(LIBRARY[ws].docs); say.textContent = `${lead}${LIBRARY[ws].docs.length} documents in ${ws}`; };
  const find = () => {
    const q = input.value.trim(), mine = ++turn;
    if (!q) { all(); return; }
    list.textContent = ''; say.textContent = `Searching ${ws}…`;
    setTimeout(() => {
      if (mine !== turn) return;
      const hits = search(ws, q);
      show(hits);
      say.textContent = hits.length ? `${hits.length} of ${LIBRARY[ws].docs.length} in ${ws} match “${q}”` : `Nothing in ${ws} matches “${q}”. Only ${ws} was searched.`;
    }, 420);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); find(); });
  input.addEventListener('input', () => { if (!input.value) find(); });
  tries.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { input.value = b.textContent; find(); } });
  choices([...document.querySelectorAll('.seg [data-ws]')], (b) => {
    if (b.dataset.ws === ws) return;
    turn++; ws = b.dataset.ws;
    const had = !!input.value; input.value = '';
    field.dataset.ws = ws; byId('find-ws').textContent = ws;
    tries.innerHTML = `<span>Try</span> ${LIBRARY[ws].suggestions.map((s) => `<button type="button">${esc(s)}</button>`).join(' ')}`;
    all(had ? 'Last search cleared. ' : '');
  });
})();

// ---- Early access: opens an email with the choices filled in ----
(() => {
  const form = byId('start-form');
  const sync = () => {
    byId('tab-name').textContent = form.ws.value.trim() || 'Your workspace';
    byId('tab-kind').className = `ws ws--${form.kind.value.toLowerCase()}`;
    byId('tab-kind').lastElementChild.textContent = `${form.kind.value} workspace`;
  };
  form.addEventListener('input', sync); sync();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = (form.ws.value.trim() || 'My documents').slice(0, 40);
    const kind = form.kind.value;
    const body = `Hi Vamira,\n\nI'd like early access. My first workspace would be "${name}", for ${kind.toLowerCase()} documents.\n\nThanks!`;
    location.href = `mailto:hello@vamira.app?subject=${encodeURIComponent(`Early access: ${name} (${kind})`)}&body=${encodeURIComponent(body)}`;
  });
})();
