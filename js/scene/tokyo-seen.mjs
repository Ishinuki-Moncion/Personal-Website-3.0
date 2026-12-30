const BIN = 0.02 * Math.PI / 180, N = Math.round(2 * Math.PI / BIN);

export const blocksOf = (d, top, keep = () => true) => ({ n: d.n, ringStart: d.ringStart, vertStart: d.vertStart, xy: d.xy, height: d.height, top, keep });

export function* seenSteps(eyes, parts, { vex = 1, fall = () => 0 } = {}) {
  const seen = parts.map(p => new Uint8Array(p.n)), idx = [], from = [];
  parts.forEach((p, f) => { for (let b = 0; b < p.n; b++) if (p.keep(b)) { from.push(f); idx.push(b); } });
  yield;
  const m = idx.length, K = 1 << 20, near = new Float64Array(m), far = new Float64Array(m), from0 = new Int32Array(m), to1 = new Int32Array(m), shows = new Float32Array(m), hides = new Float32Array(m), line = new Float32Array(N);
  for (const [ex, ey, ez] of eyes) {
    for (let i = 0; i < m; i++) {
      if ((i & 511) === 511) yield;
      const p = parts[from[i]], b = idx[i], v0 = p.vertStart[p.ringStart[b]], v1 = p.vertStart[p.ringStart[b] + 1], x0 = p.xy[2 * v0] - ex, y0 = p.xy[2 * v0 + 1] - ey, r0 = Math.hypot(x0, y0) || 1, ux = x0 / r0, uy = y0 / r0;
      const top = p.top[b] * vex - ez + 1, low = p.height[b] * vex - ez - 1; let ox = p.xy[2 * v1 - 2] - ex, oy = p.xy[2 * v1 - 1] - ey, or = Math.sqrt(ox * ox + oy * oy), of = fall(ox + ex, oy + ey), oh = (low - of) / Math.max(or, 1);
      let begins = Infinity, show = -Infinity, turn = 0, farL = 0, farR = 0, hideL = Infinity, hideR = Infinity, a0 = 0, a1 = 0;
      for (let v = v0; v < v1; v++) {
        const x = p.xy[2 * v] - ex, y = p.xy[2 * v + 1] - ey, r = Math.sqrt(x * x + y * y), f = fall(x + ex, y + ey), h = (low - f) / Math.max(r, 1), dx = x - ox, dy = y - oy, l = dx * dx + dy * dy, t = l > 0 ? -(ox * dx + oy * dy) / l : 0, c = ox * y - oy * x;
        let n = r < or ? r : or, w = h < oh ? h : oh, u = (top - f) / Math.max(r, 1);
        if (t > 0 && t < 1) { n = Math.abs(c) / Math.sqrt(l); const g = of + t * (f - of), m = Math.max(n, 1), hn = (low - g) / m, un = (top - g) / m; if (hn < w) w = hn; if (un > u) u = un; }
        if (n < begins) begins = n; if (u > show) show = u; turn += c; const e = r > or ? r : or; if (c > 0) { if (e > farL) farL = e; if (w < hideL) hideL = w; } else { if (e > farR) farR = e; if (w < hideR) hideR = w; }
        const along = x * ux + y * uy, side = x * uy - y * ux, a = along > 20 * Math.abs(side) ? side / along : Math.atan2(side, along);
        if (a < a0) a0 = a; if (a > a1) a1 = a; ox = x; oy = y; or = r; of = f; oh = h;
      }
      const at = (Math.atan2(x0, y0) + Math.PI) / BIN, front = turn > 0 ? farR : farL; shows[i] = show; hides[i] = front ? (turn > 0 ? hideR : hideL) : -1e9;
      from0[i] = Math.floor(at + a0 / BIN); to1[i] = Math.floor(at + a1 / BIN); near[i] = Math.floor(begins * 16) * K + i; far[i] = Math.ceil(front * 16) * K + i;
    }
    yield; near.sort(); yield; far.sort(); line.fill(-1e9); yield;
    for (let k = 0, q = 0; k < m; k++) {
      if ((k & 511) === 511) yield;
      const i = near[k] % K, d = Math.floor(near[k] / K);
      for (; q < m && Math.floor(far[q] / K) < d; q++) { const o = far[q] % K, h = hides[o]; for (let j = from0[o] + 1; j < to1[o]; j++) { const w = ((j % N) + N) % N; if (h > line[w]) line[w] = h; } }
      const f = from[i], b = idx[i]; if (!seen[f][b]) for (let j = from0[i]; j <= to1[i]; j++) if (shows[i] > line[((j % N) + N) % N]) { seen[f][b] = 1; break; }
    }
  }
  return seen;
}
