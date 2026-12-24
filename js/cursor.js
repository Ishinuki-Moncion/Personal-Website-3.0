/* HUD reticle cursor with lerped trailing, hover states, magnetic pull on
   [data-magnetic] elements, and contextual labels via [data-cursor]. */
(function () {
  window.__CURSOR_ACTIVE = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(hover: none), (pointer: coarse)').matches;

  function initCursor() {
    const ring = document.querySelector('.cursor');
    const dot = document.querySelector('.cursor-dot');
    const label = document.querySelector('.cursor-label');
    if (!ring || !dot) return;
    window.__CURSOR_ACTIVE = true;

    let mx = innerWidth / 2, my = innerHeight / 2;     // target
    let rx = mx, ry = my;                               // ring (lerped)
    const SEL = 'a, button, .shot, .pill, [data-cursor], [data-magnetic]';

    addEventListener('pointermove', e => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%)`;
      if (label.classList.contains('show')) {
        label.style.transform = `translate(${mx + 18}px, ${my + 8}px)`;
      }
    });
    addEventListener('pointerdown', () => ring.classList.add('is-down'));
    addEventListener('pointerup', () => ring.classList.remove('is-down'));

    // delegated hover state
    let magnetEl = null, magnetRect = null;
    document.addEventListener('pointerover', e => {
      const hot = e.target.closest(SEL);
      if (!hot) return;
      const isText = hot.matches('input, textarea, [contenteditable]');
      ring.classList.toggle('is-hot', !isText);
      ring.classList.toggle('is-text', isText);
      const lbl = hot.getAttribute('data-cursor');
      if (lbl) { label.textContent = lbl; label.classList.add('show'); }
      if (hot.hasAttribute('data-magnetic')) { magnetEl = hot; magnetRect = hot.getBoundingClientRect(); }
    });
    document.addEventListener('pointerout', e => {
      const hot = e.target.closest(SEL);
      if (!hot) return;
      const to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(SEL);
      if (to === hot) return;
      ring.classList.remove('is-hot', 'is-text');
      label.classList.remove('show');
      if (magnetEl === hot) { magnetEl.style.transform = ''; magnetEl = null; magnetRect = null; }
    });

    /* P2 (inspection 2026-11-29): the system pointer is hidden only from here, once the reticle is drawn
       (css/site.css, html:not(.cursor-on)); a page without this module keeps its pointer */
    let drawn = false;
    /* P3 (inspection 2026-11-29): the loop runs only while the ring has somewhere to go. It stops once the ring is
       within 0.1 px of the pointer (placed exactly there, a step nobody can see) with no magnet held, and anything
       that moves the target (a pointer move, a magnet taken up) starts it again. Moving, it draws as before. */
    let running = false;
    function frame() {
      rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
      const settled = Math.abs(mx - rx) < 0.1 && Math.abs(my - ry) < 0.1 && !magnetEl;
      if (settled) { rx = mx; ry = my; }
      ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%)`;
      if (!drawn) { drawn = true; document.documentElement.classList.add('cursor-on'); }
      if (magnetEl && magnetRect) {
        const cx = magnetRect.left + magnetRect.width / 2;
        const cy = magnetRect.top + magnetRect.height / 2;
        const dx = (mx - cx) * 0.28, dy = (my - cy) * 0.28;
        magnetEl.style.transform = `translate(${dx}px, ${dy}px)`;
      }
      if (settled) { running = false; return; }
      requestAnimationFrame(frame);
    }
    function wake() { if (!running) { running = true; requestAnimationFrame(frame); } }
    addEventListener('pointermove', wake);
    document.addEventListener('pointerover', wake);
    wake();
  }

  if (!reduced && !coarse) initCursor();
})();
