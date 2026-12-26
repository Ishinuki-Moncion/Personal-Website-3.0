/* Orchestration: hero entrance variants, typewriter, gallery lightbox,
   language links between / and /ja/, HUD control deck. */
(function () {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  /* ---------------- THE PAUSE CONTROL'S PAGE SIDE ----------------
     html[data-motion="paused"] holds the page's own loops (css/site.css), the name's glitch below and the ads
     (js/own-ads.mjs). The scene sets it with its control (js/scene/next.mjs). Here: a tab that was paused starts
     paused, before the scene is there; and when there is NO scene (no WebGL, a module that failed) the control is
     shown and worked from here, since the loops and the ads still move by themselves. */
  const MOTION_KEY = 'scene.motion';
  const rootEl = document.documentElement;
  const motionHeld = () => rootEl.dataset.motion === 'paused';
  /* (not under the reduced-motion setting: it already holds every loop, and the ads then show their finished stills) */
  try { if (!reduced && sessionStorage.getItem(MOTION_KEY) === 'paused') rootEl.dataset.motion = 'paused'; } catch { /* nothing kept */ }
  document.addEventListener('scene:ready', event => {
    const btn = $('.motion-toggle');
    if (!btn || (event.detail && event.detail.ok)) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      btn.hidden = mq.matches;   // with the setting on nothing here moves by itself: nothing to pause
      btn.setAttribute('aria-pressed', motionHeld() ? 'true' : 'false');
      btn.dataset.cursor = motionHeld() ? 'play' : 'pause';
    };
    btn.addEventListener('click', () => {
      const on = !motionHeld();
      if (on) rootEl.dataset.motion = 'paused'; else delete rootEl.dataset.motion;
      try { sessionStorage.setItem(MOTION_KEY, on ? 'paused' : 'play'); } catch { /* it still holds for this page */ }
      document.dispatchEvent(new CustomEvent('motion:change', { detail: { paused: on } }));
      sync();
    });
    if (mq.addEventListener) mq.addEventListener('change', sync);
    sync();
  }, { once: true });

  /* ---------------- HERO ENTRANCE ---------------- */
  const hero = $('.hero');
  const titleLines = $$('.hero h1 .line');
  let heroVariant = 'decrypt';
  try { heroVariant = localStorage.getItem('daikie-hero') || 'decrypt'; } catch (e) {}

  function clearLineStyles(line) {
    endNameScramble(line);
    line.classList.remove('glitch', 'fire', 'scramble-on');
    line.style.cssText = '';
    line.removeAttribute('data-text');
  }

  /* S1 (audit 2.1, 2026-11-29): the name's decrypt scrambles IN PLACE. It used to
     blank each line and then type it through window.scramble, whose glyph set
     held full-width kanji and half-width katakana: the system's Japanese face drew
     them about twice as wide as the letters they stood for, and the scrambled name
     ran up to 442 px into the Earth (past the screen edge on a phone).
     Now the served letters stay in the layout the whole time (only their paint is
     handed to an overlay), so the line's box never changes; the overlay draws one
     glyph per letter at that letter's own position, chosen from a Latin and digit
     set and only from glyphs no wider than the letter they stand in for. A line
     whose turn has not come yet stays readable: nothing is ever blanked. */
  const NAME_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const glyphCanvas = document.createElement('canvas').getContext('2d');
  function narrowGlyphs(font, letter) {
    if (!glyphCanvas) return [letter];
    glyphCanvas.font = font;
    const limit = glyphCanvas.measureText(letter).width + 0.01;
    const fit = [...NAME_GLYPHS].filter(g => glyphCanvas.measureText(g).width <= limit);
    /* of those, the ones close to the letter's own width keep the line's weight (a wide letter stood in for by
       i, l and j reads as a row of stems with gaps); a narrow letter has few, so it falls back to all that fit */
    const snug = fit.filter(g => glyphCanvas.measureText(g).width >= limit * 0.62);
    if (snug.length >= 4) return snug;
    return fit.length ? fit : [letter];
  }
  function endNameScramble(line) {
    line.__nameToken = (line.__nameToken || 0) + 1;
    const overlay = line.querySelector(':scope > .name-scr');
    if (overlay) overlay.remove();
    line.classList.remove('name-live');
  }
  function scrambleNameInPlace(line, duration) {
    const text = line.dataset.line;
    endNameScramble(line);
    const token = line.__nameToken;
    if (line.textContent !== text) line.textContent = text;
    const cs = getComputedStyle(line);
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    /* Measure in the face that will paint: a fallback's widths would choose the wrong glyphs. Bounded, so a slow
       font never holds the entrance; the served letters are readable meanwhile. */
    const fontReady = document.fonts && document.fonts.load
      ? Promise.race([document.fonts.load(font, text).catch(() => {}), new Promise(r => setTimeout(r, 300))])
      : Promise.resolve();
    return fontReady.then(() => new Promise(resolve => {
      if (line.__nameToken !== token) { resolve(); return; }
      const node = line.firstChild;
      if (!node || node.nodeType !== 3) { resolve(); return; }
      const box = line.getBoundingClientRect();
      const range = document.createRange();
      const overlay = document.createElement('span');
      overlay.className = 'name-scr';
      overlay.setAttribute('aria-hidden', 'true');
      const cells = [...text].map((ch, i) => {
        range.setStart(node, i); range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        const cell = document.createElement('span');
        cell.style.left = `${(r.left - box.left).toFixed(2)}px`;
        cell.style.top = `${(r.top - box.top).toFixed(2)}px`;
        cell.style.width = `${r.width.toFixed(2)}px`;
        cell.style.height = cell.style.lineHeight = `${r.height.toFixed(2)}px`;
        cell.textContent = ch;
        overlay.appendChild(cell);
        return { cell, ch, pool: /\s/.test(ch) ? [ch] : narrowGlyphs(font, ch), settle: 0.2 + Math.random() * 0.8 };
      });
      line.appendChild(overlay);
      line.classList.add('name-live');
      const start = performance.now();
      const finish = () => { if (line.__nameToken === token) endNameScramble(line); resolve(); };
      const tick = now => {
        if (line.__nameToken !== token) { resolve(); return; }
        const p = Math.min(1, (now - start) / duration);
        for (const c of cells) {
          c.cell.textContent = p >= c.settle ? c.ch : c.pool[Math.floor(Math.random() * c.pool.length)];
        }
        if (p < 1) requestAnimationFrame(tick); else finish();
      };
      requestAnimationFrame(tick);
      /* the same wall-clock cap window.scramble keeps: a stalled frame loop still ends on the served name */
      setTimeout(finish, duration + 400);
      /* a resize moves the letters under a fixed overlay: settle at once rather than draw in the wrong place */
      addEventListener('resize', finish, { once: true });
    }));
  }

  /* v3.3d — WAAPI sequencer (M5). Every entrance beat is a tracked Animation on
     the document timeline: runHero() cancels the whole set before re-running, so
     interruption safety is STRUCTURAL (real cancel/finish/fill lifecycle) and the
     old wall-clock settle sweep is retired. End states are owned by the animation
     lifecycle — backwards fill through the delay, the elements' natural styles
     after finish — never by inline styles. Beats are the pre-M5 constants, named
     in one place. */
  const EASE_OUT_CB = 'cubic-bezier(0.16, 1, 0.3, 1)';  // = --ease-out (site.css:43)
  const EASE_IO_CB = 'cubic-bezier(0.65, 0, 0.35, 1)';  // = --ease-io  (site.css:44)
  const HERO_BEATS = {
    decryptLineMs: 230,                    // was setTimeout(li * 230)
    staggerLineMs: 280, staggerChMs: 45,   // was transitionDelay li*0.28s + ci*0.045s
    chromaticWipeMs: 180,                  // was transitionDelay li*0.18s
    chromaticFireStepMs: 200, chromaticFireBaseMs: 560, chromaticFireHoldMs: 1100
  };
  let anims = [];
  /* seq(): a zero-duration marker Animation whose finished promise fires a beat.
     Cancellable like any Animation; cancel() REJECTS finished, so the rejection
     handler swallows it by design — torture runs must stay console-clean. */
  function seq(delayMs, fn) {
    const a = document.body.animate([], { delay: delayMs, duration: 0 });
    a.finished.then(fn, () => {});
    anims.push(a);
    return a;
  }

  function runDecrypt() {
    titleLines.forEach((line, li) => {
      clearLineStyles(line);
      /* P4 (inspection 2026-11-29): always, not only when the text differs. Rise leaves one span per letter whose
         text still equals data-line, so the old check kept the spans and the scramble, which needs a text node
         first, quit at once: Decrypt after Rise did nothing. */
      line.textContent = line.dataset.line;
      seq(li * HERO_BEATS.decryptLineMs, () => {
        line.classList.add('scramble-on');
        scrambleNameInPlace(line, 950).then(() => line.classList.remove('scramble-on'));
      });
    });
  }

  function runStagger() {
    titleLines.forEach((line, li) => {
      clearLineStyles(line); line.innerHTML = '';
      [...line.dataset.line].forEach((c, ci) => {
        const s = document.createElement('span');
        s.className = 'ch'; s.textContent = c;
        line.appendChild(s);
        /* ONE Animation per char carrying BOTH pre-M5 curves via property-
           specific keyframes: opacity finishes at offset 550/800 = 0.6875
           (= the old .55s track inside the .8s transform track), both easing
           --ease-out. fill:'backwards' hides the char through its delay; on
           finish the effect ceases and the char's NATURAL state (opacity 1,
           transform none — byte-identical to the pre-M5 settled computed
           style; a fill-held 'none' would serialize as the identity matrix)
           takes over — zero inline styles, no double-rAF kick. */
        anims.push(s.animate([
          { offset: 0, easing: EASE_OUT_CB, opacity: 0,
            transform: 'translateY(0.6em) rotateX(-55deg)', transformOrigin: 'bottom' },
          { offset: 0.6875, opacity: 1 },
          { offset: 1, transform: 'none', transformOrigin: 'bottom' }
        ], { duration: 800, delay: li * HERO_BEATS.staggerLineMs + ci * HERO_BEATS.staggerChMs, fill: 'backwards' }));
      });
    });
  }

  function runChromatic() {
    titleLines.forEach((line, li) => {
      clearLineStyles(line);
      line.textContent = line.dataset.line;
      line.setAttribute('data-text', line.dataset.line);
      line.classList.add('glitch');
      /* Wipe fills BACKWARDS only: while it runs the line clips exactly as the
         pre-M5 inline transition did; on finish the clip ceases to apply, so
         computed clip-path returns to 'none' — the state the retired settle
         sweep used to restore by hand. */
      anims.push(line.animate(
        [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
        { duration: 850, delay: li * HERO_BEATS.chromaticWipeMs, easing: EASE_IO_CB, fill: 'backwards' }
      ));
      /* fire beat rides marker Animations at the pre-M5 offsets (li*200+560 on,
         +1100 off) — same wall-clock beats, now cancellable. */
      seq(li * HERO_BEATS.chromaticFireStepMs + HERO_BEATS.chromaticFireBaseMs, () => {
        line.classList.add('fire');
        seq(HERO_BEATS.chromaticFireHoldMs, () => line.classList.remove('fire'));
      });
    });
  }

  /* 2026-12-23: the sentence under the name is the page's own text, there from the first paint; nothing types it. The
     name's entrance belongs to an arrival: on a slow line this script came about a second after the name could be read
     and scrambled it again (measured on a phone at 1.6 Mbit/s: 32 changes between 1.9 and 2.9 s). Past LATE_MS after
     the first paint the first entrance is left out and the name stays as it is. A replay from the deck always plays. */
  const LATE_MS = 700;
  const nameHasBeenRead = () => {
    const paint = performance.getEntriesByName('first-contentful-paint')[0];
    return performance.now() - (paint ? paint.startTime : 0) > (paint ? LATE_MS : 2 * LATE_MS);
  };
  let heroRuns = 0;

  function runHero() {
    if (!hero) return;
    if (reduced || (!heroRuns++ && nameHasBeenRead())) { titleLines.forEach(l => { clearLineStyles(l); l.textContent = l.dataset.line; }); return; }
    /* structural interruption safety: kill the previous entrance's whole
       Animation set before starting — no timer bookkeeping, no stale beats. */
    anims.forEach(a => a.cancel());
    anims = [];
    if (heroVariant === 'stagger') runStagger();
    else if (heroVariant === 'chromatic') runChromatic();
    else runDecrypt();
  }

  /* ---------------- LANGUAGE LINKS ---------------- */
  /* S1 (audit 2.2, 2026-11-29): one address per language. The nav's language
     control, the menu's and the deck's two are plain links between / and /ja/
     (index.html; tools/build-locale.mjs writes the Japanese page's copy). The
     run-time text swap is gone, and with it two faults: it showed Japanese
     without the build's phrase breaks (a line could start with ー), and it wrote
     textContent over the Contact headline, dropping its <em>. The stored
     preference is gone too: opening /ja/ once used to turn the English address
     Japanese on every later visit. The served page's language is the page's
     language; nothing here changes it.
     What script adds: each language link carries the section being read as its
     #anchor, so the other language opens at the same place. Without script the
     links still work and open at the top. */
  try { localStorage.removeItem('daikie-lang'); } catch (e) {}  // the retired preference, cleared once
  const langLinks = $$('a[data-lang-to]');
  /* the sections in their order on the page (2026-12-18: the order changed, and a fixed list in the old order made the
     last section above the line win: reading About read as Projects) */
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
    /* read again at the press: a jump by anchor can land without a scroll event reaching this file first */
    langLinks.forEach(a => {
      a.addEventListener('pointerdown', placeLangLinks);
      a.addEventListener('focus', placeLangLinks);
      a.addEventListener('click', placeLangLinks);
    });
    placeLangLinks();
  }

  /* ---------------- RAIL LABEL CLEAR OF PHOTOGRAPHS ---------------- */
  /* S1 (audit 2.12): the right-hand section rail's label ran over the About portrait, the gallery's right column and
     the ads. While the active label stands over any of them it is hidden (the tick stays, so the rail still says
     where the reader is); it comes back as soon as it is over the page again. Rects only, once per frame at most. */
  const rail = $('.scroll-hud');
  /* 2026-12-23: and over the project cards' text and the Work rows (it stood on them at 18% of the scroll positions) */
  const RAIL_MEDIA = '.about-portrait, .shot, .adt-view, .pc-card, #work .row';
  let railTick = false;
  function checkRail() {
    railTick = false;
    if (!rail) return;
    const lbl = rail.querySelector('a.active .lbl');
    let over = false;
    if (lbl) {
      const r = lbl.getBoundingClientRect();
      if (r.width > 0) {
        for (const m of document.querySelectorAll(RAIL_MEDIA)) {
          const q = m.getBoundingClientRect();
          if (q.bottom <= r.top || q.top >= r.bottom) continue;
          if (q.right > r.left && q.left < r.right) { over = true; break; }
        }
      }
    }
    rail.classList.toggle('over-media', over);
  }
  function onRailScroll() { if (railTick || !rail) return; railTick = true; requestAnimationFrame(checkRail); }
  addEventListener('scroll', onRailScroll, { passive: true });
  addEventListener('resize', onRailScroll, { passive: true });
  /* the active link changes in effects.js's frame; a second look after it, 120 ms after the last scroll event.
     P13 (inspection 2026-11-29): one timer for a whole burst (it was one per scroll event); a timer that fires early
     waits out the rest of the 120 ms from the latest event. */
  let railLastScroll = 0, railTimer = 0;
  function railSecondLook() {
    const left = 120 - (performance.now() - railLastScroll);
    if (left > 1) { railTimer = setTimeout(railSecondLook, left); return; }
    railTimer = 0;
    onRailScroll();
  }
  addEventListener('scroll', () => {
    railLastScroll = performance.now();
    if (!railTimer) railTimer = setTimeout(railSecondLook, 120);
  }, { passive: true });

  /* ---------------- GALLERY LIGHTBOX ---------------- */
  const lb = $('.lightbox');
  const lbImg = $('.lb-img');
  const lbPos = $('.lb-pos');
  const lbId = $('.lb-id');
  const lbExif = $('.lb-exif');
  const strip = $('.lb-strip');
  const shots = $$('.shot');
  const sources = shots.map(s => s.getAttribute('data-src'));
  let lbIndex = 0;

  function buildStrip() {
    if (!strip) return;
    sources.forEach((src, i) => {
      const t = document.createElement('button');
      // 140px derivatives — the strip used to decode the multi-MB originals
      t.className = 'lb-thumb';
      /* P5: the strip is hidden until the lightbox opens, yet a background set here was fetched at start-up
         (twelve pictures in the page's first moments): the address waits in data-bg and fillStrip() sets it */
      t.dataset.bg = src.replace('images/', 'images/thumbs/');
      t.setAttribute('data-cursor', 'view');
      t.setAttribute('aria-label', 'Show photograph ' + (i + 1));
      t.addEventListener('click', () => show(i));
      strip.appendChild(t);
    });
  }
  buildStrip();
  const thumbs = strip ? [...strip.children] : [];
  let stripFilled = false;
  /* The strip is shown whole or not at all (2026-12-25): beside a photograph of 80vh the window's foot left it 37 of its 68 px at 1440 x 900 and none at
     1280 x 640. Whether there is room hangs on the window's width and height and on the size a finger needs, so it is measured, with the strip in its place, as
     the viewer opens and as the window changes. On a phone held sideways (under 480px) it would take half of the photograph's height, so it gives way there too.
     Without it Previous, Next and the arrow keys remain (css/site.css, .lightbox[data-nostrip]). */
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
    /* P5: the lightbox's captions carry Japanese the page has not shown yet; on the English page that is the first
       need of the full Japanese face (the first view has a 5 KB face of its own): ask for it now, as the lightbox
       opens, so the caption does not wait on it */
    try { document.fonts.load("400 1em 'Zen Kaku Gothic New'", '\u30b3\u30c7'); } catch { /* no font loading API: the caption asks for it itself */ }
  }

  /* Image strategy: each shot carries a 140px thumb as a lazy image (P5: until
     the gallery nears, the browser does not ask for it; as inline backgrounds
     the twelve were fetched in the page's first moments); the 640px tile swaps
     in when a shot nears the viewport (the image keeps showing the thumb until
     the tile has arrived); only the lightbox ever touches the full-size originals. */
  shots.forEach((s, i) => {
    const t = s.getAttribute('data-title');
    s.setAttribute('aria-label', 'View photograph ' + (i + 1) + (t ? ' — ' + t : '') + ' full screen');
  });
  const upgradeTile = s => {
    const m = s.querySelector('.media'), src = s.getAttribute('data-src');
    if (!m || !src) return;
    const tile = src.replace('images/', 'images/tiles/'), img = m.querySelector('img');
    if (img) { img.loading = 'eager'; img.src = tile; } else m.style.backgroundImage = `url("${tile}")`;
  };
  // rAF + rect check, NOT IntersectionObserver — same reasoning as effects.js
  // (IO misbehaves in scaled/preview iframes). Self-prunes to zero work.
  /* P5: a picture that is below the fold when the page opens and is not a small placeholder (the About portrait,
     216 KB) carries its address in data-bg-src and is asked for here, a screen ahead of the scroll: on a slow
     connection it no longer takes the line from the fonts and scripts of the first view. */
  const pendingTiles = [...shots, ...$$('[data-bg-src]')];
  function checkTiles() {
    for (let i = pendingTiles.length - 1; i >= 0; i--) {
      const el = pendingTiles[i], bg = el.getAttribute('data-bg-src');
      const r = el.getBoundingClientRect(), ahead = bg ? innerHeight : 400;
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

  /* v3.2n — touch photo parity: hover doesn't exist on coarse pointers, so the
     tile nearest viewport centre wears the EXISTING focus grade (.lit lifts the
     rest filter) — exactly ONE at a time (one-signal rule): remove-before-add.
     Same rAF+rect pattern as checkTiles (IO misbehaves in scaled/preview
     iframes), and registered for BOTH scroll and resize like onTileScroll — an
     orientation flip without a scroll re-picks instead of leaving a stale lit
     tile. Filter transition is covered by the reduced-motion kill-switch. */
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

  /* v3.4b: carry THIS photograph's intrinsic size onto the element.
     .lb-img shipped with a hardcoded width="640" height="426" — the intrinsic
     size of the 640x426 THUMBNAIL TILE, applied to the element that displays the
     2000x1333 full photograph. Since .lb-img is sized only by max-width/
     max-height plus object-fit: contain, those attributes became the layout box:
     every photograph rendered at 640x426 instead of ~1080x720, 35% of its area,
     adrift in an empty stage — and the two portrait photographs (1417x2000,
     1080x1350) were letterboxed inside a landscape box.

     Both open paths must call this. The View Transition branch assigns
     lbImg.src directly from the decoded preload, so a sizing step living only
     inside show() would be skipped on exactly the browsers that take it — which
     is every Chromium and Safari 18+, i.e. the default path. */
  function sizeLbImgFor(index) {
    if (!lbImg) return;
    const shot = shots[(index + shots.length) % shots.length];
    const naturalW = shot && shot.dataset.w;
    const naturalH = shot && shot.dataset.h;
    if (naturalW && naturalH) {
      lbImg.setAttribute('width', naturalW);
      lbImg.setAttribute('height', naturalH);
    } else {
      lbImg.removeAttribute('width');
      lbImg.removeAttribute('height');
    }
  }

  /* P5 (inspection 2026-11-29): fade out, swap, fade in when the new photograph is READY. The fade used to be lifted
     the moment src was assigned, so the old photograph stood under the new caption for the whole download; and a
     close (or a second step) inside the 180 ms still started the download of a photograph nobody was waiting for.
     One pending swap at a time: a newer show() or a close cancels the older one. */
  let lbSwapTimer = 0;
  let lbSwapToken = 0;
  function cancelLbSwap() {
    clearTimeout(lbSwapTimer);
    lbSwapTimer = 0;
    lbSwapToken++;
  }
  function show(i) {
    fillStrip();   // P5: the strip's pictures, the first time anything is shown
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
        /* a photograph that fails still fades in (its alt text is what there is to show) */
        const fadeIn = () => { if (token === lbSwapToken) lbImg.classList.remove('swapping'); };
        const ready = typeof lbImg.decode === 'function' ? lbImg.decode() : Promise.resolve();
        ready.then(fadeIn, fadeIn);
      }, 180);
    }
    if (lbPos) lbPos.textContent = String(lbIndex + 1).padStart(2, '0') + '/' + String(sources.length).padStart(2, '0');
    if (lbId) lbId.textContent = 'Photograph ' + (lbIndex + 1);
    /* Q9 (audit 2.14): real camera settings where the photograph has them; otherwise no line (no placeholder) */
    if (lbExif) {
      const meta = (shots[lbIndex] && shots[lbIndex].dataset.meta) || '';
      lbExif.textContent = meta;
      lbExif.hidden = !meta;
    }
    thumbs.forEach((t, k) => t.classList.toggle('active', k === lbIndex));
    const active = thumbs[lbIndex];
    if (active && active.scrollIntoView) { /* avoid scrollIntoView per guidance */ }
    if (active && strip) strip.scrollLeft = active.offsetLeft - strip.clientWidth / 2 + active.clientWidth / 2;
  }
  /* Focus management: remember the trigger, move focus into the dialog on
     open, restore it on close — without this a keyboard user is left tabbing
     the page underneath an open modal. */
  let lbReturnFocus = null;
  let lbOpenPending = false;
  let lbOpenRequest = 0;
  /* Longest a shared-element morph may withhold the lightbox before the plain
     open takes over. Comfortably above a healthy capture (tens of ms) so the
     morph survives on real hardware, and well inside the ~1s at which a tap
     that has produced nothing reads as broken rather than merely slow. */
  const LB_TRANSITION_DEADLINE_MS = 500;
  /* v32h — overlays are visibility-gated while closed, and Blink applies the closed
     state's transition delay on the opening edge, so the focus target can stay
     computed-hidden (unfocusable) for up to ~.45s after open. Retry until it lands. */
  function focusWhenFocusable(el, tries = 10) {
    if (!el) return;
    el.focus();
    if (document.activeElement !== el && tries > 0) setTimeout(() => focusWhenFocusable(el, tries - 1), 80);
  }
  const overlayInertState = new Map();
  /* v3.4b: the inert bookkeeping is OWNED, so it cannot be re-baselined.
     Previously every openLb() re-saved each sibling's CURRENT inert value. A
     second open while the first was still pending therefore recorded `true` as
     the baseline, and the eventual close "restored" the entire page to inert —
     nav, gallery, contact, menu and skip-link all dead until a reload.

     That second open was ordinarily reachable. openLb() sets inert synchronously
     but defers the visible open behind Promise.race([decode, 250ms]); during
     that window the lightbox has no `.open` class, so the older scene's tap-select
     guard (that scene has since been removed) did not bail, and because the body is already inert
     elementFromPoint returns BODY so its `closest(...)` guard does not bail
     either. selectPlace() then calls domRef.click(), and HTMLElement.click()
     fires listeners INSIDE an inert subtree. An impatient double-tap on a globe
     photo marker was enough.

     Refusing re-acquisition fixes the whole class, not just that one path, and
     scoping release to the owner keeps the mobile menu and the lightbox from
     releasing each other's state. */
  let overlayInertOwner = null;
  function setOverlaySiblingsInert(container, open) {
    if (open) {
      if (overlayInertOwner) return;              // already held — never re-baseline
      overlayInertOwner = container;
    } else {
      if (overlayInertOwner !== container) return; // not ours to release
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
  function openLb(i, returnTarget) {
    if (!lb) return;
    const request = ++lbOpenRequest;
    lbOpenPending = true;
    lbReturnFocus = returnTarget || document.activeElement;
    setOverlaySiblingsInert(lb, true);
    const openNow = () => {
      if (!lbOpenPending || request !== lbOpenRequest) return false;
      lbOpenPending = false;
      show(i);
      lb.inert = false;                       // un-inert BEFORE moving focus in
      fitStrip();
      lb.classList.add('open');
      lb.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      focusWhenFocusable($('.lb-close'));
      return true;
    };
    /* v3.2o — progressive enhancement: shared-element morph tile→stage where
       View Transitions exist; everywhere else (and under reduced motion) the
       original fade runs untouched. Name lives on the tile in the OLD state
       and moves to the stage image in the NEW state — never both at once.
       The full-res frame is decoded FIRST (bounded at 250ms so a cold cache
       cannot stall the open) and set synchronously inside the update callback
       — otherwise the NEW snapshot catches the stale/blank stage mid-swap. */
    const srcTile = shots[(i + shots.length) % shots.length];
    const media = srcTile && srcTile.querySelector('.media');
    if (!reduced && typeof document.startViewTransition === 'function' && media && lbImg) {
      /* v3.4h — the morph is the ONLY writer of `.open` on this branch, so a
         capture that never completes leaves a visitor tapping a photograph on
         a page that does nothing. Not hypothetical: on a GPU-less CI runner
         the document stopped producing frames at the click and had still
         produced none eight seconds later, while script kept executing
         normally throughout — the browser had begun capturing the old state
         (a full-viewport WebGL canvas among it) and never finished.

         Past the deadline we abandon the morph and take the ordinary
         no-View-Transitions path that every engine without the API already
         runs. openNow() is the sole arbiter — it returns false once an open
         has been served or superseded — so a late callback and this timer
         cannot both open, in either order.

         v3.7h — the deadline is armed HERE, before the decode, not after the
         transition exists. Armed inside the `.then`, it covered only a
         transition that had started: a startViewTransition() that threw
         (engines throw or reject when the document is hidden or a transition
         cannot start), a handle without `finished`, or anything else that
         stalled before that line left the lightbox closed for good, because
         nothing else was ever going to open it. One timer from the click now
         bounds every step, and keeps the old worst case: the 250ms decode
         bound plus the transition's own. */
      let vt = null;
      const abandonMorph = () => {
        if (!lbOpenPending || request !== lbOpenRequest) return;
        media.style.viewTransitionName = '';
        if (vt) { try { vt.skipTransition(); } catch { /* absent in early implementations */ } }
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
          sizeLbImgFor(i);                     // this branch bypasses show()'s sizing step
          lbImg.src = pre.src;                 // already decoded — snapshot gets the real photograph
          lbImg.classList.remove('swapping');  // skip the fade show() armed; the morph IS the entrance
        };
        /* A transition that cannot start is not a reason to wait out the
           deadline: a synchronous throw, or a handle missing the promises the
           cleanup below hangs off, falls straight through to the plain open.
           Left to throw, it would reject this chain (a page error) and leave
           the lightbox to the timer. */
        try {
          vt = document.startViewTransition(update);
        } catch {
          vt = null;
        }
        if (!vt || !vt.finished || !vt.ready) {
          if (vt) Promise.resolve(vt.ready).catch(() => {});  // the skip below may reject it
          abandonMorph();
          return;
        }
        vt.finished.finally(() => { lbImg.style.viewTransitionName = ''; });
        /* Skipping a transition REJECTS its `ready`, and an unobserved rejection
           is reported as a page error. The deadline above skips deliberately,
           so claim that rejection rather than let a working fallback announce
           itself as a fault. */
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
    cancelLbSwap();   // P5: a photograph the visitor has left is not fetched
    lb.classList.remove('open');
    lb.setAttribute('aria-hidden', 'true');
    lb.inert = true;
    document.body.style.overflow = '';
    setOverlaySiblingsInert(lb, false);
    if (lbReturnFocus && lbReturnFocus.focus) lbReturnFocus.focus();
    lbReturnFocus = null;
  }

  /* v3.2o GATED — photo ambient halo: average-colour DOM glow behind the
     lightbox image. The pass's ONLY new-emissive-layer candidate; ships OFF —
     it FAILED its net-luminance-down gate in the original campaign (on 52.23
     > off 51.29). Everything (canvas, listener, style) sits behind the const:
     with HALO_GATE false, NOTHING is allocated, bound, or drawn. Flip to true
     ONLY for an owner-requested gate capture. */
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
      } catch (e) { /* tainted canvas — halo silently off */ }
    });
  }

  /* v3.2o GATED — minimal typographic stack rail: per-row tech readouts align
     as ONE column; the alignment IS the rail, nothing is drawn (the L3
     deferral's over-framing warning stands). Ships OFF pending owner A/B:
     gates/v32/o2-rail-on.png vs o2-rail-off.png — the body class is the only
     hook, so with RAIL_GATE false the CSS never matches anything. */
  const RAIL_GATE = false;
  if (RAIL_GATE) document.body.classList.add('proj-rail');

  shots.forEach((s, i) => s.addEventListener('click', () => openLb(i, s)));
  $('.lb-close') && $('.lb-close').addEventListener('click', closeLb);
  $('.lb-prev') && $('.lb-prev').addEventListener('click', () => show(lbIndex - 1));
  $('.lb-next') && $('.lb-next').addEventListener('click', () => show(lbIndex + 1));
  /* Click outside the photograph closes — but only a click that was ALSO
     pressed there. When the press and the release land on different elements
     the browser sends the click to their nearest common ancestor, which is
     .lightbox itself, so a press on NEXT released anywhere else used to read as
     a backdrop click and close the viewer (v3.7j). A click on the photograph
     itself never closes: it is the thing being looked at, and a tap on it
     should not lose the viewer. */
  const isLbBackdrop = el => el === lb || (el && el.classList && el.classList.contains('lb-stage'));
  let lbPressOnBackdrop = false;
  lb && lb.addEventListener('pointerdown', e => { lbPressOnBackdrop = isLbBackdrop(e.target); });
  lb && lb.addEventListener('click', e => {
    const pressedHere = lbPressOnBackdrop;
    lbPressOnBackdrop = false;
    if (pressedHere && isLbBackdrop(e.target)) closeLb();
  });
  /* Tab trap shared by every fullscreen overlay (lightbox + mobile menu):
     cycle focus among the container's visible interactive elements. */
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

  // touch swipe inside the lightbox
  const lbStage = $('.lb-stage');
  let touchX = 0;
  lbStage && lbStage.addEventListener('touchstart', e => { touchX = e.changedTouches[0].clientX; }, { passive: true });
  lbStage && lbStage.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 45) show(lbIndex + (dx < 0 ? 1 : -1));
  }, { passive: true });

  /* ---------------- MOBILE MENU ---------------- */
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

  /* ---------------- CONTROL DECK ---------------- */
  /* Q9 (audit 2.12, the owner's word 2026-11-29): the deck opens from the nav's "Deck" and the mobile menu's
     "Control deck" (.deck-open), not from a corner button over the reading column. Both openers carry
     aria-controls="deck" and say the deck's state with aria-expanded. The deck is a disclosure at the end of the
     page's order, so opening it moves focus to its first control; Escape gives focus back to the opener (the menu
     button when it was the menu's, as the menu closes when the deck opens); a press or focus outside closes it. */
  const deck = $('.deck');
  const deckOpeners = $$('.deck-open');
  const burgerEl = $('.nav-burger');
  let deckReturnFocus = null;
  const deckIsOpen = () => !!(deck && deck.classList.contains('open'));
  const onDeckOpener = target => deckOpeners.some(b => b.contains(target));
  function setDeck(open, opener) {
    if (!deck) return;
    deck.inert = !open;
    deck.classList.toggle('open', open);
    deck.setAttribute('aria-hidden', open ? 'false' : 'true');
    deckOpeners.forEach(b => b.setAttribute('aria-expanded', open ? 'true' : 'false'));
    if (open) {
      deckReturnFocus = opener && opener.closest('#mobileMenu') ? burgerEl : opener || null;
      focusWhenFocusable(deck.querySelector('button, a[href]'));
    }
  }
  function closeDeck(giveFocusBack) {
    if (!deckIsOpen()) return;
    setDeck(false);
    const back = deckReturnFocus;
    deckReturnFocus = null;
    if (giveFocusBack && back && back.focus) back.focus();
  }
  deckOpeners.forEach(b => b.addEventListener('click', () => {
    if (deckIsOpen()) { closeDeck(true); return; }
    if (b.closest('#mobileMenu')) setMenu(false);
    setDeck(true, b);
  }));
  document.addEventListener('click', e => {
    if (deckIsOpen() && !deck.contains(e.target) && !onDeckOpener(e.target)) closeDeck(false);
  });
  deck && deck.addEventListener('focusout', e => {
    const to = e.relatedTarget;
    if (to && !deck.contains(to) && !onDeckOpener(to)) closeDeck(false);
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && deckIsOpen()) closeDeck(true);
  });

  /* ---------------- CONTACT SIGNAL ROW ----------------
     Return path (v3.2f): the address is assembled at runtime from char codes —
     by law it never appears as plaintext in any committed file. Click = copy,
     amber tick = the event. */
  const sigRow = $('.signal-row');
  if (sigRow) {
    const addr = String.fromCharCode(105, 115, 104, 105, 110, 117, 107, 105, 100, 97, 105, 107, 105, 101, 64, 105, 99, 108, 111, 117, 100, 46, 99, 111, 109);
    const addrOut = sigRow.querySelector('[data-addr]');
    const copyStatus = sigRow.querySelector('[data-copy-status]');
    if (addrOut) addrOut.textContent = addr;
    let sigTimer = null;
    const copied = () => {
      sigRow.classList.add('copied');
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

  // hero variant segment
  $$('.seg[data-seg="hero"] button').forEach(b => {
    /* S1 (audit 2.14): the state is said with aria-pressed as well as shown with .on */
    const press = (x, on) => { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); };
    press(b, b.dataset.val === heroVariant);
    b.addEventListener('click', () => {
      heroVariant = b.dataset.val;
      try { localStorage.setItem('daikie-hero', heroVariant); } catch (e) {}
      $$('.seg[data-seg="hero"] button').forEach(x => press(x, x === b));
      runHero();
    });
  });
  // the deck's language pair is two links (LANGUAGE LINKS above): nothing to wire here
  // reboot
  /* Q9 (audit 2.1): the boot sequence plays only when asked for here; js/boot.js reads the ask once and clears it */
  $('.deck-reboot') && $('.deck-reboot').addEventListener('click', () => {
    try { sessionStorage.removeItem('daikie-booted'); sessionStorage.setItem('daikie-reboot', '1'); } catch (e) {}
    location.reload();
  });

  /* ---------------- INIT ---------------- */
  let heroStarted = false;
  function start() { if (heroStarted) return; heroStarted = true; runHero(); }
  if (document.body.hasAttribute('data-booting')) {
    document.addEventListener('boot:done', start, { once: true });
    setTimeout(() => { if (!document.body.hasAttribute('data-booting')) start(); }, 250);
    // absolute fallback — if boot somehow never resolves, still reveal the hero
    setTimeout(start, 9500);
  } else { start(); }
  document.addEventListener('boot:done', () => { if (hero) hero.dataset.started = '1'; }, { once: true });

  /* occasional hero title glitch — dramatic but restrained, paused when hidden */
  if (!reduced) {
    const h1 = $('.hero h1');
    /* P12 (inspection 2026-11-29): the colour split's three layers (css/site.css .glx-split), built once. The name is
       drawn by ::before from data-t, so the heading's text is unchanged. */
    if (h1) {
      const split = document.createElement('span');
      split.className = 'glx-split';
      split.setAttribute('aria-hidden', 'true');
      for (const k of ['c0', 'c', 'o']) {
        const layer = document.createElement('span');
        layer.className = `glx-layer ${k}`;
        titleLines.forEach((line, i) => {
          if (i) layer.appendChild(document.createElement('br'));
          const copy = document.createElement('span');
          copy.className = line.classList.contains('amberline') ? 'glx-line warm' : 'glx-line';
          copy.dataset.t = line.dataset.line || line.textContent;
          layer.appendChild(copy);
        });
        split.appendChild(layer);
      }
      h1.appendChild(split);
    }
    setInterval(() => {
      if (!h1 || document.hidden || !heroStarted || motionHeld()) return;
      if (Math.random() < 0.55) { h1.classList.add('glx'); setTimeout(() => h1.classList.remove('glx'), 420); }
    }, 5200);
  }
})();
