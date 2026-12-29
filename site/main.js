// vamira.app: the folder shelf and its story, the hands-on sample, the unclear date, the two workspaces, the source viewer and the early-access email.
import { DOCS, FACTS, LIBRARY, QUESTIONS, START, esc, filedHTML, folder, others, pageHTML, papers, proofHTML, search, sheetHTML } from './sample.js';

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

// ---- The folder shelf and the sample below it. One folder id drives the shelf, the index, the action and the sample ----
(() => {
  const root = document.documentElement, shelf = byId('shelf'), index = byId('index');
  const stage = byId('sample'), inner = stage.querySelector('.stage__in'), replay = byId('replay'), title = byId('stage-title');
  const folds = [...shelf.querySelectorAll('.fold')], rows = [...index.querySelectorAll('button')], again = document.querySelector('.index__go');
  const $ = (s) => inner.querySelector(s);
  let f = folder(START), running = [], onScreen = false, played = false;

  const finish = () => { root.classList.remove('holds'); running.forEach((a) => a.cancel()); running = []; replay.textContent = 'Replay'; };

  /** Marks one value on the sheet and keeps the row that points at it in step. */
  const mark = (id) => {
    byId('stage-page').innerHTML = sheetHTML(f, id);
    $('[data-show]').setAttribute('aria-pressed', String(id === f.pick));
  };
  /** Puts the open folder's paper in the sample. */
  const fill = () => {
    const d = DOCS[f.doc], [b, c] = others(f);
    title.textContent = d.title; byId('stage-folder').textContent = f.name; byId('stage-no').textContent = `Page ${f.page} of ${d.pages.length}`;
    byId('filed').innerHTML = filedHTML(f); byId('proof').innerHTML = proofHTML(f);
    $('.sheet--b .paper').innerHTML = pageHTML(b.doc, b.page); $('.sheet--c .paper').innerHTML = pageHTML(c.doc, c.page);
    mark(f.ask);
  };
  const select = (id) => {
    if (id === f.id) return;
    f = folder(id); shelf.classList.add('is-used');
    folds.forEach((x) => x.classList.toggle('is-open', x.dataset.folder === id));
    rows.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.folder === id)));
    byId('explore-say').textContent = again.querySelector('[data-say]').textContent = `Explore ${f.verb}`; byId('explore-n').textContent = again.querySelector('[data-n]').textContent = papers(f.count);
    finish(); played = false; fill();
  };
  // Pointing at a row, or reaching it by keyboard, lifts its folder a little. Only a click, a tap or Enter opens it.
  const peek = (e) => { const id = e.target.closest?.('button')?.dataset.folder; folds.forEach((x) => x.classList.toggle('is-peek', x.dataset.folder === id)); };
  for (const type of ['pointerover', 'focusin']) index.addEventListener(type, peek);
  for (const type of ['pointerleave', 'focusout']) index.addEventListener(type, () => peek({ target: {} }));
  index.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) select(b.dataset.folder); });
  shelf.addEventListener('click', (e) => { const x = e.target.closest('.fold'); if (x) x.dataset.folder === f.id ? go(true) : select(x.dataset.folder); });

  /** frames: [seconds, styles]. Before the first frame its styles hold, after the last one the page's own styles do. */
  const TOTAL = 4.4;
  const run = (el, frames) => {
    if (!el) return;
    const kf = frames.map(([s, st]) => ({ easing: EASE, ...st, offset: s / TOTAL }));
    if (kf[0].offset > 0) kf.unshift({ ...kf[0], offset: 0, easing: 'linear' });
    if (kf.at(-1).offset < 1) kf.push({ ...kf.at(-1), offset: 1 });
    running.push(el.animate(kf, TOTAL * 1000));
  };

  /** The rest of the story. `from` is where the sheet stood in its folder, so the same paper carries on from there. */
  function play(from) {
    finish(); mark(f.ask);
    const wide = getComputedStyle($('.filed')).display !== 'none';
    const S = inner.getBoundingClientRect(), A = $('.sheet--a'), a = A.getBoundingClientRect();
    const rel = (r) => ({ x: r.left - a.left, y: r.top - a.top, w: r.width });
    const at = (r) => `translate(${r.x}px, ${r.y}px) rotate(0deg) scale(${r.w / a.width})`;
    const slot = (name) => at(rel($(`[data-slot=${name}]`).getBoundingClientRect()));
    const fact = (id) => A.querySelector(`[data-fact=${id}]`);

    if (wide) {
      // The sheet from the folder comes forward and is read, two more papers join it, then all three settle into named rows.
      const mid = S.width * .46 - a.width / 2 - (a.left - S.left);
      const put = (dx, dy, deg, s) => `translate(${mid + dx}px, ${dy}px) rotate(${deg}deg) scale(${s})`;
      // The invoice stays large enough to recognise and stands beside the rows it is filed in.
      const aside = at({ x: 0, y: $('.filed').getBoundingClientRect().top - a.top, w: a.width * .36 });
      const pile = put(a.width * .17, 60, 0, .66), first = from ? at(rel(from)) : pile;
      run(A, [[0, { transform: first }], [.45, { transform: put(0, 0, 0, 1) }], [.95, { transform: put(0, 0, 0, 1) }], [1.55, { transform: aside }], [2.55, { transform: aside }], [3.25, { transform: 'none' }]]);
      run($('.sheet--b'), [[.2, { opacity: 0, transform: pile }], [.3, { opacity: 1, transform: pile }], [.85, { opacity: 1, transform: put(-a.width * .36, 110, -9, .62) }], [1.55, { opacity: 1, transform: slot('b') }], [2.5, { opacity: 1, transform: slot('b') }], [2.8, { opacity: 0, transform: slot('b') }]]);
      run($('.sheet--c'), [[.2, { opacity: 0, transform: pile }], [.3, { opacity: 1, transform: pile }], [.85, { opacity: 1, transform: put(a.width * .82, 70, 8, .62) }], [1.55, { opacity: 1, transform: slot('c') }], [2.5, { opacity: 1, transform: slot('c') }], [2.8, { opacity: 0, transform: slot('c') }]]);
      run($('.filed'), [[1.3, { opacity: 0 }], [1.65, { opacity: 1 }], [2.5, { opacity: 1 }], [2.8, { opacity: 0 }]]);
    } else {
      run(A, [[0, { transform: from ? at(rel(from)) : 'translateY(46px)' }], [.45, { transform: 'none' }]]);
    }

    const end = `translateY(${A.offsetHeight - 60}px)`;
    run($('.scan'), [[.4, { opacity: 0, transform: 'translateY(-130px)' }], [.45, { opacity: 1, transform: 'translateY(-130px)', easing: 'cubic-bezier(.4, 0, .6, 1)' }], [.9, { opacity: 1, transform: end }], [.98, { opacity: 0, transform: end }]]);
    // The value itself keeps its place on the paper. Its highlight appears as the scan passes and turns solid when it becomes the source.
    const token = (n) => getComputedStyle(root).getPropertyValue(n).trim(), ink = token('--ink'), source = token('--source');
    const plain = { backgroundColor: `${source}00`, color: ink }, read = { backgroundColor: `${source}29`, color: ink }, solid = { backgroundColor: source, color: '#fff' };
    run(fact(f.pick), [[0, from ? solid : plain], [.35, from ? solid : plain], [.72, read], [3.3, read], [3.8, plain]]);
    run(fact(f.ask), [[.66, plain], [.78, read], [3.5, read], [3.95, solid]]);

    // A value lifts off the paper (or its row) into the card that uses it.
    const lift = (card, start, src) => {
      const c = $(card), to = c.getBoundingClientRect(), o = $(src)?.getBoundingClientRect() ?? to;
      const x = wide ? o.left - to.left : 0, y = wide ? o.top - to.top : -36;
      run(c, [[start, { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${wide ? .55 : 1})`, transformOrigin: '0 0' }], [start + .22, { opacity: 1 }], [start + .8, { opacity: 1, transform: 'none', transformOrigin: '0 0' }]]);
    };
    lift('.reminder', 1.7, '[data-from=ask]');
    lift('.factline', 2.5, '[data-from=pick]');
    run($('.bubble'), [[3.35, { opacity: 0, transform: 'translateY(12px)' }], [3.6, { opacity: 1, transform: 'none' }]]);
    run($('.answer'), [[3.7, { opacity: 0, transform: 'translateY(14px)' }], [4.1, { opacity: 1, transform: 'none' }]]);

    replay.textContent = 'Skip';
    const mine = running;
    // All share one start, so they are one timeline. When the longest ends the page is simply itself.
    Promise.all(mine.map((x) => x.finished)).then(() => { if (running === mine) finish(); }, () => {});
    if (!onScreen) running.forEach((x) => x.pause());
  }

  const moves = !!stage.animate && 'IntersectionObserver' in window;
  /** Takes the open folder's sheet down to the sample: with the story, or straight to the review with the marked value still marked. */
  function go(story) {
    const from = shelf.querySelector('.is-open .paper').getBoundingClientRect();
    const seen = from.bottom > 0 && from.top < innerHeight;
    shelf.classList.add('is-used'); played = true; onScreen = true;
    stage.scrollIntoView({ behavior: 'instant', block: 'start' });
    title.focus({ preventScroll: true });
    if (story && moves && !calm.matches) play(seen ? from : null); else { finish(); mark(story ? f.ask : f.pick); }
  }
  for (const b of [byId('explore'), again]) b.addEventListener('click', (e) => { e.preventDefault(); go(true); });
  byId('try').addEventListener('click', (e) => { e.preventDefault(); go(false); });
  byId('back').addEventListener('click', (e) => { e.preventDefault(); finish(); byId('sort').scrollIntoView({ behavior: 'instant' }); rows.find((x) => x.dataset.folder === f.id).focus({ preventScroll: true }); });
  inner.addEventListener('click', (e) => { const b = e.target.closest('[data-show]'); if (b) mark(b.getAttribute('aria-pressed') === 'true' ? f.ask : f.pick); });

  fill();
  if (!moves) return;
  replay.hidden = false;
  replay.addEventListener('click', () => (running.length ? finish() : (onScreen = true, play())));
  // Anyone who reaches for the example gets the finished one at once.
  for (const type of ['pointerdown', 'keydown']) stage.addEventListener(type, (e) => { if (e.target !== replay && running.length) finish(); });
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; finish(); } });
  calm.addEventListener('change', () => { if (calm.matches) finish(); });
  if (!calm.matches) root.classList.add('holds');
  new IntersectionObserver(([x]) => {
    onScreen = x.isIntersecting;
    if (onScreen && !played) { played = true; if (calm.matches) finish(); else document.fonts.ready.then(() => play()); }
    else running.forEach((a) => (onScreen ? a.play() : a.pause()));
  }, { threshold: .3 }).observe(stage);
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
