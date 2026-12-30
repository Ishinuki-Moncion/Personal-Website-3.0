(function () {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  try { if (!reduced && sessionStorage.getItem('scene.motion') === 'paused') document.documentElement.dataset.motion = 'paused'; } catch {  }

  try { localStorage.removeItem('daikie-lang'); } catch (e) {}
  const langLinks = $$('a[data-lang-to]');
  const LANG_SECTIONS = [...document.querySelectorAll('section[id]')].map(s => s.id).filter(id => ['about', 'work', 'gallery', 'projects', 'contact'].includes(id));
  let langPlace = null;
  function readingSection() {
    if (scrollY < 80) return 'home';
    let active = 'home';
    for (const id of LANG_SECTIONS) {
      const s = document.getElementById(id);
      if (s && s.getBoundingClientRect().top <= innerHeight * 0.4) active = id;
    }
    return active;
  }
  function placeLangLinks() {
    const id = readingSection();
    if (id === langPlace) return;
    langPlace = id;
    langLinks.forEach(a => {
      const base = a.getAttribute('href').split('#')[0];
      a.setAttribute('href', id === 'home' ? base : `${base}#${id}`);
    });
  }
  let langTick = false;
  function onLangScroll() {
    if (langTick) return;
    langTick = true;
    requestAnimationFrame(() => { langTick = false; placeLangLinks(); });
  }
  if (langLinks.length) {
    addEventListener('scroll', onLangScroll, { passive: true });
    addEventListener('resize', onLangScroll, { passive: true });
    langLinks.forEach(a => {
      a.addEventListener('pointerdown', placeLangLinks);
      a.addEventListener('focus', placeLangLinks);
      a.addEventListener('click', placeLangLinks);
    });
    placeLangLinks();
  }

  const lb = $('.lightbox');
  const lbImg = $('.lb-img');
  const lbPos = $('.lb-pos');
  const lbId = $('.lb-id');
  const lbExif = $('.lb-exif');
  const lbPlace = $('.lb-place');
  const strip = $('.lb-strip');
  const shots = $$('.shot');
  const sources = shots.map(s => s.getAttribute('data-src'));
  let lbIndex = 0;

  function buildStrip() {
    if (!strip) return;
    sources.forEach((src, i) => {
      const t = document.createElement('button');
      t.className = 'lb-thumb';
      t.dataset.bg = src.replace('images/', 'images/thumbs/');
      t.setAttribute('aria-label', 'Show photograph ' + (i + 1));
      t.addEventListener('click', () => show(i));
      strip.appendChild(t);
    });
  }
  buildStrip();
  const thumbs = strip ? [...strip.children] : [];
  let stripFilled = false;
  function fitStrip() {
    if (!lb || !thumbs.length) return;
    lb.removeAttribute('data-nostrip');
    if (innerHeight < 480 || thumbs[0].getBoundingClientRect().bottom > innerHeight - 12) lb.setAttribute('data-nostrip', '');
  }
  addEventListener('resize', () => { if (lb && lb.classList.contains('open')) requestAnimationFrame(fitStrip); }, { passive: true });
  function fillStrip() {
    if (stripFilled) return;
    stripFilled = true;
    thumbs.forEach(t => { if (t.dataset.bg) t.style.backgroundImage = `url("${t.dataset.bg}")`; });
    try { document.fonts.load("400 1em 'Zen Kaku Gothic New'", '\u30b3\u30c7'); } catch {  }
  }

  shots.forEach((s, i) => {
    const t = s.getAttribute('data-title');
    s.setAttribute('aria-label', 'View photograph ' + (i + 1) + (t ? ' — ' + t : '') + ' full screen');
  });
  const upgradeTile = s => {
    const m = s.querySelector('.media'), src = s.getAttribute('data-src');
    if (!m || !src) return;
    const tile = src.replace('images/', 'images/tiles/'), img = m.querySelector('img'), wide = s.getAttribute('data-wide-src');
    if (img && wide) { img.onerror = () => { img.onerror = null; img.src = src; }; img.loading = 'eager'; img.src = wide; img.removeAttribute('srcset'); }
    else if (img) { img.loading = 'eager'; img.src = tile; } else m.style.backgroundImage = `url("${tile}")`;
  };
  const pendingTiles = [...shots, ...$$('[data-bg-src]')];
  function checkTiles() {
    for (let i = pendingTiles.length - 1; i >= 0; i--) {
      const el = pendingTiles[i], bg = el.getAttribute('data-bg-src');
      const r = el.getBoundingClientRect(), ahead = bg || el.hasAttribute('data-wide-src') ? innerHeight : 400;
      if (r.top < innerHeight + ahead && r.bottom > -ahead) {
        if (bg) el.style.backgroundImage = `url("${bg}")`; else upgradeTile(el);
        pendingTiles.splice(i, 1);
      }
    }
  }
  let tileTick = false;
  function onTileScroll() {
    if (tileTick || !pendingTiles.length) return;
    tileTick = true;
    requestAnimationFrame(() => { tileTick = false; checkTiles(); });
  }
  addEventListener('scroll', onTileScroll, { passive: true });
  addEventListener('resize', onTileScroll, { passive: true });
  checkTiles();

  if (matchMedia('(pointer: coarse)').matches && shots.length) {
    let litShot = null, litTick = false;
    function checkLit() {
      const mid = innerHeight / 2;
      let best = null, bestD = Infinity;
      for (const s of shots) {
        const r = s.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) continue;
        const d = Math.abs(r.top + r.height / 2 - mid);
        if (d < bestD) { bestD = d; best = s; }
      }
      if (best !== litShot) {
        if (litShot) litShot.classList.remove('lit');
        litShot = best;
        if (litShot) litShot.classList.add('lit');
      }
    }
    function onLitScroll() {
      if (litTick) return;
      litTick = true;
      requestAnimationFrame(() => { litTick = false; checkLit(); });
    }
    addEventListener('scroll', onLitScroll, { passive: true });
    addEventListener('resize', onLitScroll, { passive: true });
    checkLit();
  }

  function sizeLbImgFor(index) {
    if (!lbImg) return;
    const shot = shots[(index + shots.length) % shots.length];
    const naturalW = shot && shot.dataset.w;
    const naturalH = shot && shot.dataset.h;
    if (naturalW && naturalH) {
      lbImg.setAttribute('width', naturalW);
      lbImg.setAttribute('height', naturalH);
      lbImg.style.setProperty('--w', naturalW); lbImg.style.setProperty('--h', naturalH);
    } else {
      lbImg.removeAttribute('width');
      lbImg.removeAttribute('height');
      lbImg.style.removeProperty('--w'); lbImg.style.removeProperty('--h');
    }
  }

  let lbSwapTimer = 0;
  let lbSwapToken = 0;
  function cancelLbSwap() {
    clearTimeout(lbSwapTimer);
    lbSwapTimer = 0;
    lbSwapToken++;
  }
  function show(i) {
    fillStrip();
    lbIndex = (i + sources.length) % sources.length;
    if (lbImg) {
      cancelLbSwap();
      const token = lbSwapToken;
      lbImg.classList.add('swapping');
      lbSwapTimer = setTimeout(() => {
        lbSwapTimer = 0;
        if (token !== lbSwapToken) return;
        sizeLbImgFor(lbIndex);
        lbImg.src = sources[lbIndex];
        const t = shots[lbIndex] && shots[lbIndex].getAttribute('data-title');
        lbImg.alt = (t ? t + ' — ' : '') + 'gallery photograph ' + (lbIndex + 1) + ' of ' + sources.length;
        const fadeIn = () => { if (token === lbSwapToken) lbImg.classList.remove('swapping'); };
        const ready = typeof lbImg.decode === 'function' ? lbImg.decode() : Promise.resolve();
        ready.then(fadeIn, fadeIn);
      }, 180);
    }
    if (lbPos) lbPos.textContent = String(lbIndex + 1).padStart(2, '0') + '/' + String(sources.length).padStart(2, '0');
    if (lbId) lbId.textContent = 'Photograph ' + (lbIndex + 1);
    if (lbPlace) { const two = ((shots[lbIndex] && shots[lbIndex].dataset.title) || '').split(/\s*\/\/\s*|,\s*(?=[\u3040-\u9fff])/); lbPlace.textContent = (two[document.documentElement.lang === 'ja' ? 1 : 0] || two[0]).trim(); }
    if (lbExif) {
      const meta = (shots[lbIndex] && shots[lbIndex].dataset.meta) || '';
      lbExif.textContent = meta;
      lbExif.hidden = !meta;
    }
    thumbs.forEach((t, k) => t.classList.toggle('active', k === lbIndex));
    const active = thumbs[lbIndex];
    if (active && active.scrollIntoView) {  }
    if (active && strip) strip.scrollLeft = active.offsetLeft - strip.clientWidth / 2 + active.clientWidth / 2;
  }
  let lbReturnFocus = null;
  let lbOpenPending = false;
  let lbOpenRequest = 0;
  const LB_TRANSITION_DEADLINE_MS = 500;
  function focusWhenFocusable(el, tries = 10) {
    if (!el) return;
    el.focus();
    if (document.activeElement !== el && tries > 0) setTimeout(() => focusWhenFocusable(el, tries - 1), 80);
  }
  const overlayInertState = new Map();
  let overlayInertOwner = null;
  function setOverlaySiblingsInert(container, open) {
    if (open) {
      if (overlayInertOwner) return;
      overlayInertOwner = container;
    } else {
      if (overlayInertOwner !== container) return;
      overlayInertOwner = null;
    }
    [...document.body.children].forEach(el => {
      if (el === container || el.tagName === 'SCRIPT' || el.tagName === 'TEMPLATE') return;
      if (open) {
        overlayInertState.set(el, el.inert);
        el.inert = true;
      } else if (overlayInertState.has(el)) {
        el.inert = overlayInertState.get(el);
        overlayInertState.delete(el);
      }
    });
  }
  function openLb(i, returnTarget, from) {
    if (!lb) return;
    const request = ++lbOpenRequest;
    lbOpenPending = true;
    lbReturnFocus = returnTarget || document.activeElement;
    setOverlaySiblingsInert(lb, true);
    const openNow = () => {
      if (!lbOpenPending || request !== lbOpenRequest) return false;
      lbOpenPending = false;
      show(i);
      lb.inert = false;
      fitStrip();
      lb.classList.add('open');
      lb.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      focusWhenFocusable($('.lb-close'));
      return true;
    };
    const srcTile = shots[(i + shots.length) % shots.length];
    const media = from || (srcTile && srcTile.querySelector('.media'));
    if (!reduced && typeof document.startViewTransition === 'function' && media && lbImg) {
      let vt = null;
      const abandonMorph = () => {
        if (!lbOpenPending || request !== lbOpenRequest) return;
        media.style.viewTransitionName = '';
        if (vt) { try { vt.skipTransition(); } catch {  } }
        openNow();
      };
      setTimeout(abandonMorph, 250 + LB_TRANSITION_DEADLINE_MS);
      const pre = new Image();
      pre.src = sources[(i + sources.length) % sources.length];
      Promise.race([pre.decode().catch(() => {}), new Promise(r => setTimeout(r, 250))]).then(() => {
        if (!lbOpenPending || request !== lbOpenRequest) return;
        media.style.viewTransitionName = 'lb-photo';
        const update = () => {
          if (!lbOpenPending || request !== lbOpenRequest) {
            media.style.viewTransitionName = '';
            return;
          }
          media.style.viewTransitionName = '';
          lbImg.style.viewTransitionName = 'lb-photo';
          openNow();
          sizeLbImgFor(i);
          lbImg.src = pre.src;
          lbImg.classList.remove('swapping');
        };
        try {
          vt = document.startViewTransition(update);
        } catch {
          vt = null;
        }
        if (!vt || !vt.finished || !vt.ready) {
          if (vt) Promise.resolve(vt.ready).catch(() => {});
          abandonMorph();
          return;
        }
        vt.finished.finally(() => { lbImg.style.viewTransitionName = ''; });
        vt.ready.catch(() => {});
      });
    } else {
      openNow();
    }
  }
  function closeLb() {
    if (!lb) return;
    lbOpenPending = false;
    lbOpenRequest++;
    cancelLbSwap();
    lb.classList.remove('open');
    lb.setAttribute('aria-hidden', 'true');
    lb.inert = true;
    document.body.style.overflow = '';
    setOverlaySiblingsInert(lb, false);
    if (lbReturnFocus && lbReturnFocus.focus) lbReturnFocus.focus();
    lbReturnFocus = null;
    dispatchEvent(new CustomEvent('gallery:closed'));
  }
  addEventListener('gallery:open', e => { const d = e.detail || {}; openLb(d.index, d.from, d.media); });

  const HALO_GATE = false;
  if (HALO_GATE && lbImg) {
    const av = document.createElement('canvas'); av.width = av.height = 1;
    const avx = av.getContext('2d', { willReadFrequently: true });
    lbImg.addEventListener('load', () => {
      try {
        avx.drawImage(lbImg, 0, 0, 1, 1);
        const d = avx.getImageData(0, 0, 1, 1).data;
        lbImg.style.boxShadow =
          '0 0 60px rgba(0,0,0,0.7), 0 0 110px 8px rgba(' + d[0] + ',' + d[1] + ',' + d[2] + ',0.20)';
      } catch (e) {  }
    });
  }

  const RAIL_GATE = false;
  if (RAIL_GATE) document.body.classList.add('proj-rail');

  shots.forEach((s, i) => s.addEventListener('click', () => openLb(i, s)));
  $('.lb-close') && $('.lb-close').addEventListener('click', closeLb);
  $('.lb-prev') && $('.lb-prev').addEventListener('click', () => show(lbIndex - 1));
  $('.lb-next') && $('.lb-next').addEventListener('click', () => show(lbIndex + 1));
  const isLbBackdrop = el => el === lb || (el && el.classList && el.classList.contains('lb-stage'));
  let lbPressOnBackdrop = false;
  lb && lb.addEventListener('pointerdown', e => { lbPressOnBackdrop = isLbBackdrop(e.target); });
  lb && lb.addEventListener('click', e => {
    const pressedHere = lbPressOnBackdrop;
    lbPressOnBackdrop = false;
    if (pressedHere && isLbBackdrop(e.target)) closeLb();
  });
  function trapTab(container, e) {
    const f = [...container.querySelectorAll('button, a[href]')].filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  addEventListener('keydown', e => {
    if (!lb || (!lb.classList.contains('open') && !lbOpenPending)) return;
    if (e.key === 'Escape') closeLb();
    else if (e.key === 'ArrowLeft') show(lbIndex - 1);
    else if (e.key === 'ArrowRight') show(lbIndex + 1);
    else if (e.key === 'Tab') trapTab(lb, e);
  });

  const lbStage = $('.lb-stage');
  let touchX = 0;
  lbStage && lbStage.addEventListener('touchstart', e => { touchX = e.changedTouches[0].clientX; }, { passive: true });
  lbStage && lbStage.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 45) show(lbIndex + (dx < 0 ? 1 : -1));
  }, { passive: true });

  const burger = $('.nav-burger');
  const mmenu = $('#mobileMenu');
  let menuReturnFocus = null;
  function setMenu(open) {
    document.body.classList.toggle('menu-open', open);
    if (burger) burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (mmenu) {
      mmenu.inert = !open;
      mmenu.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
    if (burger) burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) {
      menuReturnFocus = burger || document.activeElement;
      setOverlaySiblingsInert(mmenu, true);
      focusWhenFocusable($('.mm-close'));
    } else {
      setOverlaySiblingsInert(mmenu, false);
      if (menuReturnFocus && menuReturnFocus.focus) menuReturnFocus.focus();
      menuReturnFocus = null;
    }
  }
  burger && burger.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  $('.mm-close') && $('.mm-close').addEventListener('click', () => setMenu(false));
  $$('.mm-links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => {
    if (!document.body.classList.contains('menu-open')) return;
    if (e.key === 'Escape') setMenu(false);
    else if (e.key === 'Tab' && mmenu) trapTab(mmenu, e);
  });

  const sigRow = $('.signal-row');
  if (sigRow) {
    const addr = String.fromCharCode(105, 115, 104, 105, 110, 117, 107, 105, 100, 97, 105, 107, 105, 101, 64, 105, 99, 108, 111, 117, 100, 46, 99, 111, 109);
    const addrOut = sigRow.querySelector('[data-addr]');
    const copyStatus = sigRow.querySelector('[data-copy-status]');
    if (addrOut) addrOut.textContent = addr;
    let sigTimer = null;
    const copied = () => {
      sigRow.classList.add('copied');
      dispatchEvent(new CustomEvent('address:copied'));
      if (copyStatus) copyStatus.textContent = 'Email address copied';
      clearTimeout(sigTimer);
      sigTimer = setTimeout(() => {
        sigRow.classList.remove('copied');
        if (copyStatus) copyStatus.textContent = '';
      }, 1600);
    };
    const fallbackCopy = returnFocus => {
      const ta = document.createElement('textarea');
      ta.value = addr; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { if (document.execCommand('copy')) copied(); } catch (e) {}
      document.body.removeChild(ta);
      if (returnFocus && returnFocus.focus) returnFocus.focus();
    };
    sigRow.addEventListener('click', () => {
      const returnFocus = document.activeElement;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).then(copied, () => fallbackCopy(returnFocus));
      } else fallbackCopy(returnFocus);
    });
  }
})();
