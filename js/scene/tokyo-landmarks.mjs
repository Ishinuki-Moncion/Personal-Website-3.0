/* The Tokyo level's landmarks made by hand, drawn with tokyo-kit.mjs: Tokyo Tower, the Skytree and the Rainbow Bridge with the
 * ways on to it. Sizes are the public ones (heights, spans); shapes between them are drawn by eye. Heights here are true metres;
 * the kit multiplies them as the city's are. The bridge's line is the road's own in data/tokyo-map.mjs (OpenStreetMap).
 * And the city's own block under each tower, put right (patchCity). Pure: no three.js, no DOM. */
import { ground, layerRuns, cumulative, pointAt } from './tokyo.mjs?v=3';
import { LIGHT, BANDS, ring, rect, chamfer } from './tokyo-kit.mjs?v=2';
import { FUJI_AT } from './tokyo-near.mjs?v=2';

const mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const TOWER_AT = [139.7454, 35.6586], SKYTREE_AT = [139.8107, 35.7101];

/* THE GREY BOX IN TOKYO TOWER (found 2026-12-23): the city's own data holds each tower as a building: Tokyo Tower as a block 88 x 80 m and
   42 m high with a measured peak of 332 m, the Skytree as the whole shopping street under it, 398 x 137 m, peak 355 m.
   The level's rule for a peak far over its block (TOWER in tokyo3d.mjs: a tower on a podium) then raises a solid shaft of
   55 % of the footprint to that peak. Here the decoded data is put right before anything reads it: the peak comes down to
   the block (so no shaft, and no skyscraper's shadow in the height field), and Tokyo Tower's own block goes; so does the Fuji TV
   building's, a solid slab as long and as high as its outline (tokyo-near.mjs draws it; its studios' height stays for the shadows). */
export function patchCity(d) {
  const drop = new Set(), out = [];
  for (const [name, at, keep, low = 16] of [['Tokyo Tower', TOWER_AT, false], ['Skytree', SKYTREE_AT, true], ['Fuji TV', FUJI_AT, false, 38]]) {
    const [x, y] = ground(...at);
    for (let b = 0; b < d.n; b++) {
      const v0 = d.vertStart[d.ringStart[b]], v1 = d.vertStart[d.ringStart[b] + 1];
      let inside = false;
      for (let v = v0, w = v1 - 1; v < v1; w = v++) { const ax = d.xy[2 * v], ay = d.xy[2 * v + 1], bx = d.xy[2 * w], by = d.xy[2 * w + 1]; if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside; }
      if (!inside) continue;
      out.push({ name, block: b, height: d.height[b], peak: d.peak[b], ground: d.ground[b] });
      d.peak[b] = d.height[b]; if (!keep) { drop.add(b); d.height[b] = d.peak[b] = low; }
    }
  }
  return { drop, out };
}

/** TOKYO TOWER: four legs of lattice steel that lean together, arches between them, the main deck at 150 m, the top deck at 250, the
    antenna to 333, FootTown between the legs; seven bands of orange and white. By night the winter light: warm orange from below. */
export function tokyoTower(kit) {
  const [X, Y] = ground(...TOWER_AT), A = 0.12, PAINT = BANDS;   // A: turned as its block in the data is
  const ca = Math.cos(A), sa = Math.sin(A);
  const at = (u, v, z) => [X + u * ca - v * sa, Y + u * sa + v * ca, z];
  const hw = z => 41.4 * Math.exp(-z / 92) + 0.7, leg = z => Math.min(hw(z), 10.5 * Math.exp(-z / 170));   // half width; a leg's width
  /* the light: strongest low on the legs and round the decks, the hue the sodium lamps' */
  const glow = (z, k = 1) => { const s = k * (1.05 + 0.75 * Math.exp(-z / 40) + 0.55 * Math.exp(-(((z - 138) / 22) ** 2)) + 0.4 * Math.exp(-(((z - 240) / 16) ** 2)) - 0.45 * sm(255, 330, z)); return [1.0 * s, 0.34 * s, 0.065 * s]; }, dim = l => l.map(v => v * 0.34);
  const Z = []; for (let z = 0; z < 247;) { Z.push(z); z += Math.max(5.2, Math.min(13, hw(z) * 0.62)); } Z.push(250);
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let i = 1; i < Z.length; i++) {
    const a = Z[i - 1], b = Z[i], H = hw(a), h = hw(b), La = leg(a), Lb = leg(b), open = h - Lb > 1.6, w = mix(2.2, 0.95, sm(0, 200, b)), lit = glow(b), low = dim(lit);
    for (const [k, [p, q]] of corners.entries()) {
      kit.beam(at(p * H, q * H, a), at(p * h, q * h, b), w * 1.25, PAINT, lit);                       // the corner itself
      if (open) {                                                                                      // a leg is a box of four chords
        const i0 = H - La, i1 = h - Lb;
        kit.beam(at(p * i0, q * H, a), at(p * i1, q * h, b), w, PAINT, lit); kit.beam(at(p * H, q * i0, a), at(p * h, q * i1, b), w, PAINT, lit); kit.beam(at(p * i0, q * i0, a), at(p * i1, q * i1, b), w * 0.8, PAINT, lit);
        const t = w * 0.34;
        kit.beam(at(p * H, q * H, a), at(p * i1, q * h, b), t, PAINT, low); kit.beam(at(p * i0, q * H, a), at(p * h, q * h, b), t, PAINT, low);
        kit.beam(at(p * H, q * H, a), at(p * h, q * i1, b), t, PAINT, low); kit.beam(at(p * H, q * i0, a), at(p * h, q * h, b), t, PAINT, low);
        kit.beam(at(p * h, q * h, b), at(p * i1, q * h, b), t, PAINT, low); kit.beam(at(p * h, q * h, b), at(p * h, q * i1, b), t, PAINT, low);
      }
      const [p2, q2] = corners[(k + 1) % 4];
      if (b > 41) {                                                                                    // the faces between the legs
        kit.beam(at(p * h, q * h, b), at(p2 * h, q2 * h, b), w * 0.5, PAINT, lit.map(v => v * 0.6));
        if (a > 38) { kit.beam(at(p * H, q * H, a), at(p2 * h, q2 * h, b), w * 0.34, PAINT, low); kit.beam(at(p2 * H, q2 * H, a), at(p * h, q * h, b), w * 0.34, PAINT, low); }
      }
    }
  }
  // the four arches, each two curved chords with ties between them
  for (const [k, [p, q]] of corners.entries()) {
    const [p2, q2] = corners[(k + 1) % 4];
    const pt = (t, lift) => { const x = 2 * t - 1, z = (20 + 19 * Math.sqrt(Math.max(0, 1 - x * x * 0.985))) + lift, h = hw(z), in0 = 1 - leg(z) / h, f = x * in0; return at(mix(p, p2, 0.5 + f / 2) * h, mix(q, q2, 0.5 + f / 2) * h, z); };
    for (let i = 0; i < 12; i++) { const a = i / 12, b = (i + 1) / 12, l = glow(34); kit.beam(pt(a, 0), pt(b, 0), 1.8, PAINT, l); kit.beam(pt(a, 4.5), pt(b, 4.5), 1.4, PAINT, l); kit.beam(pt(a, 0), pt(b, 4.5), 0.8, PAINT, l); kit.beam(pt(a, 4.5), pt(a, 0), 0.8, PAINT, l); }
  }
  // the lift shaft down the middle
  for (const [u, v] of corners) { kit.beam(at(u * 3, v * 3, 0), at(u * 3, v * 3, 146), 0.8, PAINT, glow(70, 0.16)); }
  for (let z = 6; z < 146; z += 7) for (const [k, [p, q]] of corners.entries()) { const [p2, q2] = corners[(k + 1) % 4]; kit.beam(at(p * 3, q * 3, z), at(p2 * 3, q2 * 3, z + 7), 0.35, PAINT, glow(70, 0.10)); }
  // the main deck: two storeys of glass on a flared foot; the top deck; their lamps
  const WHITE = [0.90, 0.90, 0.88], ROOM = [1.5, 1.22, 0.86];
  const c8 = (h, c) => chamfer(X, Y, h, c, A);
  kit.loft(c8(9.6, 2.5), 139, c8(14.2, 4), 145, WHITE, [0.55, 0.24, 0.08], 0, { top: false, bottom: true });
  kit.loft(c8(14.2, 4), 145, c8(14.4, 4), 156, [0.62, 0.66, 0.70], ROOM, LIGHT.window, { topCol: [0.80, 0.80, 0.78] });
  kit.loft(c8(12.0, 3.4), 156, c8(11.6, 3.2), 159, WHITE, [0.5, 0.32, 0.16], 0);
  kit.loft(c8(3.6, 1.2), 241, c8(6.6, 2.2), 246, WHITE, [0.55, 0.26, 0.09], 0, { top: false, bottom: true });
  kit.loft(c8(6.6, 2.2), 246, c8(6.6, 2.2), 253, [0.62, 0.66, 0.70], ROOM, LIGHT.window, { topCol: [0.85, 0.85, 0.83] });
  // the antenna: a square lattice, then a mast
  for (let z = 253; z < 304; z += 6) {
    const h0 = mix(2.6, 1.3, (z - 253) / 51), h1 = mix(2.6, 1.3, Math.min(1, (z + 6 - 253) / 51)), l = glow(z);
    for (const [k, [p, q]] of corners.entries()) { const [p2, q2] = corners[(k + 1) % 4]; kit.beam(at(p * h0, q * h0, z), at(p * h1, q * h1, z + 6), 0.8, PAINT, l); kit.beam(at(p * h0, q * h0, z), at(p2 * h1, q2 * h1, z + 6), 0.45, PAINT, l); }
  }
  kit.beam(at(0, 0, 303), at(0, 0, 323), 1.6, PAINT, glow(305)); kit.beam(at(0, 0, 323), at(0, 0, 333), 0.9, PAINT, glow(325));
  for (const z of [333, 252, 158, 80]) for (const s of z > 300 ? [0] : [-1, 1]) kit.beam(at(s * hw(z), -s * hw(z), z), at(s * hw(z), -s * hw(z), z + 2.5), 2.2, [0.6, 0.1, 0.08], [2.8, 0.12, 0.05], LIGHT.beacon);
  // FootTown: the block of shops between the legs
  kit.loft(rect(X, Y, 33, 21, A), 0, rect(X, Y, 33, 21, A), 16, [0.74, 0.70, 0.66], [1.3, 0.95, 0.6], LIGHT.window, { topCol: [0.62, 0.60, 0.57] });
  kit.loft(rect(X, Y, 16, 12, A), 16, rect(X, Y, 16, 12, A), 21, [0.80, 0.78, 0.74], [0.8, 0.5, 0.25], 0);
}

/** THE SKYTREE: a triangle at its foot that turns into a circle by 300 m, a net of white pipes round a solid core, the two decks at 350
    and 450 m, the mast to 634. By night one of its own two dresses, a day each: a pale blue core (iki) or violet (miyabi). */
export function skytree(kit, { violet = false } = {}) {
  const [X, Y] = ground(...SKYTREE_AT), STEEL = [0.86, 0.90, 0.93];
  const R = z => (z < 300 ? mix(36, 15.5, (z / 300) ** 0.72) : mix(15.5, 6.2, (z - 300) / 197));
  const rad = (a, z) => { const c = ((a % (2 * Math.PI / 3)) + 2 * Math.PI / 3) % (2 * Math.PI / 3) - Math.PI / 3, tri = 0.56 / Math.max(0.5, Math.cos(c)) * 0.98; return R(z) * mix(Math.min(1.08, tri * 1.02), 1, sm(0, 300, z)); };
  const at = (a, z, r = rad(a, z)) => [X + Math.cos(a) * r, Y + Math.sin(a) * r, z];
  const blue = violet ? [0.34, 0.12, 0.80] : [0.10, 0.34, 0.80], edge = violet ? [0.85, 0.62, 1.10] : [0.62, 0.84, 1.15];
  const net = z => { const k = 0.34 + 0.50 * Math.exp(-(((z - 320) / 60) ** 2)) + 0.34 * Math.exp(-(((z - 455) / 30) ** 2)) + 0.25 * Math.exp(-z / 60); return edge.map(v => v * k); };
  const Z = []; for (let z = 0; z < 497; z += z < 340 ? 12.5 : 9) Z.push(z); Z.push(497);
  const n = 12;
  for (let i = 1; i < Z.length; i++) for (let k = 0; k < n; k++) {
    const a = (k / n) * 2 * Math.PI, b = ((k + 1) / n) * 2 * Math.PI, z0 = Z[i - 1], z1 = Z[i], w = mix(2.0, 0.9, sm(0, 420, z1)), l = net(z1);
    kit.beam(at(a, z0), at(a, z1), w * (k % 4 === 0 && z1 < 300 ? 1.7 : 1), STEEL, l);
    kit.beam(at(a, z1), at(b, z1), w * 0.6, STEEL, l);
    if ((i + k) % 2) kit.beam(at(a, z0), at(b, z1), w * 0.6, STEEL, l); else kit.beam(at(b, z0), at(a, z1), w * 0.6, STEEL, l);
  }
  // the core, lit from inside the net
  for (let z = 0; z < 490; z += 35) { const z1 = Math.min(490, z + 35), k = 0.30 + 0.95 * sm(40, 340, z) ** 2, r = q => Math.max(2.6, R(q) * 0.46); kit.loft(ring(X, Y, r(z), 10), z, ring(X, Y, r(z1), 10), z1, [0.78, 0.82, 0.85], blue.map(v => v * k), 0, { top: false }); }
  const ROOM = [1.35, 1.25, 1.05];
  const drum = (z0, r0, z1, r1, mode, lit, col = [0.80, 0.84, 0.87], o) => kit.loft(ring(X, Y, r0, 28), z0, ring(X, Y, r1, 28), z1, col, lit, mode, o);
  drum(328, 15.5, 339, 24.5, 0, edge.map(v => v * 0.55), undefined, { top: false, bottom: true }); drum(339, 24.5, 356, 26.5, LIGHT.window, ROOM); drum(356, 26.5, 361, 20, 0, edge.map(v => v * 0.8)); drum(361, 20, 366, 12, 0, edge.map(v => v * 0.6));
  drum(436, 10, 444, 16.5, 0, edge.map(v => v * 0.6), undefined, { top: false, bottom: true }); drum(444, 16.5, 453, 17.2, LIGHT.window, ROOM); drum(453, 17.2, 458, 9, 0, edge.map(v => v * 0.8));
  // the mast
  for (const [z0, z1, r0, r1] of [[497, 545, 4.0, 3.6], [545, 590, 3.2, 2.9], [590, 634, 2.4, 1.4]]) { kit.loft(ring(X, Y, r0, 8), z0, ring(X, Y, r1, 8), z1, STEEL, edge.map(v => v * 0.35), 0); }
  for (const z of [634, 500, 362]) kit.beam([X, Y, z], [X, Y, z + 5], 4, [0.6, 0.1, 0.08], [2.8, 0.12, 0.05], LIGHT.beacon);
}

/* ---------------------------------------------------------------- the Rainbow Bridge */
export const BRIDGE = { mid: [-579, -2599], axis: [0.9371, -0.3492], span: 570, side: 114, tower: 126, gauge: 14.5 };
/** A point of the bridge: s metres along it (positive toward Odaiba), t across it (positive to the north-east), z up. */
export const bridgeAt = (s, t, z) => [BRIDGE.mid[0] + BRIDGE.axis[0] * s - BRIDGE.axis[1] * t, BRIDGE.mid[1] + BRIDGE.axis[1] * s + BRIDGE.axis[0] * t, z];
/** The expressway's deck elsewhere over the water and at the shore: true metres (its line and its cars go a metre over it). */
export const WAY = 9.4;
/** The bridge's upper deck's height over the bay at s: 62 m in the middle, falling to the anchorages and on to the land. */
export const deckZ = s => { const a = Math.abs(s); return a <= 399 ? 62 - 11.5 * (a / 399) ** 2 : Math.max(WAY, 50.5 - (a - 399) * 0.058); };
/** The road's height over the ground at a map point on the bridge or on the ways up to it: what the deck, the car lights and the train all stand on. */
export const deckAt = (x, y) => deckZ((x - BRIDGE.mid[0]) * BRIDGE.axis[0] + (y - BRIDGE.mid[1]) * BRIDGE.axis[1]);
export const onBridge = (x, y) => Math.hypot(x - BRIDGE.mid[0], y - BRIDGE.mid[1]) < 1250;
/** a run cut into pieces of d metres at most */
export const cutRun = (r, d) => r.flatMap((p, i) => { if (!i) return [p]; const q = r[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / d)); return Array.from({ length: n }, (_, k) => [mix(q[0], p[0], (k + 1) / n), mix(q[1], p[1], (k + 1) / n)]); });
/** the expressway's run over the bridge (data/tokyo-map.mjs, motorway) */
export const isBridgeRun = r => r.some(p => Math.hypot(p[0] + 1004, p[1] + 2441) < 30);
/** The same height for the car lights' shader (drawn metres). */
export const BRIDGE_GLSL = /* glsl */`float bridgeZ(vec2 g){ float a = abs(dot(g - vec2(${BRIDGE.mid.map(v => v.toFixed(1))}), vec2(${BRIDGE.axis.map(v => v.toFixed(4))}))); return (a <= 399.0 ? 62.0 - 11.5 * (a / 399.0) * (a / 399.0) : max(${WAY.toFixed(1)}, 50.5 - (a - 399.0) * 0.058)) * 1.35 + 2.0; }\n`;
/** By night its ordinary dress: white towers, white lamps along the cables. */
export function rainbowBridge(kit) {
  const P = bridgeAt, B = BRIDGE, L = B.span / 2, E = L + B.side, W = [0.70, 0.715, 0.735], GREY = [0.52, 0.535, 0.55], g = B.gauge;
  const towerLit = z => { const k = 0.26 + 0.52 * Math.exp(-(((z - 74) / 20) ** 2)) + 0.30 * Math.exp(-(((z - 122) / 12) ** 2)) + 0.22 * Math.exp(-(((z - 12) / 16) ** 2)); return [0.96 * k, 1.0 * k, 0.97 * k]; }, truss = [0.11, 0.13, 0.13];
  const BULB = [1.35, 1.55, 1.45];
  // the two portal towers: a leg each side, a deep beam with a curved underside at the top, a strut under the deck, a pier in the water
  for (const s of [-L, L]) {
    for (const q of [-1, 1]) {
      const leg = (z, w, d) => [[-d, -w], [d, -w], [d, w], [-d, w]].map(([a, b]) => { const p = P(s + a, q * (g + mix(3.2, 0, z / 126)) + b, 0); return [p[0], p[1]]; });
      for (const [z0, z1] of [[0, 14], [14, 30], [30, 47], [47, 60], [60, 72], [72, 84], [84, 98], [98, 112], [112, 126]]) kit.loft(leg(z0, mix(3.6, 2.6, z0 / 126), mix(4.6, 3.3, z0 / 126)), z0, leg(z1, mix(3.6, 2.6, z1 / 126), mix(4.6, 3.3, z1 / 126)), z1, W, towerLit((z0 + z1) / 2), 0, { top: z1 === 126 });
      kit.loft(rect(...P(s, q * (g + 3), 0).slice(0, 2), 11, 8, Math.atan2(B.axis[1], B.axis[0])), 0, rect(...P(s, q * (g + 3), 0).slice(0, 2), 10, 7, Math.atan2(B.axis[1], B.axis[0])), 6, GREY, [0.25, 0.25, 0.24], 0);
    }
    const n = 12, arch = t => 113.5 + 7.5 * Math.sqrt(Math.max(0, 1 - (t / (g - 1.6)) ** 2)) - 3.5;
    for (let i = 0; i < n; i++) {
      const a = mix(-g, g, i / n), b = mix(-g, g, (i + 1) / n);
      for (const d of [-2.4, 2.4]) { const v = [P(s + d, a, arch(a)), P(s + d, b, arch(b)), P(s + d, b, 126), P(s + d, a, 126)]; if (d > 0) v.reverse(); kit.quad(...v, W, towerLit(120)); }
      kit.quad(P(s - 2.4, a, 126), P(s - 2.4, b, 126), P(s + 2.4, b, 126), P(s + 2.4, a, 126), W, towerLit(126)); kit.quad(P(s + 2.4, a, arch(a)), P(s + 2.4, b, arch(b)), P(s - 2.4, b, arch(b)), P(s - 2.4, a, arch(a)), W, towerLit(112));
    }
    const zs = deckZ(s) - 15; kit.loft(rect(...P(s, 0, 0).slice(0, 2), 2.6, g + 1, Math.atan2(B.axis[1], B.axis[0])), zs - 5, rect(...P(s, 0, 0).slice(0, 2), 2.6, g + 1, Math.atan2(B.axis[1], B.axis[0])), zs, W, towerLit(50), 0, { bottom: true });
    for (const q of [-1, 1]) kit.beam(P(s, q * g, 126), P(s, q * g, 129), 2.4, [0.6, 0.1, 0.08], [2.8, 0.12, 0.05], LIGHT.beacon);
  }
  // the cables and their lamps, the hangers
  const cable = s => { const a = Math.abs(s); return a <= L ? 66 + 59 * (a / L) ** 2 : mix(125, deckZ(E) + 2, (a - L) / (E - L)) - 10 * Math.sin(Math.PI * (a - L) / (E - L)) * 0.35; };
  const N = 58;
  for (const q of [-1, 1]) for (let i = 0; i < N; i++) { const a = mix(-E, E, i / N), b = mix(-E, E, (i + 1) / N); kit.beam(P(a, q * g, cable(a)), P(b, q * g, cable(b)), 1.15, W, BULB, LIGHT.bulbs, 26); }
  for (const q of [-1, 1]) for (let s = -E + 12; s < E - 6; s += 12) if (Math.abs(Math.abs(s) - L) > 7) kit.beam(P(s, q * g, deckZ(s)), P(s, q * g, cable(s)), 0.32, W, [0.10, 0.11, 0.11]);
  // the double deck: a road above, the rail and a road below, a truss each side
  const step = 14.25;
  for (let s = -E; s < E - 1; s += step) {
    const s1 = s + step, z0 = deckZ(s), z1 = deckZ(s1), w = g - 1.2;
    for (const [dz, th, col] of [[0, 1.6, GREY], [-9, 1.4, GREY]]) {
      const a = [P(s, -w, z0 + dz), P(s1, -w, z1 + dz), P(s1, w, z1 + dz), P(s, w, z0 + dz)], b = a.map(p => [p[0], p[1], p[2] - th]);
      if (dz) kit.quad(...a, [0.42, 0.43, 0.44], [0.09, 0.07, 0.042]); else kit.quad(...a, [0.27, 0.275, 0.285], [0, 0, 0], LIGHT.road);
      kit.quad(b[3], b[2], b[1], b[0], col, dz ? [0.05, 0.10, 0.10] : [0.42, 0.36, 0.26]);
      kit.quad(b[0], b[1], a[1], a[0], W, truss); kit.quad(b[2], b[3], a[3], a[2], W, truss);
    }
    for (const q of [-1, 1]) { kit.beam(P(s, q * w, z0 - 0.8), P(s, q * w, z0 - 9.6), 0.8, W, truss); kit.beam(P(s, q * w, z0 - 9.6), P(s + step / 2, q * w, (z0 + z1) / 2 - 1), 0.75, W, truss); kit.beam(P(s + step / 2, q * w, (z0 + z1) / 2 - 1), P(s1, q * w, z1 - 9.6), 0.75, W, truss); }
  }
  // lamps along the upper deck
  for (const q of [-1, 1]) for (let s = -E; s < E; s += 57) kit.beam(P(s, q * (g - 1.4), deckZ(s) + 9), P(Math.min(E, s + 57), q * (g - 1.4), deckZ(Math.min(E, s + 57)) + 9), 0.05, W, [1.0, 0.70, 0.36], LIGHT.bulbs, 57);
  // the anchorages: concrete in bays, the cables running down into their sloped shoulders; by night a little light from the quay at their foot, dark above
  for (const q of [-1, 1]) {
    const a = E - 4, b = E + 58, z = deckZ(E) - 12, f = (s, t, h) => P(q * s, t, h), c = [0.53, 0.53, 0.52], panel = c.map(v => v * 0.84), dim = [0.030, 0.029, 0.028], ccw = (...v) => (q < 0 ? v.reverse() : v);
    const foot = (h, top) => { const k = 0.012 + 0.135 * Math.exp(-h / 9), d = 0.026 * Math.exp(-Math.max(0, top - h) / 6); return [k + d, k * 0.85 + d * 0.92, k * 0.64 + d * 0.80]; };
    const wall = ([s0, t0], [s1, t1], [os, ot], top, from = 0) => {
      const len = Math.hypot(s1 - s0, t1 - t0), n = Math.max(1, Math.round(len / 12)), at = (u, out, h) => f(mix(s0, s1, u) + os * out, mix(t0, t1, u) + ot * out, h), Z = [0, 3, 8, 15, 25, 100];
      const face = (u0, u1, out, h0, h1, col, k) => { const lo = foot(h0, top).map(v => v * k), hi = foot(h1, top).map(v => v * k), v = [at(u0, out, h0), at(u1, out, h0), at(u1, out, h1), at(u0, out, h1)]; if (q > 0) kit.wash(...v, col, lo, hi); else kit.wash(v[1], v[0], v[3], v[2], col, lo, hi); };
      for (let i = 1; i < Z.length; i++) {
        const h0 = Math.max(from, Z[i - 1]), h1 = Math.min(top, Z[i]); if (h1 <= h0) continue;
        face(0, 1, 0, h0, h1, c, 1);
        const p0 = Math.max(h0, from + 3), p1 = Math.min(h1, top - 3); if (p1 > p0) for (let k = 0; k < n; k++) face(k / n + 1.3 / len, (k + 1) / n - 1.3 / len, 0.3, p0, p1, panel, 0.62);
      }
    };
    const box = (s0, s1, t, top, from) => { wall([s0, -t], [s1, -t], [0, -1], top, from); wall([s1, -t], [s1, t], [1, 0], top, from); wall([s1, t], [s0, t], [0, 1], top, from); wall([s0, t], [s0, -t], [-1, 0], top, from); kit.quad(...ccw(f(s0, -t, top), f(s1, -t, top), f(s1, t, top), f(s0, t, top)), c, dim); };
    box(a, b, g + 6, z); box(b - 34, b, g + 6, z + 10, z);
    for (const t of [-1, 1]) { const v = [f(a, t * (g + 1), z), f(b - 34, t * (g + 1), z), f(b - 34, t * (g + 1), z + 15)]; if ((t > 0) === (q > 0)) v.reverse(); kit.tri(...v, c, dim); const u = [f(a, t * (g + 6), z), f(b - 34, t * (g + 6), z), f(b - 34, t * (g + 6), z + 15)]; if ((t < 0) === (q > 0)) u.reverse(); kit.tri(...u, c, dim); const s4 = [f(a, t * (g + 1), z), f(b - 34, t * (g + 1), z + 15), f(b - 34, t * (g + 6), z + 15), f(a, t * (g + 6), z)]; if ((t < 0) === (q > 0)) s4.reverse(); kit.quad(...s4, c, dim); }
  }
  // the ways on to it, from the map: the expressway to Odaiba and to Shibaura, and the railway's loop
  const near = (r, d) => r.filter(p => Math.hypot(p[0] - B.mid[0], p[1] - B.mid[1]) < d);
  const mw = layerRuns('motorway').filter(isBridgeRun).map(r => cutRun(r, 40).filter(p => onBridge(...p)))[0];
  const ln = layerRuns('lines').map(r => near(r, 1300)).filter(r => r.some(p => Math.hypot(p[0] + 1225, p[1] + 2380) < 30))[0];
  const eAt = P(E + 50, 0, 0), wAt = P(-E - 50, 0, 0);
  if (mw) {
    const i = mw.findIndex(p => p[0] > eAt[0]), j = mw.findIndex(p => p[0] > wAt[0]);
    viaduct(kit, [eAt.slice(0, 2), ...mw.slice(i)], { zAt: deckAt, w: 11, double: 9 });
    viaduct(kit, [wAt.slice(0, 2), ...mw.slice(0, j).reverse()], { zAt: deckAt, w: 9 });
  }
  if (ln) { const j = ln.findIndex(p => p[0] > wAt[0]); const back = ln.slice(0, j).reverse(); viaduct(kit, [P(-E - 50, -4, 0).slice(0, 2), ...smooth(back)], { zAt: (x, y) => deckAt(x, y) - 9, w: 5, lit: null }); }
}
/* Where the road goes under the sea instead: the Tokyo Port tunnel, the airport's, the Central Circular's under the Meguro river. */
const TUNNELS = [[-520, -4640, 800], [-1080, -9340, 500], [-2600, -4700, 1000]];
/** The expressways over open water, as far as `far` metres from the eye: where their line leaves the shore (wet(x, y): metres
    to it, under 0 on the water) a deck on piers with its lamps, going on from the bridge's own way. How many there are. */
export function crossings(kit, wet, eye, far = 7000) {
  let n = 0;
  for (const r of layerRuns('motorway')) {
    const cum = cumulative(r), len = cum[cum.length - 1], dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    let from = 0;   // the bridge's own part ends at this many metres along the run
    if (isBridgeRun(r)) { const c = cutRun(r, 40), k = c.findLastIndex(p => onBridge(...p)); from = cumulative(c)[k]; }
    const over = s => { const p = pointAt(r, cum, s); return s >= from && dist(p, eye) < far && wet(...p) < 0 && !TUNNELS.some(t => dist(p, t) < t[2]); }, spans = [];
    for (let s = from, a = -1; s <= len + 6; s += 6) {   // two stretches under 90 m apart are one deck
      const w = s <= len && over(s); if (w && a < 0) a = s; if (w || a < 0) continue;
      const l = spans.at(-1); if (l && a - l[1] < 90) l[1] = s; else spans.push([a, s]); a = -1;
    }
    for (const [a, b] of spans) if (b - a >= 30) { const p = Math.max(from, a - 22), q = Math.min(len, b + 22); viaduct(kit, [p, ...cum.filter(c => c > p + 6 && c < q - 6), q].map(s => pointAt(r, cum, s)), { zAt: () => WAY, w: 8.5, lit: [0.86, 0.57, 0.27] }); n++; }
  }
  return n;
}
/** a run of points rounded (Chaikin, twice) */
const smooth = r => { for (let k = 0; k < 2; k++) r = r.flatMap((p, i) => (i === r.length - 1 ? [p] : [p, [mix(p[0], r[i + 1][0], 0.5), mix(p[1], r[i + 1][1], 0.5)]])).map((p, i, a) => (i === 0 || i === a.length - 1 ? p : [(a[i - 1][0] + 2 * p[0] + a[i + 1][0]) / 4, (a[i - 1][1] + 2 * p[1] + a[i + 1][1]) / 4])); return r; };
/** A road on piers along a run of points, its height at each from zAt(x, y); half width w; double: a second deck this far under. */
export function viaduct(kit, pts, { w = 9, double = 0, pier = 45, lit = [1.0, 0.66, 0.32], col = [0.58, 0.59, 0.60], zAt } = {}) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  let next = pier * 0.5;
  for (let i = 1; i < pts.length; i++) {
    const n = Math.max(1, Math.round((cum[i] - cum[i - 1]) / 40));
    for (let k = 0; k < n; k++) {
      const f = [k / n, (k + 1) / n].map(u => ({ p: [mix(pts[i - 1][0], pts[i][0], u), mix(pts[i - 1][1], pts[i][1], u)], s: [mix(side[i - 1][0], side[i][0], u), mix(side[i - 1][1], side[i][1], u)], z: zAt(mix(pts[i - 1][0], pts[i][0], u), mix(pts[i - 1][1], pts[i][1], u)) }));
      const at = (e, t, dz) => [f[e].p[0] + f[e].s[0] * t, f[e].p[1] + f[e].s[1] * t, f[e].z + dz];
      for (const dz of f[0].z - double > 5 && double ? [0, -double] : [0]) {   // the lower deck comes to the ground first
        kit.quad(at(0, -w, dz), at(1, -w, dz), at(1, w, dz), at(0, w, dz), [0.42, 0.43, 0.44], [0.050, 0.038, 0.024]);   // by night nearly dark: what one sees is each lamp by itself, and the cars
        kit.quad(at(0, w, dz - 2), at(1, w, dz - 2), at(1, -w, dz - 2), at(0, -w, dz - 2), col.map(v => v * 0.8), [0.03, 0.03, 0.03]);
        kit.quad(at(0, -w, dz - 2), at(1, -w, dz - 2), at(1, -w, dz + 1), at(0, -w, dz + 1), col, [0.10, 0.08, 0.05]); kit.quad(at(1, w, dz - 2), at(0, w, dz - 2), at(0, w, dz + 1), at(1, w, dz + 1), col, [0.10, 0.08, 0.05]);
      }
      if (lit) for (const q of [-1, 1]) kit.beam(at(0, q * (w - 0.5), 8), at(1, q * (w - 0.5), 8), 0.05, col, lit, LIGHT.bulbs, 60);
    }
    while (next < cum[i]) { const u = (next - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]), x = mix(pts[i - 1][0], pts[i][0], u), y = mix(pts[i - 1][1], pts[i][1], u), h = zAt(x, y) - (zAt(x, y) - double > 5 ? double : 0) - 2, a = Math.atan2(side[i][1], side[i][0]); if (h > 3) kit.loft(rect(x, y, w * 0.55, 1.6, a), 0, rect(x, y, w * 0.8, 1.6, a), h, col.map(v => v * 0.92), [0.05, 0.045, 0.035], 0, { top: false }); next += pier; }
  }
}
