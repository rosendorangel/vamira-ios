// vamira.app: the live sorter, the tabs, the index preview, the entrances and the early-access email.
document.documentElement.classList.add('js');

(() => {
  // ---- Sample letters (made-up documents, the same kind the app files) ----
  const DOCS = {
    bill: {
      title: 'Utility bill, December', kind: 'personal', conf: 94, state: 'Read in 2 seconds · Filed',
      fields: [['From', 'Cascade Electric Utilities', 'read', 1], ['Amount due', '$96.18', 'read', 1], ['Due', '20 Dec 2026', 'read', 1], ['Account', '4471-2208', 'read', 1]],
      file: '2026-12-01_Cascade-Electric-Utilities_Utility-bill.pdf', dest: 'Filed in Utilities, Personal workspace',
      ring: 'Filed in Utilities · Personal · Due 20 Dec 2026', stamp: ['Dec', '20'],
    },
    car: {
      title: 'Vehicle registration card', kind: 'personal', conf: 92, state: 'Read in 3 seconds · Filed',
      fields: [['From', 'State Department of Motor Vehicles', 'read', 1], ['Vehicle', '2019 Subaru Outback', 'read', 1], ['Plate', '8KXR214', 'read', 1], ['Expires', '28 Feb 2027', 'read', 1]],
      file: '2026-02-10_State-Department-Of-Motor-Vehicles_Vehicle-registration.pdf', dest: 'Filed in Vehicles, Personal workspace',
      ring: 'Filed in Vehicles · Personal · Expires 28 Feb 2027', stamp: ['Feb', '28'],
    },
    lease: {
      title: 'Office lease, Harbor Street', kind: 'business', conf: 88, state: 'Read in 4 seconds · Filed',
      fields: [['From', 'Harbor Street Properties', 'read', 1], ['Rent', '$2,450 a month', 'read', 1], ['Lease ends', '31 May 2027', 'read', 3], ['Give notice by', '2 Mar 2027', 'guess', 3]],
      file: '2026-06-01_Harbor-Street-Properties_Lease_Office-Lease.pdf', dest: 'Filed in Leases, Business workspace',
      ring: 'Filed in Leases · Business · Notice by 2 Mar 2027', stamp: ['Mar', '2'],
    },
  };

  const root = document.getElementById('sort');
  if (!root) return;
  const $ = (id) => document.getElementById(id);
  const postmark = $('postmark');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer = [];

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fieldHTML = ([k, v, how, page]) =>
    `<div class="reveal-field"><dt>${esc(k)}</dt><dd>${esc(v)}</dd><span class="prov prov--${how}">${how === 'read' ? 'Read' : 'Worked out'}, page ${page}</span></div>`;

  function show(key) {
    const d = DOCS[key];
    timer.forEach(clearTimeout); timer = [];
    root.querySelectorAll('[data-doc]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.doc === key)));
    root.classList.add('is-reading');
    $('s-state').textContent = 'Reading…';
    $('s-conf').style.width = '8%'; $('s-conf-n').textContent = '…';
    $('s-title').textContent = d.title;
    $('s-fields').innerHTML = d.fields.map(fieldHTML).join('');
    $('s-file').textContent = '';
    $('s-dest').textContent = 'Choosing a drawer…';
    $('s-dot').className = `dot dot--${d.kind}`;
    $('s-stamp-m').textContent = d.stamp[0]; $('s-stamp-d').textContent = d.stamp[1];
    $('s-stamp').style.borderColor = $('s-stamp').style.color = d.kind === 'business' ? '#a2353c' : '';

    const rows = [...$('s-fields').children];
    const step = reduce ? 0 : 260;
    rows.forEach((r, i) => { r.style.transitionDelay = `${i * 90}ms`; });
    timer.push(setTimeout(() => { root.classList.remove('is-reading'); $('s-state').textContent = 'Read'; }, step * 1.5));
    timer.push(setTimeout(() => { $('s-conf').style.width = `${d.conf}%`; $('s-conf-n').textContent = `${d.conf}%`; }, step * 2));
    // the file name is written out, the way Vamira names files
    const typeName = () => {
      if (reduce) { $('s-file').textContent = d.file; return; }
      let n = 0;
      const tick = () => { n += 3; $('s-file').textContent = d.file.slice(0, n); if (n < d.file.length) timer.push(setTimeout(tick, 16)); };
      tick();
    };
    timer.push(setTimeout(typeName, step * 3));
    timer.push(setTimeout(() => {
      $('s-dest').textContent = d.dest; $('s-state').textContent = d.state;
      postmark.dataset.kind = d.kind;
      const ring = $('ring-text'); if (ring) ring.textContent = `${d.ring} · ${d.ring} ·`;
    }, step * 5.5));
  }

  root.querySelectorAll('[data-doc]').forEach((b) => {
    b.addEventListener('click', () => show(b.dataset.doc));
    b.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const all = [...root.querySelectorAll('[data-doc]')];
      const i = all.indexOf(b) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
      const next = all[(i + all.length) % all.length]; next.focus(); show(next.dataset.doc);
    });
  });
  // roving tabindex for the radio group
  const radios = [...root.querySelectorAll('[data-doc]')];
  const sync = () => radios.forEach((r) => { r.tabIndex = r.getAttribute('aria-checked') === 'true' ? 0 : -1; });
  sync(); root.addEventListener('click', sync); root.addEventListener('keyup', sync);
})();

// ---- "It shows its work" tabs ----
(() => {
  const tabs = [...document.querySelectorAll('.show__tabs [role=tab]')];
  const select = (t) => tabs.forEach((x) => {
    const on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
    document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
  });
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]; n.focus(); select(n);
    });
  });
  if (tabs[0]) select(tabs[0]);
})();

// ---- Index with preview: the frame stays beside the list, the chosen row shows in it ----
(() => {
  const root = document.querySelector('.look');
  if (!root) return;
  const frame = root.querySelector('.index__frame');
  const picture = frame.querySelector('img');
  const wide = matchMedia('(min-width: 861px)');
  const rows = [...root.querySelectorAll('.index__row')];
  let current = rows[0];
  const show = (row) => {
    if (!wide.matches || row === current) return;
    current = row;
    rows.forEach((r) => r.setAttribute('aria-current', String(r === row)));
    frame.classList.add('is-swapping');
    setTimeout(() => {
      picture.src = row.dataset.preview;
      frame.classList.toggle('is-tall', row.dataset.preview.includes('phone'));
      frame.classList.remove('is-swapping');
    }, 140);
  };
  rows.forEach((r) => r.setAttribute('aria-current', String(r === current)));
  rows.forEach((row) => {
    row.addEventListener('pointerenter', () => show(row));
    row.addEventListener('focus', () => show(row));
    row.addEventListener('click', (e) => { if (wide.matches) { e.preventDefault(); show(row); } });
  });
})();

// ---- Entrances: heading, then text, then picture, once per section ----
(() => {
  const groups = [
    ['.hero', '.hero__title, .hero__lede, .hero__actions, .sorter'],
    ['.show', '.show__plate, .show__tabs, .show__title, .show__panels, .show__cells'],
    ['.say', '.say__text, .say__more'],
    ['.how', '.how__title, .seg'],
    ['.look', '.look__title, .index__row'],
    ['.trust', '.tile'],
    ['.faq', '.faq__title, .faq details'],
    ['.start', '.start__title, .start__words p, .dialog'],
    ['.foot', '.foot__mark span, .foot__cols'],
  ];
  const items = [];
  groups.forEach(([sec, sel]) => document.querySelectorAll(`${sec} :is(${sel})`).forEach((el, i) => { el.classList.add('rise'); el.style.setProperty('--i', Math.min(i, 8)); items.push(el); }));
  if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el) => io.observe(el));
  // safety net: nothing stays hidden
  setTimeout(() => items.forEach((el) => { if (el.getBoundingClientRect().top < innerHeight) el.classList.add('is-in'); }), 1200);
})();

// ---- Early access: open an email with the visitor's choices filled in ----
(() => {
  const form = document.getElementById('start-form');
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = (form.ws.value || 'My documents').trim().slice(0, 40);
    const kind = form.kind.value;
    const subject = `Early access: ${name} (${kind})`;
    const body = `Hi Vamira,\n\nI'd like early access. My first workspace would be "${name}", for ${kind.toLowerCase()} documents.\n\nThanks!`;
    location.href = `mailto:hello@vamira.app?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
})();
