// vamira.app: opening letters, the value tabs, sample questions, the recording, arrivals and the early-access email.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const byId = (id) => document.getElementById(id);

// Arrow keys and one tab stop for a set of radio buttons or tabs.
function choices(buttons, attr, pick) {
  const set = (b) => {
    buttons.forEach((x) => { x.setAttribute(attr, String(x === b)); x.tabIndex = x === b ? 0 : -1; });
    pick(b);
  };
  buttons.forEach((b, i) => {
    b.tabIndex = b.getAttribute(attr) === 'true' ? 0 : -1;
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

// ---- Hero: sample letters (made-up) ----
(() => {
  const first = byId('letter-body').innerHTML;
  const DOCS = {
    bill: { kind: 'personal', letter: first, title: 'Electric bill, December', file: '2026-12-15_Cascade-Electric-Utilities_Utility-bill.pdf', dest: 'Utilities, Personal', when: ['Pay by', '20 Jan 2027'] },
    car: {
      kind: 'personal', title: 'Car registration, Subaru Outback', file: '2026-02-10_State-Department-of-Motor-Vehicles_Registration.pdf', dest: 'Vehicles, Personal', when: ['Expires', '28 Feb 2027'],
      letter: '<p class="letter__from">State Department of Motor Vehicles</p><p class="letter__addr">Vehicle registration card<br>Jordan Avery</p><dl><div><dt>Vehicle</dt><dd>2022 Subaru Outback</dd></div><div><dt>Issued</dt><dd>10 Feb 2026</dd></div><div class="letter__big"><dt>Plate</dt><dd><mark>8KXR214</mark></dd></div><div class="letter__big"><dt>Expires</dt><dd><mark>28 Feb 2027</mark></dd></div></dl>',
    },
    lease: {
      kind: 'business', title: 'Office lease, Harbor Street', file: '2026-06-01_Harbor-Street-Properties_Lease.pdf', dest: 'Leases, Business', when: ['Give notice by', '2 Mar 2027'],
      letter: '<p class="letter__from">Harbor Street Properties</p><p class="letter__addr">Office lease<br>Tenant: Avery Consulting LLC</p><dl><div><dt>Premises</dt><dd>18 Harbor Street, Suite 4</dd></div><div><dt>Begins</dt><dd>1 Jun 2026</dd></div><div class="letter__big"><dt>Rent</dt><dd><mark>$2,450 a month</mark></dd></div><div class="letter__big"><dt>Ends</dt><dd><mark>31 May 2027</mark></dd></div></dl>',
    },
  };
  const hero = byId('sort');
  let timer;
  const fill = (d) => {
    hero.dataset.kind = d.kind;
    byId('letter-body').innerHTML = d.letter;
    byId('r-title').textContent = d.title; byId('r-file').textContent = d.file; byId('r-dest').textContent = d.dest;
    byId('r-when-l').textContent = d.when[0]; byId('r-when').textContent = d.when[1];
  };
  choices([...hero.querySelectorAll('[data-doc]')], 'aria-checked', (b) => {
    const d = DOCS[b.dataset.doc];
    clearTimeout(timer);
    if (reduce) { fill(d); return; }
    hero.classList.add('is-in-pocket');
    timer = setTimeout(() => { fill(d); requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.remove('is-in-pocket'))); }, 380);
  });
})();

// ---- Read, worked out, changed by you ----
choices([...document.querySelectorAll('.how-known [role=tab]')], 'aria-selected', (b) => { byId('work-field').dataset.show = b.dataset.show; });

// ---- Sample questions ----
(() => {
  const out = byId('ask-out');
  const ANSWERS = {
    car: out.innerHTML,
    fridge: '<p class="ask__a">Yes, until 14 June 2028. Parts and labor are covered.</p><figure class="cite"><figcaption>Coastline Appliance receipt, page&nbsp;1</figcaption><blockquote>Frostline 28 cu ft refrigerator. <mark>Manufacturer warranty: 2 years parts and labor. Warranty expires <span class="nb">2028-06-14.</span></mark></blockquote></figure>',
    dental: '<p class="ask__a">I couldn’t find that in your documents.</p><p class="ask__none">No page here mentions a dental plan, so Vamira doesn’t guess. Add the policy and ask again.</p>',
  };
  choices([...document.querySelectorAll('[data-q]')], 'aria-checked', (b) => { out.innerHTML = ANSWERS[b.dataset.q]; });
})();

// ---- The recording: plays only while on screen, and can be paused ----
(() => {
  const clip = byId('clip'), btn = byId('clip-toggle');
  let wanted = !reduce;
  const label = () => { btn.textContent = clip.paused ? 'Play' : 'Pause'; };
  clip.addEventListener('play', label); clip.addEventListener('pause', label);
  btn.addEventListener('click', () => { wanted = clip.paused; if (wanted) clip.play().catch(label); else clip.pause(); });
  new IntersectionObserver(([x]) => { if (x.isIntersecting && wanted) clip.play().catch(label); else clip.pause(); }, { threshold: .25 }).observe(clip);
})();

// ---- Arrivals: each part of a section once, in reading order. Nothing is hidden without this script ----
if (!reduce && 'IntersectionObserver' in window) {
  const parts = document.querySelectorAll('h2, .how-known, .sheet, .slip, .ask__qs, .ask__out, .hand__pocket, .year__head li, .pocket, .shot, .trust__head p, .trust dl > div, .faq__list > div, .mail');
  const io = new IntersectionObserver((seen) => {
    seen.filter((x) => x.isIntersecting).forEach((x, i) => {
      x.target.style.setProperty('--wait', `${Math.min(i, 6) * 70}ms`);
      x.target.classList.add('is-here'); io.unobserve(x.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  parts.forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('arrive'); io.observe(el); } });
}

// ---- Early access: address the envelope, then open an email ----
(() => {
  const form = byId('start-form');
  const sync = () => {
    byId('mail-name').textContent = form.ws.value.trim() || 'Your workspace';
    byId('mail-kind').textContent = `${form.kind.value} papers`;
    byId('start').dataset.kind = form.kind.value;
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
