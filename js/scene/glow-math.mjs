export const GLOW_PROFILES = {
  desktop: { scale: 0.5, floor: 10, maxMips: 7 },
  phone: { scale: 0.4, floor: 14, maxMips: 4 },
};
export const GLOW_LOOK = {
  strength: 0.1, spread: 0.4,
  gain: { ring: 0.3, city: 0.5, mark: 1, arc: 0.3, sprite: 1, aurora: 1 },
};

export function glowSizes(w, h, { scale, floor, maxMips }) {
  let sw = Math.max(2, Math.round(w * scale)), sh = Math.max(2, Math.round(h * scale));
  const sizes = [[sw, sh]];
  const half = () => { sw = Math.max(1, Math.round(sw / 2)); sh = Math.max(1, Math.round(sh / 2)); sizes.push([sw, sh]); };
  while (sizes.length <= maxMips && Math.min(sw, sh) / 2 >= floor) half();
  while (sizes.length < 3) half();
  return sizes;
}
