/* What an eye that stays where it is can never see of a city of upright blocks: whatever stands wholly behind something nearer.
 * Pure (no three.js, no DOM; tests/unit/tokyo-seen.test.mjs holds it against a brute-force walk along every line of sight).
 *
 * A block standing on the ground covers each line of sight from its foot up to its roof, so a farther block is hidden exactly
 * when its roofline lies no higher than the highest roofline passed so far in that direction. So: walk outward from the eye,
 * nearest block first, and keep one number a bearing (BIN), the highest line of sight covered so far. Every rounding errs
 * toward SEEN: a block shows up to its farthest corner's line and hides only up to its nearest corner's, a tower on a podium
 * hides with its podium alone, and a block counts as seen if it shows in any bearing it touches, from any of the eyes.
 *
 * The opening view of the Tokyo level (tokyo3d.mjs) turns on one spot and is walked a little by the cursor's follow: its eyes
 * are the corners of that walk. From there more than half of the blocks in the view are never seen, and are not built. */

const BIN = 0.02 * Math.PI / 180, N = Math.round(2 * Math.PI / BIN);

/** The blocks of one city file as this module reads them: { n, ringStart, vertStart, xy, height (what hides), top (what shows) }.
    keep(b): those that are to be looked at at all. */
export const blocksOf = (d, top, keep = () => true) => ({ n: d.n, ringStart: d.ringStart, vertStart: d.vertStart, xy: d.xy, height: d.height, top, keep });

/** A generator (it yields every few hundred blocks). parts: blocksOf, up to a few files; returns a Uint8Array a part, 1 where a
    block is seen. eyes: [x, y, z]; vex: the heights' exaggeration; fall(x, y): how far the bent ground lies under the plane there. */
export function* seenSteps(eyes, parts, { vex = 1, fall = () => 0 } = {}) {
  const seen = parts.map(p => new Uint8Array(p.n)), idx = [], from = [];
  parts.forEach((p, f) => { for (let b = 0; b < p.n; b++) if (p.keep(b)) { from.push(f); idx.push(b); } });
  yield;
  const m = idx.length, order = new Float64Array(m), line = new Float32Array(N), K = 1 << 20;
  for (const [ex, ey, ez] of eyes) {
    for (let i = 0; i < m; i++) { const p = parts[from[i]], v = 2 * p.vertStart[p.ringStart[idx[i]]]; order[i] = Math.floor(Math.hypot(p.xy[v] - ex, p.xy[v + 1] - ey) * 4) * K + i; }
    yield;
    order.sort(); line.fill(-1e9);
    yield;
    for (let k = 0; k < m; k++) {
      if ((k & 511) === 511) yield;
      const i = order[k] % K, p = parts[from[i]], b = idx[i], v0 = p.vertStart[p.ringStart[b]], v1 = p.vertStart[p.ringStart[b] + 1];
      const x0 = p.xy[2 * v0] - ex, y0 = p.xy[2 * v0 + 1] - ey, r0 = Math.hypot(x0, y0) || 1, ux = x0 / r0, uy = y0 / r0;
      let near = r0, far = r0, a0 = 0, a1 = 0;   // its extent in distance, and in bearing about its first corner (small angles: their tangent)
      for (let v = v0 + 1; v < v1; v++) {
        const x = p.xy[2 * v] - ex, y = p.xy[2 * v + 1] - ey, along = x * ux + y * uy, a = (x * uy - y * ux) / Math.max(along, 1), r = Math.hypot(x, y);
        if (r < near) near = r; if (r > far) far = r; if (a < a0) a0 = a; if (a > a1) a1 = a;
      }
      const g = -fall(p.xy[2 * v0], p.xy[2 * v0 + 1]) - ez, roof = g + p.top[b] * vex + 1, cover = g + p.height[b] * vex - 1;
      const shows = roof < 0 ? roof / far : roof / Math.max(near, 1), hides = cover < 0 ? cover / Math.max(near, 1) : cover / far, at = (Math.atan2(x0, y0) + Math.PI) / BIN;
      const i0 = Math.floor(at + a0 / BIN), i1 = Math.floor(at + a1 / BIN);
      if (!seen[from[i]][b]) for (let j = i0; j <= i1; j++) if (shows > line[((j % N) + N) % N]) { seen[from[i]][b] = 1; break; }
      for (let j = i0 + 1; j < i1; j++) { const q = ((j % N) + N) % N; if (hides > line[q]) line[q] = hides; }   // only the bearings it fills from edge to edge
    }
  }
  return seen;
}
