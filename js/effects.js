(function () {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement;

  const SDA = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: view()'));

  let reveals = [], parallaxEls = [];

  function bind() {
    document.querySelectorAll('[data-stagger]').forEach(group => {
      [...group.children].forEach((k, i) => k.style.setProperty('--d', (i * 0.07) + 's'));
    });
    reveals = [...document.querySelectorAll('[data-reveal], .clip-reveal, .sec-label')].map(el => {
      const d = el.getAttribute('data-reveal-delay');
      if (d) el.style.setProperty('--d', d);
      return el;
    });
    const close = document.getElementById('contact-title');
    for (const el of reveals) if (close && el !== close && el.closest('#contact') && !el.matches('.sec-label')) el.revealsWith = close;
    parallaxEls = [...document.querySelectorAll('[data-parallax]')];
  }

  function dueReveals(vh) {
    const due = [];
    for (let i = reveals.length - 1; i >= 0; i--) {
      if ((reveals[i].revealsWith || reveals[i]).getBoundingClientRect().top < vh * 0.92) due.push(i);
    }
    return due;
  }
  function showReveals(due) {
    for (const i of due) { reveals[i].classList.add('seen'); reveals.splice(i, 1); }
  }

  const nav = document.querySelector('.nav');
  const sections = [...document.querySelectorAll('section[id]')].map(s => s.id).filter(id => ['about', 'work', 'gallery', 'projects', 'contact'].includes(id));
  const navLinks = {};
  document.querySelectorAll('.nav-link[data-sec]').forEach(a => { navLinks[a.getAttribute('data-sec')] = a; });

  let ticking = false;
  let lastActive = 'home';
  function frame() {
    const y = scrollY;
    const vh = innerHeight;

    const drift = (!reduced && !SDA) ? parallaxEls.map(el => {
      const speed = parseFloat(el.getAttribute('data-parallax')) || 0.1;
      const rect = el.getBoundingClientRect();
      const center = rect.top + rect.height / 2 - vh / 2;
      return `translate3d(0, ${(-center * speed).toFixed(1)}px, 0)`;
    }) : null;

    const due = dueReveals(vh);

    let active = 'home', at = 'home';
    for (const id of sections) {
      const s = document.getElementById(id), top = s ? s.getBoundingClientRect().top : Infinity;
      if (top <= vh * 0.4) active = id;
      if (top <= vh * 0.62) at = id;
    }
    if (y < 80) active = 'home';

    if (nav) nav.classList.toggle('scrolled', y > 40);
    if (drift) drift.forEach((t, i) => { parallaxEls[i].style.transform = t; });
    showReveals(due);
    const mark = ([k, a]) => {
      const on = k === active;
      if (a.classList.contains('active') === on && a.hasAttribute('aria-current') === on) return;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    };
    Object.entries(navLinks).forEach(mark);

    if (active !== lastActive) {
      lastActive = active;
      if (window.__sceneFocus) window.__sceneFocus(active);
    }
    if (root.dataset.at !== at) root.dataset.at = at;
    ticking = false;
  }
  function onScroll() { if (ticking) return; ticking = true; requestAnimationFrame(frame); }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });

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

  let inited = false;
  function init() {
    if (inited) return;
    inited = true;
    bind();
    frame();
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
