/* Mounts the scene (js/scene/next.mjs), the only one the site has. The tier probe runs first (not under reduced
   motion); any failure on the way empties #scene-root and marks the scene unavailable, and the caller gets
   { ok, probe, error } either way. The query and session storage play no part: the
   switch the removed older scene had is gone (tests/unit/scene-switch.test.mjs). */
export async function bootstrapScene({ probeVersion, nextVersion = '1' }) {
  try {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let probe = null;
    window.__TIER_PROBE = null;

    if (!reduced) {
      const { resolveTier } = await import(`./gpu-probe.mjs?v=${probeVersion}`)
        .catch(() => ({ resolveTier: async () => null }));
      probe = await resolveTier();
      window.__TIER_PROBE = probe;
    }

    /* One context, no post-processing: three.js only, no addons. */
    const { mountScene } = await import(`./scene/next.mjs?v=${nextVersion}`);
    mountScene({ probe });
    return { ok: true, probe, error: null };
  } catch (error) {
    document.getElementById('scene-root')?.replaceChildren();
    document.body.dataset.scene = 'unavailable';
    return { ok: false, probe: window.__TIER_PROBE ?? null, error: String(error?.message || error) };
  }
}
