import { ground } from './tokyo.mjs?v=4';
import { LIGHT, rect, ring } from './tokyo-kit.mjs?v=3';

const [X, Y] = ground(139.76492, 35.68152), A = 108 * Math.PI / 180, U = [Math.sin(A), Math.cos(A)], V = [-U[1], U[0]];
const at = (u, v, z = 0) => [X + U[0] * u + V[0] * v, Y + U[1] * u + V[1] * v, z], xy = (u, v) => at(u, v).slice(0, 2), TURN = Math.atan2(U[1], U[0]);
const GRANITE = [0.66, 0.645, 0.61], PALE = [0.74, 0.725, 0.69], STONE = [0.54, 0.53, 0.51], TAR = [0.30, 0.305, 0.315], LAWN = [0.30, 0.385, 0.20], KERB = [0.62, 0.61, 0.59];
const WARM = [0.052, 0.040, 0.025], DIM = [0.006, 0.005, 0.0035];
const AVENUE = [-395, -74], LAWNS = [[-52, 34, 30, 62], [-52, 34, -62, -30]];

export function plaza(kit) {
  const flat = (u0, u1, v0, v1, z, col, lit) => kit.quad(at(u0, v0, z), at(u1, v0, z), at(u1, v1, z), at(u0, v1, z), col, lit, LIGHT.street);
  flat(-74, 66, -118, 118, 0.10, TAR, DIM); for (const s of [-1, 1]) flat(-74, 66, s > 0 ? 118 : -132, s > 0 ? 132 : -118, 0.2, STONE, DIM);
  for (let i = 0; i < 22; i++) { const u0 = -66 + i * 5.8; flat(u0, u0 + 5.2, -28, 28, 0.34, i % 2 ? GRANITE : GRANITE.map(v => v * 0.955), WARM); flat(u0 + 5.2, u0 + 5.8, -28, 28, 0.34, STONE, WARM.map(v => v * 0.8)); }
  flat(-66, 62, -5.5, 5.5, 0.38, PALE, WARM.map(v => v * 1.25));
  for (const [u0, u1, v0, v1] of LAWNS) {
    flat(u0 - 3, u1 + 3, v0 - 2, v1 + 2, 0.34, GRANITE, WARM.map(v => v * 0.7)); flat(u0, u1, v0, v1, 0.55, LAWN, [0.016, 0.020, 0.009]);
    for (const [a, b] of [[[u0, v0], [u1, v0]], [[u1, v0], [u1, v1]], [[u1, v1], [u0, v1]], [[u0, v1], [u0, v0]]]) kit.beam(at(...a, 0.7), at(...b, 0.7), 0.7, KERB, [0.09, 0.07, 0.045]);
  }
  for (const s of [-1, 1]) { kit.loft(ring(...xy(-4, s * 90), 16, 24), 0.12, ring(...xy(-4, s * 90), 16, 24), 0.42, KERB, DIM, 0, { topCol: LAWN, topLit: [0.012, 0.015, 0.007] }); for (const u of [-44, 40]) kit.loft(rect(...xy(u, s * 90), 9, 2.2, TURN), 0.12, rect(...xy(u, s * 90), 9, 2.2, TURN), 0.4, KERB, DIM); }
  const [a0, a1] = AVENUE, L = a1 - a0;
  for (const s of [-1, 1]) flat(a0, a1, s > 0 ? 24 : -36, s > 0 ? 36 : -24, 0.12, TAR, DIM);
  for (let i = 0; i < 40; i++) { const u0 = a0 + L * i / 40; flat(u0, u0 + L / 40 - 0.6, -24, 24, 0.30, i % 2 ? GRANITE : GRANITE.map(v => v * 0.94), WARM.map(v => v * 0.75)); }
  for (const v of [-19.5, -11.5, 11.5, 19.5]) flat(a0, a1, v - 1.1, v + 1.1, 0.36, [0.33, 0.35, 0.22], DIM);
  const POST = [0.24, 0.25, 0.26], LAMP = [1.35, 0.92, 0.46];
  const lamp = (u, v, h = 4.6, k = 1) => { kit.posts.push([...xy(u, v), h, 0.36]); kit.beam(at(u, v, 0.3), at(u, v, h), 0.22, POST, [0.03, 0.025, 0.018]); kit.beam(at(u, v, h - 0.4), at(u, v, h + 0.5), 0.75, [0.80, 0.78, 0.72], LAMP.map(x => x * k)); };
  for (let u = a0 + 10; u < a1; u += 22) for (const v of [-15.5, 15.5]) lamp(u, v);
  for (const v of [-26, 26]) for (let u = -58; u <= 56; u += 19) lamp(u, v, 3.6, 0.8);
  for (let v = -108; v <= 108; v += 18) lamp(63, v, 5.2);
}
export function plazaTrees() {
  const out = [], h = i => { const v = Math.sin(i * 78.233) * 43758.5453; return v - Math.floor(v); }; let n = 0;
  for (const v of [-19.5, -11.5, 11.5, 19.5]) for (let u = AVENUE[0] + 4; u < AVENUE[1]; u += 9.5) { n++; out.push(...xy(u + h(n), v), 2.7 + 0.7 * h(n + 3), 9.5 + 2.5 * h(n + 7), 0.90 + 0.09 * h(n + 11)); }
  for (const [u0, u1, v0, v1] of LAWNS) for (let u = u0 + 8; u < u1; u += 15) for (let v = v0 + 6; v < v1; v += 13) { n++; if (h(n + 5) > 0.2) out.push(...xy(u + 4 * (h(n) - 0.5), v + 4 * (h(n + 2) - 0.5)), 3.4 + 1.2 * h(n + 3), 8 + 3 * h(n + 7), 0.75 * h(n + 13)); }
  return out;
}
