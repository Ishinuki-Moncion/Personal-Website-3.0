export async function bootstrapScene({ probeVersion, nextVersion = '1', ask = at => import(at) }) {
  try {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let probe = null;
    window.__TIER_PROBE = null;

    if (!reduced) {
      const { resolveTier } = await ask(`./gpu-probe.mjs?v=${probeVersion}`)
        .catch(() => ({ resolveTier: async () => null }));
      probe = await resolveTier();
      window.__TIER_PROBE = probe;
    }

    const { mountScene } = await ask(`./scene/next.mjs?v=${nextVersion}`);
    mountScene({ probe });
    return { ok: true, probe, error: null };
  } catch (error) {
    document.getElementById('scene-root')?.replaceChildren();
    document.body.dataset.scene = 'unavailable';
    return { ok: false, probe: window.__TIER_PROBE ?? null, error: String(error?.message || error) };
  }
}
