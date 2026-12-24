/* GP1, the glow pass's pure parts (no imports, so Node's unit tests load it as is): the chain's sizes and the look's
   numbers. glow.mjs draws with them; tests/unit/scene-glow.test.mjs pins them. */

/* scale: the source's size as a share of the canvas; floor: the smallest level is about this many px on its short side
   (so the widest lobe is the same share of the screen at every pixel ratio); maxMips caps the chain. The phone's
   source is coarser and its chain shorter. */
export const GLOW_PROFILES = {
  desktop: { scale: 0.5, floor: 10, maxMips: 7 },
  phone: { scale: 0.4, floor: 14, maxMips: 4 },
};
/* The look, set on real renders (the track's note has the rounds). strength: the layer's share of the blurred light.
   spread: each level up the chain counts `spread` times the one below it (1 = every width alike; under 1 keeps the
   glow tight to its source: at 0.85 the ring's light fogged the whole Earth). gain: each source's share of its own
   linear light. Thin lines (the coast, the graticule, the cloud contours, the orbit ring) have no entry: they do not
   glow (tried on a render: the coast lost its edge). */
export const GLOW_LOOK = {
  strength: 0.1, spread: 0.4,
  gain: { ring: 0.3, city: 0.5, mark: 1, arc: 0.3, sprite: 1, aurora: 1 },
};

/** The chain's sizes for a canvas of w x h device px: [source, level 1, ...] as [w, h] pairs. */
export function glowSizes(w, h, { scale, floor, maxMips }) {
  let sw = Math.max(2, Math.round(w * scale)), sh = Math.max(2, Math.round(h * scale));
  const sizes = [[sw, sh]];
  const half = () => { sw = Math.max(1, Math.round(sw / 2)); sh = Math.max(1, Math.round(sh / 2)); sizes.push([sw, sh]); };
  while (sizes.length <= maxMips && Math.min(sw, sh) / 2 >= floor) half();
  while (sizes.length < 3) half();   // never fewer than two blurred levels
  return sizes;
}
