const block = document.getElementById('own-ads');
const SECTIONS = new Set(['#projects', '#work', '#gallery', '#contact']);

if (block) {
  const tiles = [...block.querySelectorAll('.adt')].map(tile => ({
    tile,
    frame: tile.querySelector('iframe'),
    state: tile.querySelector('.adt-state'),
    replay: tile.querySelector('.adt-replay'),
    near: false,
  }));
  const byWindow = win => tiles.find(t => t.frame && t.frame.contentWindow === win);
  const shown = t => t.frame && t.frame.getClientRects().length > 0;
  const held = () => document.documentElement.dataset.motion === 'paused';
  const runs = t => t.near && shown(t) && document.visibilityState === 'visible' && !held();

  const pauses = [...document.querySelectorAll('.packet-body .motion-toggle')];
  if (pauses.length) {
    const KEY = 'scene.motion', root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)');
    let ask = null;
    const recall = () => { try { ask = sessionStorage.getItem(KEY) ?? ask; } catch {  } };
    const sync = () => {
      const on = ask === 'paused' && !still.matches;
      if (on) root.dataset.motion = 'paused'; else delete root.dataset.motion;
      for (const b of pauses) { b.hidden = still.matches; b.setAttribute('aria-pressed', String(on)); }
      document.dispatchEvent(new CustomEvent('motion:change', { detail: { paused: on } }));
    };
    for (const b of pauses) {
      b.addEventListener('click', () => {
        ask = held() ? 'play' : 'paused';
        try { sessionStorage.setItem(KEY, ask); } catch {  }
        sync();
      });
    }
    still.addEventListener?.('change', sync);
    addEventListener('pageshow', event => { if (event.persisted) { recall(); sync(); } });
    recall(); sync();
  }

  const tell = t => {
    const go = runs(t);
    t.state.dataset.state = go ? 'running' : 'paused';
    try { t.frame.contentWindow.postMessage({ ns: 'own-ad', type: go ? 'run' : 'pause' }, '*'); } catch {  }
  };

  if ('IntersectionObserver' in window) {
    const watch = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const t = tiles.find(x => x.frame === entry.target);
        if (!t) continue;
        t.near = entry.isIntersecting;
        tell(t);
      }
    }, { rootMargin: '10% 0px' });
    tiles.forEach(t => t.frame && watch.observe(t.frame));
  }
  document.addEventListener('visibilitychange', () => tiles.forEach(tell));
  document.addEventListener('motion:change', () => tiles.forEach(tell));

  window.addEventListener('message', event => {
    if ((event.origin !== 'null' && event.origin !== location.origin) || !event.data || event.data.ns !== 'own-ad') return;
    const t = byWindow(event.source);
    if (!t) return;
    if (event.data.type === 'ready') tell(t);
    else if (event.data.type === 'go' && SECTIONS.has(event.data.to)) {
      const target = document.querySelector(event.data.to);
      if (!target) return;
      history.pushState(null, '', event.data.to);
      target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  });

  for (const t of tiles) {
    if (!t.replay || !t.frame) continue;
    const url = new URL(t.frame.getAttribute('src'), document.baseURI).href;
    t.replay.hidden = false;
    t.replay.addEventListener('click', () => {
      try { t.frame.contentWindow.location.replace(url); } catch {  }
      t.replay.classList.remove('is-turning');
      void t.replay.offsetWidth;
      t.replay.classList.add('is-turning');
    });
  }

  let tabbedAt = 0;
  const clearRing = () => block.querySelectorAll('.adt.is-focus').forEach(tile => tile.classList.remove('is-focus'));
  document.addEventListener('keydown', event => { if (event.key === 'Tab') tabbedAt = Date.now(); }, true);
  window.addEventListener('blur', () => {
    clearRing();
    const frame = document.activeElement;
    const tile = frame && frame.tagName === 'IFRAME' && frame.closest('.adt');
    if (tile && Date.now() - tabbedAt < 1000) {
      tile.classList.add('is-focus');
      tile.querySelector('.adt-view').scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  });
  window.addEventListener('focus', clearRing);
}
