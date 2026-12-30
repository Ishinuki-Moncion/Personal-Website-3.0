export const SHADE = { step: 2.25, side: 2048, rows: 1472, high: 1.5, stale: 0.0175 };
export function layoutOf(areas) { let i = 0; return areas.map(({ c, R }) => { const n = Math.min(SHADE.rows, Math.floor(2 * R / SHADE.step)), a = { x: c[0] - n * SHADE.step / 2, y: c[1] - n * SHADE.step / 2, n, i }; i += n; if (i > SHADE.side) throw new Error('tokyo-shade: too much ground for one map'); return a; }); }
export function* heightSteps(files, places, { VEX, TOWER }) {
  const S = SHADE.step, W = SHADE.side, H = new Uint8Array(W * SHADE.rows); let done = 0; const xs = [];
  const fill = (a, rings, h) => { let e = Infinity, f = -Infinity; for (const r of rings) for (let v = 1; v < r.length; v += 2) { if (r[v] < e) e = r[v]; if (r[v] > f) f = r[v]; }
    for (let j = Math.max(0, Math.ceil((e - a.y) / S - 0.5)); j < a.n && a.y + (j + 0.5) * S < f; j++) { const y = a.y + (j + 0.5) * S; xs.length = 0;
      for (const r of rings) for (let v = 0, u = r.length - 2; v < r.length; u = v, v += 2) { const p = r[u + 1], q = r[v + 1]; if (p > y !== q > y) xs.push(r[u] + (y - p) / (q - p) * (r[v] - r[u])); }
      xs.sort((p, q) => p - q); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - a.x) / S - 0.5)), o = j * W + a.i; i < a.n && a.x + (i + 0.5) * S < xs[k + 1]; i++) if (H[o + i] < h) H[o + i] = h; } };
  const byte = m => Math.max(1, Math.min(255, Math.round(m * VEX / SHADE.high)));
  for (const { d } of files) for (let b = 0; b < d.n; b++) {
    if ((++done & 2047) === 0) yield; const v0 = 2 * d.vertStart[d.ringStart[b]], x = d.xy[v0], y = d.xy[v0 + 1], a = places.find(a => x > a.x - 200 && y > a.y - 200 && x < a.x + a.n * S + 200 && y < a.y + a.n * S + 200); if (!a) continue;
    const rings = []; for (let r = d.ringStart[b]; r < d.ringStart[b + 1]; r++) rings.push(d.xy.subarray(2 * d.vertStart[r], 2 * d.vertStart[r + 1])); fill(a, rings, byte(d.ground[b] + d.height[b]));
    if (d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min) { const r = rings[0]; let u = 0, w = 0; for (let v = 0; v < r.length; v += 2) { u += r[v]; w += r[v + 1]; } u /= r.length / 2; w /= r.length / 2; fill(a, [Array.from(r, (v, k) => (k % 2 ? w : u) + (v - (k % 2 ? w : u)) * TOWER.inset)], byte(d.ground[b] + d.peak[b])); }
  }
  return H;
}
export function* sweepSteps(H, a, sun, out) {
  const W = SHADE.side, n = a.n, l = Math.hypot(sun[0], sun[1]) || 1e-6, dx = sun[0] / l, dy = sun[1] / l, across = Math.abs(dx) >= Math.abs(dy), [p, q] = across ? [dx, dy] : [dy, dx], to = p > 0 ? 1 : -1, slope = q / Math.abs(p), fall = SHADE.step * Math.hypot(1, slope) * Math.max(sun[2], 0.02) / l;
  const at = across ? (s, t) => t * W + a.i + s : (s, t) => s * W + a.i + t, lit = new Uint8Array(n * n); let was = new Float32Array(n + 2), now = new Float32Array(n + 2);
  for (let k = 0; k < n; k++) { const s = to > 0 ? n - 1 - k : k, aside = Math.round(slope * k) - Math.round(slope * (k - 1)); for (let t = 0; t < n; t++) { const j = Math.max(0, Math.min(n - 1, t + aside)), high = Math.max(0, was[j] - fall), o = at(s, t), roof = H[o] * SHADE.high; now[t] = high > roof ? high : roof; out[2 * o] = Math.min(255, Math.round(high / SHADE.high)); lit[across ? t * n + s : s * n + t] = high < 1.2 ? 1 : 0; } [was, now] = [now, was]; if ((k & 63) === 63) yield; }
  for (let j = 0; j < n; j++) { const j0 = Math.max(0, j - 1), j1 = Math.min(n - 1, j + 1); for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); out[2 * (j * W + a.i + i) + 1] = Math.round((lit[j0 * n + i0] + lit[j0 * n + i] + lit[j0 * n + i1] + lit[j * n + i0] + lit[j * n + i] + lit[j * n + i1] + lit[j1 * n + i0] + lit[j1 * n + i] + lit[j1 * n + i1]) * 28.33); } if ((j & 127) === 127) yield; }
}
export function createShade(C) {
  const { THREE, U } = C, places = layoutOf(C.areas), stat = { state: 'none', ms: 0, sweeps: 0 }; let H = null, tex = null, asked = null, busy = false, turn = 0, of = null, spare = null;
  const off = (a, b) => 1 - (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > SHADE.stale ** 2 / 2;
  async function sweep(sun, t) { busy = true; const t0 = performance.now(), out = spare || new Uint8Array(2 * SHADE.side * SHADE.rows); spare = null; try { for (const a of places) await C.run(sweepSteps(H, a, sun, out)); if (t !== turn) return; if (!tex) { tex = new THREE.DataTexture(out, SHADE.side, SHADE.rows, THREE.RGFormat, THREE.UnsignedByteType); Object.assign(tex, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 }); U.uShade.value = tex; U.uShadeOf.value.set(SHADE.step, SHADE.side, SHADE.rows, 255 * SHADE.high); places.forEach((a, i) => U.uShadeAt.value[i].set(a.x, a.y, a.n * SHADE.step, a.i)); } else { spare = tex.image.data; tex.image.data = out; } tex.needsUpdate = true; of = sun; stat.state = 'ready'; stat.sweeps++; stat.ms = Math.round(performance.now() - t0); } finally { busy = false; } }
  return {
    want(files) { if (asked) return asked; const t = ++turn; stat.state = 'building'; return asked = files().then(async f => { const h = await C.run(heightSteps(f, places, C)); if (t === turn) H = h; }).catch(e => { if (t !== turn) return; stat.state = 'failed'; asked = null; stat.error = String(e).slice(0, 160); }); },
    look(sun, k, moving) { const up = sun[2] > 0.02, fresh = Boolean(tex && of && !off(sun, of)); if (H && up && !busy && !moving && !fresh) sweep([...sun], turn).catch(() => {}); stat.fresh = fresh || !up; U.uShadeK.value = fresh && up ? k : 0; },
    ready: () => stat.state === 'ready', forget() { turn++; tex?.dispose(); tex = H = asked = of = spare = null; busy = false; U.uShade.value = null; U.uShadeK.value = 0; Object.assign(stat, { state: 'none', ms: 0, sweeps: 0 }); }, debug: () => ({ ...stat, share: U.uShadeK.value }),
  };
}
