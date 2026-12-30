window.__TIER_PROBE = null;
window.__SCENE_READY_FIRED = false;

try {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && sessionStorage.getItem('scene.motion') === 'paused') {
    document.documentElement.dataset.motion = 'paused';
  }
} catch {  }

const V = { boot: '3.7', page: '1', fx: '4.3', app: '6.3', probe: '9', next: '20' };

const PAGE = { app: `./app.js?v=${V.app}`, effects: `./effects.js?v=${V.fx}`, page: `./page.mjs?v=${V.page}`, boot: `./boot.js?v=${V.boot}` };
const WITH = ['./needle.mjs?v=1', './moves.mjs?v=1'];
const missed = [];
const askFor = specifier => {
  const link = document.createElement('link');
  link.rel = 'modulepreload';
  link.onerror = () => missed.push(link.href);
  link.href = new URL(specifier, import.meta.url).href;
  document.head.append(link);
};
try { [...Object.values(PAGE), ...WITH].forEach(askFor); } catch {  }

const notFetched = error => error instanceof TypeError && /\bmodule\b/i.test(error.message);
const ask = specifier => import(specifier).catch(error => { if (!notFetched(error)) throw error; return import(`${specifier}&again`); });
async function load(specifier, label) {
  try {
    await ask(specifier);
    return true;
  } catch (error) {
    console.warn(`[boot] module "${label}" failed to load; continuing without it`, error);
    return false;
  }
}

await load(PAGE.app, 'app');

const [effectsOk] = await Promise.all([
  load(PAGE.effects, 'effects'),
  load(PAGE.page, 'page'),
]);

if (!(await load(PAGE.boot, 'boot'))) {
  document.body.removeAttribute('data-booting');
  document.getElementById('boot')?.remove();
  document.dispatchEvent(new Event('boot:done'));
}

if (!effectsOk) {
  document.body.classList.add('revealed');
  document.addEventListener('boot:done', () => document.body.classList.add('revealed'));
}

await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

try {
  if (document.documentElement.dataset.scene === 'next' && 'WebGL2RenderingContext' in window && !navigator.connection?.saveData) {
    const ahead = [`./scene/next.mjs?v=${V.next}`, './vendor/three-0.187.0/three.module.min.js', './vendor/three-0.187.0/three.core.min.js'];
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) ahead.push(`./gpu-probe.mjs?v=${V.probe}`);
    ahead.forEach(askFor);
  }
} catch {  }

let status;
try {
  const { bootstrapScene } = await ask('./scene-bootstrap.mjs?v=4');
  status = await bootstrapScene({ probeVersion: V.probe, nextVersion: V.next, ask });
} catch (error) {
  document.getElementById('scene-root')?.replaceChildren();
  document.body.dataset.scene = 'unavailable';
  status = { ok: false, probe: window.__TIER_PROBE ?? null, error: String(error?.message || error) };
}
window.__SCENE_STATUS = { ...status, readyAt: performance.now() };
window.__SCENE_READY_FIRED = true;
document.dispatchEvent(new CustomEvent('scene:ready', { detail: window.__SCENE_STATUS }));

if (!status.ok) missed.forEach(at => { fetch(at).catch(() => {}); });
