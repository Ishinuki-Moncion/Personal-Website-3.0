/* Scroll engine + reveals + parallax + nav state + live Tokyo clock + counters.
   Reveals are driven by a rAF scroll handler reading getBoundingClientRect —
   robust inside scaled/preview iframes where IntersectionObserver misbehaves.
   Exposes window.scramble() for text decrypt used by hero & locale swap. */
(function () {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* v3.3e — scroll-driven animations (M6): when the engine has SDA, CSS owns the
     parallax + progress transforms (site.css @supports block) and this file's
     per-frame writes stand down. ONE boot-time check, mirrored exactly by
     @supports (animation-timeline: view()) — the two sides never double-drive.
     View reveals do NOT migrate: fire-once (.seen + splice below) is
     unexpressible in bidirectional SDA — checkReveals stays the only reveal
     driver on every engine (ruling of record, v3.3 spec §3.5). */
  const SDA = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: view()'));

  /* Motion L3 — boxed state-word on section lock: one word in a box snaps in, then
     holds/fades at the lower field. Transient (attaches to the one thing that changed),
     reduced-gated, and skips 'home' so the hero cue is never covered. */
  const stateFlashEl = document.querySelector('.state-flash');
  function flashState(id) {
    if (reduced || !stateFlashEl || id === 'home') return;
    stateFlashEl.textContent = id.charAt(0).toUpperCase() + id.slice(1);   // a section's id, or a level's name
    stateFlashEl.classList.remove('show');
    void stateFlashEl.offsetWidth;                 // reflow → restart the snap-in
    stateFlashEl.classList.add('show');
  }
  /* The scene (Night over Tokyo, step 2; the only one since the older scene was removed) sets window.__sceneOwnsStateWord and names the
     LEVEL (Orbit, Japan, Tokyo) through this same word when its view arrives, once per arrival; the section
     change below then leaves the word alone. Where it is not set (no scene), the word is the section's. */
  window.__flashState = flashState;
  const GLYPHS = 'ｱｲｳｴｵｶｷｸ01<>/\\#$%日本開発ABCDEF';

  /* ---- text scramble / decrypt ----
     Token guard: each call stamps the element so a newer call on the same node
     cancels the older loop instead of racing it (which could otherwise blank the
     text). A hard wall-clock cap guarantees the element settles to `text`. */
  window.scramble = function (el, text, opts) {
    opts = opts || {};
    const dur = opts.duration || 700;
    if (reduced) { el.textContent = text; return Promise.resolve(); }
    const token = (el.__scrToken = (el.__scrToken || 0) + 1);
    const chars = text.split('');
    const start = performance.now();
    const settle = chars.map(() => 0.2 + Math.random() * 0.8);
    return new Promise(resolve => {
      function done() { el.textContent = text; resolve(); }
      function tick(now) {
        if (el.__scrToken !== token) { resolve(); return; }   // superseded
        const p = Math.min(1, (now - start) / dur);
        let out = '';
        for (let i = 0; i < chars.length; i++) {
          if (chars[i] === ' ') { out += ' '; continue; }
          out += p >= settle[i] ? chars[i] : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
        el.textContent = out;
        if (p < 1) requestAnimationFrame(tick);
        else done();
      }
      requestAnimationFrame(tick);
      // safety: if rAF stalls, settle by wall clock anyway
      setTimeout(() => { if (el.__scrToken === token && el.textContent !== text) done(); }, dur + 400);
    });
  };

  /* ---- collect animated elements ---- */
  let reveals = [], counters = [], parallaxEls = [];

  /* v3.2k — one-shot coordinate decrypt (spec 3.6, "hero coordinates only"):
     the site's signature Tokyo coordinate readout (contact footer .coord)
     resolves once, on first reveal. Real text ships in the HTML — noscript and
     print stay truthful; scramble supplies the placeholder frames itself.
     One element only (no signal storm); no idle loop; reduced-motion takes
     scramble's instant path. */
  let coordEl = document.querySelector('.footer .coord');

  function bind() {
    document.querySelectorAll('[data-stagger]').forEach(group => {
      [...group.children].forEach((k, i) => k.style.setProperty('--d', (i * 0.07) + 's'));
    });
    reveals = [...document.querySelectorAll('[data-reveal], .clip-reveal, .sec-label')].map(el => {
      const d = el.getAttribute('data-reveal-delay');
      if (d) el.style.setProperty('--d', d);
      return el;
    });
    /* the last section comes whole (2026-12-25): where the menu lands on Contact, its buttons often stood in the window just under the line below and
       stayed unseen until the next scroll. What follows its heading comes with the heading, each part after its own delay. */
    const close = document.getElementById('contact-title');
    for (const el of reveals) if (close && el !== close && el.closest('#contact') && !el.matches('.sec-label')) el.revealsWith = close;
    counters = [...document.querySelectorAll('[data-count]')];
    parallaxEls = [...document.querySelectorAll('[data-parallax]')];
  }

  function runCounter(el) {
    const target = parseFloat(el.getAttribute('data-count'));
    const suffix = el.getAttribute('data-suffix') || '';
    if (reduced) { el.textContent = target + suffix; return; }
    const dur = 1400, start = performance.now();
    (function tick(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    })(performance.now());
  }

  /* P11 (inspection 2026-11-29): reads, then writes. Adding `seen` or starting a counter between two rect reads made
     the engine lay the page out again for the next read; the reads now all happen first (dueReveals), the writes
     after (showReveals). Indices are collected in descending order, so the splices stay valid. */
  function dueReveals(vh) {
    const due = { reveals: [], counters: [], coord: false };
    for (let i = reveals.length - 1; i >= 0; i--) {
      if ((reveals[i].revealsWith || reveals[i]).getBoundingClientRect().top < vh * 0.92) due.reveals.push(i);
    }
    for (let i = counters.length - 1; i >= 0; i--) {
      if (counters[i].getBoundingClientRect().top < vh * 0.85) due.counters.push(i);
    }
    due.coord = !!coordEl && coordEl.getBoundingClientRect().top < vh * 0.92;
    return due;
  }
  function showReveals(due) {
    for (const i of due.reveals) { reveals[i].classList.add('seen'); reveals.splice(i, 1); }
    for (const i of due.counters) { const el = counters[i]; counters.splice(i, 1); runCounter(el); }
    if (due.coord && coordEl) {
      const el = coordEl; coordEl = null;             // one-shot, never re-arms
      window.scramble(el, el.textContent, { duration: 900 });
    }
  }

  /* ---- nav + progress + section HUD + parallax ---- */
  const nav = document.querySelector('.nav');
  const progress = document.querySelector('.scroll-progress');
  /* in their order on the page (2026-12-18: a fixed list in the old order lit the wrong nav link once the order changed) */
  const sections = [...document.querySelectorAll('section[id]')].map(s => s.id).filter(id => ['about', 'work', 'gallery', 'projects', 'contact'].includes(id));
  const hudLinks = {}, navLinks = {};
  document.querySelectorAll('.scroll-hud a').forEach(a => { hudLinks[a.getAttribute('data-sec')] = a; });
  document.querySelectorAll('.nav-link[data-sec]').forEach(a => { navLinks[a.getAttribute('data-sec')] = a; });

  let ticking = false;
  let lastActive = 'home';
  function frame() {
    /* ---- reads (P11: every rect is read before anything is written) ---- */
    const y = scrollY;
    const vh = innerHeight;
    const max = Math.max(1, document.body.scrollHeight - vh);

    const drift = (!reduced && !SDA) ? parallaxEls.map(el => {
      const speed = parseFloat(el.getAttribute('data-parallax')) || 0.1;
      const rect = el.getBoundingClientRect();
      const center = rect.top + rect.height / 2 - vh / 2;
      return `translate3d(0, ${(-center * speed).toFixed(1)}px, 0)`;
    }) : null;

    const due = dueReveals(vh);

    let active = 'home';
    for (const id of sections) {
      const s = document.getElementById(id);
      if (s && s.getBoundingClientRect().top <= vh * 0.4) active = id;
    }
    if (y < 80) active = 'home';

    /* ---- writes ---- */
    /* P11: where scroll timelines are missing the bar is scaled, as the stylesheet's scroll timeline does (full
       width, origin at the left: css/site.css .scroll-progress), not resized: no layout per scroll frame */
    if (progress && !SDA) progress.style.transform = `scaleX(${y / max})`;
    if (nav) nav.classList.toggle('scrolled', y > 40);
    if (drift) drift.forEach((t, i) => { parallaxEls[i].style.transform = t; });
    showReveals(due);
    /* P14 (inspection 2026-11-29): the current section is said as well as shown: aria-current with the class, in the
       same step (written only when it changes, not every scroll frame) */
    const mark = ([k, a]) => {
      const on = k === active;
      if (a.classList.contains('active') === on && a.hasAttribute('aria-current') === on) return;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    };
    Object.entries(hudLinks).forEach(mark);
    Object.entries(navLinks).forEach(mark);

    // entering a new section refocuses the scene story + flashes the state-word.
    // v3.1 (one signal per section change): the amber __scenePing ring-flash was
    // retired from this handler; v3.2d deleted the dead ping machinery outright
    // (zero callers since v31c — the reserved "deck/reboot use" never landed).
    if (active !== lastActive) {
      lastActive = active;
      if (window.__sceneFocus) window.__sceneFocus(active);
      if (!window.__sceneOwnsStateWord) flashState(active);
    }
    ticking = false;
  }
  function onScroll() { if (ticking) return; ticking = true; requestAnimationFrame(frame); }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });

  /* ---- live Tokyo clock ----
     Intl.DateTimeFormat instead of the old new Date(toLocaleString()) round
     trip, which is implementation-defined off V8 (can yield Invalid Date).
     Skips work while the tab is hidden — the readout is invisible anyway. */
  const clockEls = [...document.querySelectorAll('[data-clock]')];
  const clockFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  });
  function tickClock() {
    if (!clockEls.length || document.hidden) return;
    const txt = `JST ${clockFmt.format(new Date())}`;
    clockEls.forEach(el => { el.textContent = txt; });
  }
  setInterval(tickClock, 1000); tickClock();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tickClock(); });

  /* ---- init ---- */
  let inited = false;
  function init() {
    if (inited) return;
    inited = true;
    bind();
    frame();          // initial pass — reveals anything already in view
    requestAnimationFrame(frame);
  }
  window.__effectsInit = init;

  if (document.body.hasAttribute('data-booting')) {
    document.addEventListener('boot:done', init, { once: true });
    const poll = setInterval(() => {
      if (!document.body.hasAttribute('data-booting')) { clearInterval(poll); init(); }
    }, 120);
  } else {
    init();
  }
})();
