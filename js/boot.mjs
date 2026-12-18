/* Essential DOM behavior is progressive enhancement: initialize it before the
   optional WebGL scene, then give the browser two frames to paint the page. */
window.__TIER_PROBE = null;
window.__CURSOR_ACTIVE = false;
window.__SCENE_READY_FIRED = false;

/* A tab that was paused starts paused (the pause control: js/app.js, js/scene/next.mjs, sessionStorage['scene.motion']).
   Set here, the page's own module, which runs before its load event: app.js, imported below, can arrive after it
   (2026-12-18: with no ad frames left on the home page to hold the load back, it did, two times in three in Chromium).
   Not under the reduced-motion setting, which already holds every loop (app.js keeps the same rule). */
try {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && sessionStorage.getItem('scene.motion') === 'paused') {
    document.documentElement.dataset.motion = 'paused';
  }
} catch { /* nothing kept */ }

/* The page's layout follows the scene engine through html[data-scene="next"]. That attribute is set by the inline
   script in the page's head, before the stylesheet and the first paint (step L2;
   tests/unit/scene-switch.test.mjs). Step L1 set it from here, by importing
   the scene's bootstrap first. That fetched a scene module before the page had painted, on every visit, new
   scene or not: against the rule this file opens with, and tests/browser/boot-isolation.spec.mjs failed on it
   when the whole suite was next run. Nothing of the scene is imported here before the page's own behaviour. */

/* One token a module, bumped whenever that module's bytes change (tests/unit/cache-versions.test.mjs pins each).
   Without it a returning visitor keeps the CACHED module and none of a release's fixes ever reach them. The older
   scene's token (`bg`) went with that scene. */
const V = { boot: '3.6', cursor: '3.3', fx: '4.1', app: '5.9', probe: '7', next: '16' };

/* v3.4b: this is a COORDINATOR, not a serial dependency chain (spec 2026-07-21
   §A3). It shipped as four unguarded sequential `await import()` calls, so a
   failed fetch of any earlier module stopped js/boot.js — the only code besides
   index.html's 10s watchdog that clears `data-booting` — from ever running. With
   `body[data-booting]{overflow:hidden}`, losing the purely DECORATIVE cursor
   module trapped the visitor under the boot overlay, unable to scroll, until the
   watchdog. Every import is now isolated; one optional module cannot take the
   page down with it. */
async function load(specifier, label) {
  try {
    await import(specifier);
    return true;
  } catch (error) {
    console.warn(`[boot] module "${label}" failed to load; continuing without it`, error);
    return false;
  }
}

/* Essential interactive behavior first, so its handlers exist before the reveal. */
/* P6 (inspection 2026-11-29): the hero's one-line description is typed in by app.js alone (the <noscript> copy of it
   does not apply with scripts on), so a failed app.js left it blank: it is set here from the page's own text. */
if (!(await load(`./app.js?v=${V.app}`, 'app'))) {
  const sub = document.querySelector('.hero-sub-text');
  if (sub && !sub.textContent) sub.textContent = sub.dataset.text || '';
}

/* Mutually independent, so they load concurrently.
   js/cursor.js IS decorative — it draws the HUD reticle and nothing else.
   js/effects.js is NOT: it owns the scroll reveal, and js/effects.js:104 is the
   only code anywhere that adds `.seen`, which is what lifts
   `[data-reveal]{opacity:0}`. Absorbing its failure silently was a REGRESSION
   introduced by making this file a coordinator: previously the failure aborted
   boot.mjs, `data-booting` stayed set, index.html's 10s watchdog fired and
   latched `body.revealed`, and `body.revealed [data-reveal]{opacity:1!important}`
   force-showed the page. Now boot.js clears data-booting first, which
   permanently disarms that watchdog (reveal() early-returns once the attribute
   is gone), so all 34 revealed elements would sit at opacity 0 for the whole
   session — a blank scrolling page. */
const [effectsOk] = await Promise.all([
  load(`./effects.js?v=${V.fx}`, 'effects'),
  load(`./cursor.js?v=${V.cursor}`, 'cursor'),
]);

/* js/boot.js owns the reveal. If IT is the module that fails, nothing else would
   clear data-booting before the watchdog, so perform the same terminal reveal
   its own instant() path does. */
if (!(await load(`./boot.js?v=${V.boot}`, 'boot'))) {
  document.body.removeAttribute('data-booting');
  document.getElementById('boot')?.remove();
  document.dispatchEvent(new Event('boot:done'));
}

/* Restore the safety net effects.js would otherwise have provided. This runs
   AFTER boot:done has been dispatched on purpose: index.html strips `revealed`
   in its own boot:done handler (`if (!fired)`), so adding the class earlier
   would be undone. With no .seen writer alive, this class is the only thing
   standing between the visitor and a permanently blank scrolling page. */
if (!effectsOk) {
  document.body.classList.add('revealed');
  /* P7 (inspection 2026-11-29): "after boot:done" holds for an arrival only. A chosen "Reboot sequence" dispatches
     boot:done from its finish(), about a second after this line, and index.html's handler then strips the class:
     every section went blank. This listener is registered after index.html's, so it runs after it and puts the
     class back. */
  document.addEventListener('boot:done', () => document.body.classList.add('revealed'));
}

await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/* P5 (the site audit, 2.7): the scene's modules were found one after another: scene-bootstrap, then the probe, then
   next.mjs, then three, then three's core. Five round trips, about a second on a slow phone, with the Earth waiting
   at the end. They are now all asked for at this moment, together, as module preloads: AFTER the two frames above,
   so this file's rule holds (nothing of the scene before the page has painted;
   tests/browser/boot-isolation.spec.mjs). A preload is fetched and compiled, not run: the probe still decides, and
   bootstrapScene's own imports below find each module already there (the same addresses, to the character:
   tests/browser/first-view.spec.mjs counts every one once). Only for the new scene, only where a WebGL2 context
   can exist at all, and not for a visitor whose browser asks to save data. */
try {
  if (document.documentElement.dataset.scene === 'next' && 'WebGL2RenderingContext' in window && !navigator.connection?.saveData) {
    const ahead = [`./scene/next.mjs?v=${V.next}`, './vendor/three-0.187.0/three.module.min.js', './vendor/three-0.187.0/three.core.min.js'];
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) ahead.push(`./gpu-probe.mjs?v=${V.probe}`);   // the still scene never asks the probe
    for (const specifier of ahead) {
      const link = document.createElement('link');
      link.rel = 'modulepreload';
      link.href = new URL(specifier, import.meta.url).href;
      document.head.append(link);
    }
  }
} catch { /* a hint only: the scene loads the way it always did */ }

/* The failure boundary lives INSIDE scene-bootstrap.mjs, so it cannot cover its
   own module fetch: a 404 on that one file (a deploy-artifact allowlist miss, a
   cache-bust mismatch) left __SCENE_STATUS unset, body.dataset.scene null,
   scene:ready never dispatched, and surfaced an unhandled module rejection.
   Mirror the boundary's own contract out here so the outcome is identical
   whether the scene fails, or the thing that catches scene failures fails. */
let status;
try {
  const { bootstrapScene } = await import('./scene-bootstrap.mjs?v=3');
  status = await bootstrapScene({ probeVersion: V.probe, nextVersion: V.next });
} catch (error) {
  document.getElementById('scene-root')?.replaceChildren();
  document.body.dataset.scene = 'unavailable';
  status = { ok: false, probe: window.__TIER_PROBE ?? null, error: String(error?.message || error) };
}
window.__SCENE_STATUS = { ...status, readyAt: performance.now() };
window.__SCENE_READY_FIRED = true;
document.dispatchEvent(new CustomEvent('scene:ready', { detail: window.__SCENE_STATUS }));
