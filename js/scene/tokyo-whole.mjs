export const WHOLE = { side: 512, rows: 256, tile: 700, px: 1.3, pxAt: 5, r: 280, verts: 30 };
export const CAP = WHOLE.side * WHOLE.rows;
export const SIZES = [0, 4, 5, 6, 7, 8, 9, 10, 11.5, 13, 15, 17.5, 20.5, 24, 28, 33, 40, 50, 65, 90, 130, 200];
export const BEYOND = { cell: 50, way: 60, reach: 9000, not: [[-2800, -1e6, 7600, -400]], most: 40, from: 8 };
export const LONG = 16, ROOF = 16, STANDS = 31, MODEL = 32;
export const GARDEN = { area: 3000, high: 7.5, use: 15 };

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
const area2 = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; };
export function piecesOf(outer, holes, triangulate) {
  if (outer.length === 4 && !holes.length && cross(outer[0], outer[1], outer[2]) >= 0 && cross(outer[1], outer[2], outer[3]) >= 0 && cross(outer[2], outer[3], outer[0]) >= 0 && cross(outer[3], outer[0], outer[1]) >= 0) return [[...outer, 15]];
  const V = outer.slice(), ring = outer.map(() => 0), from = [0], out = []; for (const h of holes) { from.push(V.length); for (const p of h) { V.push(p); ring.push(from.length - 1); } } from.push(V.length);
  const wall = (a, b) => { const r = ring[a]; if (a === b || ring[b] !== r) return false; const o = from[r], n = from[r + 1] - o; let i = a - o; for (let s = 0; s < 5; s++) { i = (i + 1) % n; if (o + i === b) return true; const p = V[a], q = V[b], m = V[o + i], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (Math.abs((q[0] - p[0]) * (m[1] - p[1]) - (q[1] - p[1]) * (m[0] - p[0])) > 0.6 * L || (m[0] - p[0]) * (q[0] - p[0]) + (m[1] - p[1]) * (q[1] - p[1]) < 0) return false; } return false; };
  const tris = triangulate(outer, holes).map(t => (cross(V[t[0]], V[t[1]], V[t[2]]) < 0 ? [t[0], t[2], t[1]] : t)), of = new Map(), used = new Uint8Array(tris.length), key = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);
  tris.forEach((t, i) => { for (let j = 0; j < 3; j++) { const k = key(t[j], t[(j + 1) % 3]), l = of.get(k); if (l) l.push(i); else of.set(k, [i]); } });
  for (let i = 0; i < tris.length; i++) {
    if (used[i]) continue; used[i] = 1; const t = tris[i]; let Q = null;
    for (let j = 0; j < 3 && !Q; j++) {
      const a = t[j], b = t[(j + 1) % 3], c = t[(j + 2) % 3]; if (wall(a, b)) continue;
      for (const n of of.get(key(a, b))) { if (n === i || used[n]) continue; const w = tris[n].find(v => v !== a && v !== b), q = [c, a, w, b]; if (w === undefined || !q.every((v, z) => cross(V[v], V[q[(z + 1) % 4]], V[q[(z + 2) % 4]]) >= 0)) continue; used[n] = 1; Q = q; break; }
    }
    Q ||= [t[0], t[1], t[2], t[2]]; let marks = 0; for (let z = 0; z < 4; z++) if (wall(Q[z], Q[(z + 1) % 4])) marks |= 1 << z;
    out.push([V[Q[0]], V[Q[1]], V[Q[2]], V[Q[3]], marks]);
  }
  return out;
}
export function* packSteps(files, { VEX, TOWER, PACK, triangulate }) {
  const T = WHOLE.tile, all = files.reduce((n, f) => n + f.d.n, 0), tileOf = new Uint32Array(all), size = new Float32Array(all), wide = new Uint8Array(all), names = new Map(), box = [], spots = [], where = files.map(({ d }) => ({ first: new Uint32Array(d.n), count: new Uint16Array(d.n) })); let at = 0;
  const isTower = (d, b) => d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min;
  for (const { d } of files) for (let b = 0; b < d.n; b++, at++) {
    if ((b & 1023) === 1023) yield; const v0 = d.vertStart[d.ringStart[b]], v1 = d.vertStart[d.ringStart[b] + 1], X = d.xy; let x = 0, y = 0, a = 0; for (let v = v0, w = v1 - 1; v < v1; w = v++) { x += X[2 * v]; y += X[2 * v + 1]; a += X[2 * w] * X[2 * v + 1] - X[2 * v] * X[2 * w + 1]; }
    x /= v1 - v0; y /= v1 - v0; const k = (Math.floor(x / T) + 512) * 1024 + Math.floor(y / T) + 512, top = (isTower(d, b) ? d.peak[b] : d.height[b]) * VEX; let t = names.get(k); if (t === undefined) { names.set(k, t = names.size); box.push([1e9, 1e9, -1e9, -1e9, 0, 0, 0, Math.floor(x / T), Math.floor(y / T)]); spots.push(new Uint8Array(49)); }
    const B = box[t]; for (let v = v0; v < v1; v++) { const p = X[2 * v], q = X[2 * v + 1]; if (p < B[0]) B[0] = p; if (q < B[1]) B[1] = q; if (p > B[2]) B[2] = p; if (q > B[3]) B[3] = q; } { const S = spots[t], q = 7 * Math.min(6, Math.floor((y - B[8] * T) / 100)) + Math.min(6, Math.floor((x - B[7] * T) / 100)); if (S[q] < 255) S[q]++; } if (top > B[4]) B[4] = top; B[5] += Math.abs(a) / 2; if (d.height[b] > 30) B[6]++;
    tileOf[at] = t; size[at] = Math.max(top, Math.sqrt(Math.abs(a) / 2)); wide[at] = Math.abs(a) / 2 > GARDEN.area ? 1 : 0;
  }
  const step = 0.25, bins = 2048, bin = i => bins - 1 - Math.min(bins - 1, Math.floor(size[i] / step)), byBin = new Uint32Array(bins + 1), once = new Uint32Array(all), order = new Uint32Array(all); for (let i = 0; i < all; i++) byBin[bin(i) + 1]++; for (let i = 0; i < bins; i++) byBin[i + 1] += byBin[i]; for (let i = 0; i < all; i++) once[byBin[bin(i)]++] = i; yield;
  const byTile = new Uint32Array(box.length + 1); for (let i = 0; i < all; i++) byTile[tileOf[i] + 1]++; for (let i = 0; i < box.length; i++) byTile[i + 1] += byTile[i]; const to = byTile.slice(); for (let i = 0; i < all; i++) { const h = once[i]; order[to[tileOf[h]]++] = h; } yield;
  const chunks = [], tiles = [], starts = []; { let n = 0; for (const { d } of files) { starts.push(n); n += d.n; } } let pieces = 0, since = 0, X = new Uint32Array(4 * CAP), N = 0; const u16 = v => (v + 32768) & 65535, grid = v => Math.round(v / PACK.xy), held = new Uint8Array(CAP);
  for (let t = 0; t < box.length; t++) {
    const B = box[t], cuts = new Uint32Array(SIZES.length); let s = SIZES.length - 1; N = 0; held.fill(0);
    for (let o = byTile[t]; o < byTile[t + 1]; o++) {
      const i = order[o]; let f = files.length - 1; while (starts[f] > i) f--; const { d, low } = files[f], b = i - starts[f], tower = isTower(d, b), own = d.use ? d.use[b] : 0, use = (own & 240) | (!tower && d.height[b] <= GARDEN.high && wide[i] ? GARDEN.use : (own & 15) === GARDEN.use ? 0 : own & 15), seed = Math.floor(((b * 2654435761 + (low ? 7919 : 0)) % 4294967296) / 65536);
      while (s >= 0 && size[i] < SIZES[s]) cuts[s--] = N;
      const start = N, top = Math.min(255, Math.round((tower ? d.peak[b] : d.height[b]) / 2)), parts = [];
      for (let r = d.ringStart[b]; r < d.ringStart[b + 1]; r++) { const g = []; for (let v = d.vertStart[r]; v < d.vertStart[r + 1]; v++) g.push([grid(d.xy[2 * v]), grid(d.xy[2 * v + 1])]); if (area2(g) > 0) parts.push([g, []]); else if (parts.length) parts.at(-1)[1].push(g); }
      const put = (list, z) => { const h = Math.round((z * VEX) / PACK.z); for (const p of list) {
        const [a] = p, D = [1, 2, 3].map(j => [p[j][0] - a[0], p[j][1] - a[1]]), long = tower || D.some(v => Math.abs(v[0]) > 127 || Math.abs(v[1]) > 127), n = 4 * N; X[n] = u16(a[0]) | (u16(a[1]) << 16); X[n + 3] = seed | (h << 16);
        X[n + 2] = (((p[4] | (long ? LONG : 0)) << 24) | (use << 16) | (long ? 0 : (D[2][0] + 128) | ((D[2][1] + 128) << 8))) >>> 0; N++; pieces++;
        if (long) { X[n + 1] = 0; for (let j = 0; j < 3; j++) X[n + 4 + j] = u16(D[j][0]) | (u16(D[j][1]) << 16); X[n + 7] = top; held[N++] = STANDS; } else X[n + 1] = (D[0][0] + 128) | ((D[0][1] + 128) << 8) | ((D[1][0] + 128) << 16) | ((D[1][1] + 128) << 24);
      } };
      for (const [g, holes] of parts) put(piecesOf(g, holes, triangulate), d.height[b]);
      if (tower && parts.length) {
        const g = parts[0][0]; let x = 0, y = 0; for (const p of g) { x += p[0]; y += p[1]; } x /= g.length; y /= g.length; const r = g.map(p => [Math.round(x + (p[0] - x) * TOWER.inset), Math.round(y + (p[1] - y) * TOWER.inset)]); if (area2(r) > 0) put(piecesOf(r, [], triangulate), d.peak[b]);
      }
      where[f].first[b] = start; where[f].count[b] = N - start; if ((since += N - start) > 700) { since = 0; yield; }
    }
    while (s >= 0) cuts[s--] = N; if (N > CAP) throw new Error('a tile of ' + N + ' pieces');
    let C = chunks.at(-1); if (!C || C.used + N > CAP) chunks.push(C = { data: new Uint32Array(4 * CAP), base: new Uint8Array(CAP), used: 0 }); const first = C.used; C.data.set(X.subarray(0, 4 * N), 4 * first); C.base.set(held.subarray(0, N), first); C.used += N;
    for (let o = byTile[t], g = (chunks.length - 1) * CAP + first; o < byTile[t + 1]; o++) { let f = files.length - 1; while (starts[f] > order[o]) f--; where[f].first[order[o] - starts[f]] += g; }
    tiles.push({ chunk: chunks.length - 1, first, x: (B[0] + B[2]) / 2, y: (B[1] + B[3]) / 2, r: Math.hypot(B[2] - B[0], B[3] - B[1]) / 2, top: B[4], cuts, cover: B[5] / (T * T), tall: B[6], cell: [B[7], B[8]], even: spots[t].reduce((n, v) => n + (v > 11), 0) });
  }
  for (const c of chunks) { const n = Math.ceil(c.used / WHOLE.side) * WHOLE.side; if (n < CAP) { c.data = c.data.slice(0, 4 * n); c.base = c.base.slice(0, n); } }
  return { chunks, tiles, where, houses: all, pieces, unit: PACK.xy };
}
export function* beyondSteps(files, tiles, wet, ways = [], tracks = []) {
  const C = BEYOND.cell, T = WHOLE.tile; let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const t of tiles) { a = Math.min(a, t.x - t.r); b = Math.min(b, t.y - t.r); c = Math.max(c, t.x + t.r); d = Math.max(d, t.y + t.r); }
  const x0 = Math.floor((a - BEYOND.reach) / T) * T, y0 = Math.floor((b - BEYOND.reach) / T) * T, n = Math.ceil((Math.max(c - a, d - b) + 2 * BEYOND.reach) / C) + 7, at = (x, y) => Math.floor((y - y0) / C) * n + Math.floor((x - x0) / C); let M = new Uint8Array(n * n);
  for (const { d } of files) for (let h = 0; h < d.n; h++) { const v = 2 * d.vertStart[d.ringStart[h]]; M[at(d.xy[v], d.xy[v + 1])] = 1; if ((h & 16383) === 16383) yield; }
  const grow = function* (m, v) { const o = m.slice(); for (let j = 1; j < n - 1; j++) { for (let p = j * n + 1, e = p + n - 2; p < e; p++) if (m[p] === v) o[p - 1] = o[p + 1] = o[p - n] = o[p + n] = v; if ((j & 255) === 255) yield; } yield; return o; };
  for (const v of [1, 1, 1, 1, 0, 0, 0, 0]) M = yield* grow(M, v);
  const out = new Uint8Array(n * n), go = []; for (let i = 0; i < n; i++) for (const p of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (!out[p]) { out[p] = 1; go.push(p); } let steps = 0; while (go.length) { if ((++steps & 65535) === 0) yield; const p = go.pop(), i = p % n; for (const q of [i ? p - 1 : -1, i < n - 1 ? p + 1 : -1, p - n, p + n]) if (q >= 0 && q < n * n && !out[q] && !M[q]) { out[q] = 1; go.push(q); } } yield;
  const data = (yield* grow(yield* grow(out, 1), 1)).map(v => 255 * v); yield; for (const [e, f, g, h] of BEYOND.not) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * C, y = y0 + (j + 0.5) * C; if (x > e && x < g && y > f && y < h) data[j * n + i] = 0; }
  const near = [new Uint8Array(n * n), new Uint8Array(n * n)], D = BEYOND.way; let done = 0; for (const [k0, set] of [ways, tracks].entries()) for (const l of set) for (let s = 1; s < l.length; s++) {
    const [ax, ay] = l[s - 1], ux = l[s][0] - ax, uy = l[s][1] - ay, L = ux * ux + uy * uy || 1, i0 = Math.max(0, Math.floor((Math.min(ax, ax + ux) - D - x0) / C)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, ax + ux) + D - x0) / C)), j0 = Math.max(0, Math.floor((Math.min(ay, ay + uy) - D - y0) / C)), j1 = Math.min(n - 1, Math.floor((Math.max(ay, ay + uy) + D - y0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const p = x0 + (i + 0.5) * C - ax, q = y0 + (j + 0.5) * C - ay, k = Math.max(0, Math.min(1, (p * ux + q * uy) / L)), v = 255 * (1 - Math.hypot(p - k * ux, q - k * uy) / D), o = j * n + i; if (v > near[k0][o]) near[k0][o] = v; } if ((++done & 255) === 255) yield;
  }
  const both = new Uint8Array(4 * n * n); for (let i = 0; i < n * n; i++) { both[4 * i] = data[i]; both[4 * i + 1] = near[0][i]; both[4 * i + 2] = near[1][i]; } yield;
  const own = tiles.map((t, i) => ({ t, i, n: t.cuts[0] })).filter(({ t }) => t.cover > 0.3 && t.tall < 14 && t.r > 0.62 * T && t.r < 0.82 * T).sort((p, q) => q.t.even - p.t.even || p.t.tall - q.t.tall).slice(0, BEYOND.from).map(o => o.i), echoes = []; if (!own.length) return { x: x0, y: y0, side: n * C, n, data: both, echoes };
  for (let j = 0; (j + 1) * T <= n * C; j++) { for (let i = 0; (i + 1) * T <= n * C; i++) { const X = x0 + i * T, Y = y0 + j * T; let k = 0; for (let v = 50; v < T; v += 100) for (let u = 50; u < T; u += 100) if (data[at(X + u, Y + v)] && !wet(X + u, Y + v)) k++; if (k < 3) continue;
    const s = ((i * 374761393 + j * 668265263) >>> 0) % 4294967296, of = own[(i + 3 * j + (s >>> 28 & 1)) % own.length], t = tiles[of]; echoes.push({ x: X + T / 2, y: Y + T / 2, turn: (s >>> 13) & 3, of, r: t.r, top: t.top, cuts: t.cuts }); } if ((j & 7) === 7) yield; }
  return { x: x0, y: y0, side: n * C, n, data: both, echoes };
}
export function* builtSteps(city, file, list, faces) {
  const w = city.where[file], at = [], has = [], one = h => {
    for (let p = w.first[h], e = p + w.count[h]; p < e; p++) {
      const C = city.chunks[Math.floor(p / CAP)], i = p % CAP; if (C.base[i]) continue; const X = C.data, n = 4 * i, g = X[n + 1], b = X[n + 2], marks = b >>> 24, long = marks & LONG, s = v => [(v & 65535) - 32768, (v >>> 16) - 32768], [x, y] = s(X[n]), o = [[0, 0], ...(long ? [s(X[n + 4]), s(X[n + 5]), s(X[n + 6])] : [[(g & 255) - 128, ((g >>> 8) & 255) - 128], [((g >>> 16) & 255) - 128, (g >>> 24) - 128], [(b & 255) - 128, ((b >>> 8) & 255) - 128]])]; let m = ROOF;
      for (let j = 0; j < 4; j++) { if (!((marks >> j) & 1)) { m |= 1 << j; continue; } const p0 = o[j], p1 = o[(j + 1) & 3], dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy); if (L < 0.02 || faces(dy / L, -dx / L, (x + p0[0] + dx / 2) * city.unit, (y + p0[1] + dy / 2) * city.unit)) m |= 1 << j; }
      at.push(p); has.push(m);
    }
  };
  let k = 0; if (list instanceof Uint8Array) { for (let h = 0; h < list.length; h++) if (list[h]) { one(h); if ((++k & 511) === 511) yield; } } else for (const h of list) { one(h); if ((++k & 511) === 511) yield; }
  return [Uint32Array.from(at), Uint8Array.from(has)];
}
export function reachOf(f, k = 0) { let a = 0, b = Math.PI * 0.75; for (let i = 0; i < 24; i++) { const m = (a + b) / 2, c = Math.cos(m), w = c + (1 - c) * k; if (w > 1e-3 && (f * Math.sin(m)) / w < 1.04) a = m; else b = m; } return a; }
export function tilesFor(tiles, cam, { bk = 0, fo = [0, 0], px = WHOLE.px, r = WHOLE.r }, out) {
  const edge = reachOf(cam.f, cam.k), p = cam.pos, F = cam.F, per = px / (cam.f * r);
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i], dx = t.x - p[0], dy = t.y - p[1], dz = t.top / 2 - bk * ((t.x - fo[0]) ** 2 + (t.y - fo[1]) ** 2) - p[2], D = Math.hypot(dx, dy, dz), R = t.r + t.top / 2; out[i] = 0;
    if (D > R && Math.acos(Math.max(-1, Math.min(1, (dx * F[0] + dy * F[1] + dz * F[2]) / D))) > edge + Math.asin(R / D)) continue;
    const need = Math.max(0, D - R) * per; let s = 0; while (s + 1 < SIZES.length && SIZES[s + 1] <= need) s++; out[i] = t.cuts[s];
  }
  return 8.5 / per;
}

export const VARY = 'varying vec4 vB; varying vec2 vN; varying float vT; varying vec3 vP; varying vec3 vU; varying float vHid;', PACKED = 'varying vec3 vP; varying vec2 vW; flat varying uvec2 vF;';
const packed = lit => { const i = lit.lastIndexOf('void main(){'); return `${lit.slice(0, i).replace(VARY, `${PACKED}
      vec4 vB; vec2 vN; float vT; vec3 vU; float vHid;
      void unpacked(){ uint s = (vF.y >> 4u) & 15u; vN = (vec2(float(vF.x & 255u), float((vF.x >> 8u) & 255u)) - 127.0) / 127.0; vB = vec4(vW.x, 0.0, float(vF.x >> 16u) / 65536.0, float((vF.y >> 20u) & 1u)); vT = vW.y; vU = vec3(float(vF.y & 15u), s > 0u ? 2.4 + 0.25 * float(s) : 0.0, float((vF.y >> 8u) & 4095u) * 2.0); vHid = float(vF.y >> 21u); }`)}void main(){ unpacked();${lit.slice(i + 12)}`; };

const VERT = ({ VEX, PACK, FAMILY }) => `
  uniform highp usampler2D uPieces; uniform highp sampler2D uMask; uniform float uRise, uAgain;
  uniform vec4 uEcho[${BEYOND.most}], uBox, uGBox; uniform vec2 uFrom; uniform sampler2D uMasks, uWater, uPark;   // uAgain: 1 where this tile stands a second time; uEcho: there (its middle), turned by how many quarters
  vec2 spun(vec2 p, float r){ return r < 0.5 ? p : r < 1.5 ? vec2(-p.y, p.x) : r < 2.5 ? -p : vec2(p.y, -p.x); }
  /* may a house stand at g: on land past the wards, clear of water, parks and main roads, and not on one of ours */
  bool free(vec2 g){
    vec3 b = texture2D(uOut, (g - uOutBox.xy) / uOutBox.zw).rgb; if (b.r < 0.5 || max(b.g, b.b) > 0.60) return false; vec2 c = (g - uBox.xy) / (uBox.zw - uBox.xy); vec4 m = texture2D(uMasks, clamp(vec2(c.x, 1.0 - c.y), 0.0, 1.0)); if (m.r > 0.3 || m.a > 0.52) return false;   // (a park from where the ground draws one: tokyo-relight.mjs parkK. Kept off from 0.3 on, a strip along every small river had been neither park nor town)
   
    vec2 u = vec2((g.x - uGBox.x) / (uGBox.z - uGBox.x), (uGBox.w - g.y) / (uGBox.w - uGBox.y)); if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0 && (texture2D(uWater, u).r * 127.5 - 64.0 < 9.0 || texture2D(uPark, u).r > 0.5)) return false;
    vec2 k = (g - uCity.xy) / (uCity.zw - uCity.xy), d = vec2(11.0) / (uCity.zw - uCity.xy); if (k.x < 0.0 || k.x > 1.0 || k.y < 0.0 || k.y > 1.0) return true; return builtOf(texture2D(uCov, k)) + builtOf(texture2D(uCov, k + vec2(d.x, 0.0))) + builtOf(texture2D(uCov, k - vec2(d.x, 0.0))) + builtOf(texture2D(uCov, k + vec2(0.0, d.y))) + builtOf(texture2D(uCov, k - vec2(0.0, d.y))) < 0.15;
  }
  ${PACKED}
  const uint FAM[16] = uint[16](${FAMILY.map((v, i) => `${i === GARDEN.use ? 0 : v}u`).join(', ')});
  ivec2 whole(uint v){ return ivec2(int(v & 65535u), int(v >> 16u)) - 32768; }
  void main(){
    int i = gl_VertexID / ${WHOLE.verts}, k = gl_VertexID - ${WHOLE.verts} * i, face = k / 6; k -= 6 * face; ivec2 at = ivec2(i % ${WHOLE.side}, i / ${WHOLE.side});
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vP = vec3(0.0); vW = vec2(0.0); vF = uvec2(0u);
    int has = int(texelFetch(uMask, at, 0).r * 255.0 + 0.5); if ((has & 31) == 31 || (has > 31 && uL2Fade > 0.999) || ((has >> face) & 1) == 1) return;   // it stands already, or this wall of it, or its roof (the fifth face); or its detailed model does
    uvec4 q = texelFetch(uPieces, at, 0); uint marks = q.b >> 24u; if (face < 4 && ((marks >> uint(face)) & 1u) == 0u) return;   // an edge inside the house
    float rise = 1.0; if (uRise < 1.0) { float due = 0.6 * fract(float(q.a & 65535u) * 0.3819); rise = smoothstep(due, due + 0.4, uRise); if (rise <= 0.0) return; }   // a city that came late: each house out of the ground in its own moment
    vec4 E = vec4(0.0); if (uAgain > 0.5) { E = uEcho[gl_InstanceID]; if (!free(spun(vec2(whole(q.r)) * ${PACK.xy.toFixed(3)} - uFrom, E.z) + E.xy)) return; }
    vec2 o[4]; o[0] = vec2(0.0); float h = float(q.a >> 16u) * ${PACK.z.toFixed(3)}, top = floor(h / ${(2 * VEX).toFixed(3)} + 0.5);
    if ((marks & ${LONG}u) != 0u) { uvec4 w = texelFetch(uPieces, ivec2((i + 1) % ${WHOLE.side}, (i + 1) / ${WHOLE.side}), 0); o[1] = vec2(whole(w.r)); o[2] = vec2(whole(w.g)); o[3] = vec2(whole(w.b)); top = float(w.a); }
    else { o[1] = vec2(float(q.g & 255u), float((q.g >> 8u) & 255u)) - 128.0; o[2] = vec2(float((q.g >> 16u) & 255u), float(q.g >> 24u)) - 128.0; o[3] = vec2(float(q.b & 255u), float((q.b >> 8u) & 255u)) - 128.0; }
    int c = 0; uint use = (q.b >> 16u) & 255u; float along = 0.0, up = 1.0; vec2 n = vec2(0.0);
    if (face == 4) c = k == 0 || k == 3 ? 0 : k == 1 ? 1 : k == 5 ? 3 : 2;
    else {
      int e = (face + 1) & 3; bool far = k == 1 || k == 2 || k == 4; c = far ? e : face; up = k == 2 || k > 3 ? 1.0 : 0.0; for (int j = 0; j < face; j++) along += length(o[j + 1] - o[j]);
      vec2 d = o[e] - o[face]; float L = length(d); if (L < 0.01) return; if (far) along += L; n = floor(vec2(d.y, -d.x) / L * 127.0 + 0.5);
    }
    vec3 pw = vec3((vec2(whole(q.r)) + o[c]) * ${PACK.xy.toFixed(3)}, h * up * rise); if (uAgain > 0.5) { pw.xy = spun(pw.xy - uFrom, E.z) + E.xy; n = spun(n, E.z); } vec3 cc = camOf(pw);
    uvec2 to = uvec2(ivec2(n) + 127); vF = uvec2(to.x | (to.y << 8u) | ((q.a & 65535u) << 16u), ((use & 15u) == ${GARDEN.use}u && face == 4 ? 7u : FAM[use & 15u]) | ((use >> 4u) << 4u) | (uint(top) << 8u) | (face == 4 ? ${1 << 20}u : 0u) | (has > 31 ? ${1 << 21}u : 0u));
    vW = vec2(floor(along * ${(PACK.xy / PACK.u).toFixed(3)} + 0.5) * ${PACK.u.toFixed(3)}, length(cc)); vP = pw;
    gl_Position = clipOf(cc);
  }`;

export function cornersOf({ data, base }, first, n) {
  const upTo = new Uint32Array(n + 1), faces = i => (base[first + i] === STANDS ? 0 : ((data[4 * (first + i) + 2] >>> 24) & 15) | 16), AT = [0, 1, 2, 0, 2, 5]; for (let i = 0; i < n; i++) { let k = 0; for (let b = faces(i); b; b >>= 1) k += b & 1; upTo[i + 1] = upTo[i] + 6 * k; }
  const list = new Uint32Array(upTo[n]); let at = 0; for (let i = 0; i < n; i++) { const has = faces(i), v = WHOLE.verts * (first + i); for (let f = 0; f < 5; f++) if ((has >> f) & 1) for (let j = 0; j < 6; j++) list[at++] = v + 6 * f + AT[j]; } return { list, upTo };
}

function follow(renderer) { const { first, count, n } = this.userData.tiles; if (n < 2) return; const gl = renderer.getContext(), all = gl.getExtension('WEBGL_multi_draw'); if (all) all.multiDrawArraysWEBGL(gl.TRIANGLES, first, 1, count, 1, n - 1); else for (let i = 1; i < n; i++) gl.drawArrays(gl.TRIANGLES, first[i], count[i]); }

export function createWhole(C) {
  const { THREE, U, root } = C, group = new THREE.Group(), mats = [], far = { mats: [], meshes: [], tex: [], counts: null, of: new Map(), there: false }; group.visible = false; root.add(group);
  let city = null, meshes = [], masks = [], counts = null, turn = 0, state = 'none', bytes = 0, wanted = null, asked = null, built = new WeakMap(); const rise = { value: 1 };
  const stat = { ms: 0, houses: 0, pieces: 0, tiles: 0, drawn: 0, shown: 0 }, all = it => { let r = it.next(); while (!r.done) r = it.next(); return r.value; };
  const tex = (data, format, type) => { const t = new THREE.DataTexture(data, WHOLE.side, data.length / (type === THREE.UnsignedIntType ? 4 : 1) / WHOLE.side, format, type); Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, unpackAlignment: 1, needsUpdate: true }); return t; };
  const text = C.GLSL + VERT(C), light = packed(C.lit), none = { value: Array.from({ length: BEYOND.most }, () => new THREE.Vector4()) }, stood = { value: new THREE.Vector2() };
  const drawn = own => new THREE.ShaderMaterial({ uniforms: { ...U, ...C.maps, uRise: rise, uPieces: { value: null }, uMask: { value: null }, ...own }, vertexShader: text, fragmentShader: light, depthWrite: true, depthTest: true, side: THREE.FrontSide }), material = i => (mats[i] ??= drawn({ uAgain: { value: 0 }, uEcho: none, uFrom: stood }));
  function mark(of) {
    wanted = of; if (state !== 'ready') return; masks.forEach((t, i) => t.image.data.set(city.chunks[i].base));
    for (const [file, list, m] of of()) {
      const w = city.where[file]; if (!w) continue;
      if (typeof m === 'function') { let b = built.get(list); if (!b) built.set(list, b = all(builtSteps(city, file, list, m))); const [at, has] = b; for (let i = 0; i < at.length; i++) masks[Math.floor(at[i] / CAP)].image.data[at[i] % CAP] |= has[i]; continue; }
      const one = h => { const n = w.count[h]; if (!n) return; const p = w.first[h], a = masks[Math.floor(p / CAP)].image.data, o = p % CAP; for (let i = 0; i < n; i++) a[o + i] |= m; }; if (list instanceof Uint8Array) { for (let h = 0; h < list.length; h++) if (list[h]) one(h); } else for (const h of list) one(h);
    }
    for (const t of masks) t.needsUpdate = true;
  }
  async function learn(sets) { const t = turn; if (city) for (const [file, list, m] of sets) if (typeof m === 'function' && !built.has(list) && city.where[file]) { const b = await C.run(builtSteps(city, file, list, m)); if (t !== turn) return; built.set(list, b); } }
  async function beyond(files, t) {
    const B = await C.run(beyondSteps(files, city.tiles, C.wet, C.ways, C.tracks)); if (t !== turn) return; const out = new THREE.DataTexture(B.data, B.n, B.n, THREE.RGBAFormat, THREE.UnsignedByteType); Object.assign(out, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true }); far.tex.push(out); far.echoes = B.echoes; far.counts = new Uint32Array(B.echoes.length); far.of = new Map(); const whole = new Map();
    for (const e of B.echoes) if (!far.of.has(e.of)) {
      const l = city.tiles[e.of], T = WHOLE.tile; if (!whole.has(l.chunk)) { const m = tex(city.chunks[l.chunk].base, THREE.RedFormat, THREE.UnsignedByteType); whole.set(l.chunk, m); far.tex.push(m); }
      const { list, upTo } = cornersOf(city.chunks[l.chunk], l.first, l.cuts[0]), index = new THREE.BufferAttribute(list, 1); bytes += list.byteLength;
      far.of.set(e.of, [0, 1, 2].map(s => { const i = 3 * far.of.size + s, mat = (far.mats[i] ??= drawn({ uAgain: { value: 1 }, uFrom: { value: new THREE.Vector2() }, uEcho: { value: Array.from({ length: BEYOND.most }, () => new THREE.Vector4()) } }));
        mat.uniforms.uPieces.value = mats[l.chunk].uniforms.uPieces.value; mat.uniforms.uMask.value = whole.get(l.chunk); mat.uniforms.uFrom.value.set((l.cell[0] + 0.5) * T, (l.cell[1] + 0.5) * T); const g = new THREE.InstancedBufferGeometry(); g.instanceCount = 1; g.setIndex(index); g.setDrawRange(0, 6); const m = new THREE.Mesh(g, mat); m.userData.upTo = upTo; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 5.4111; far.meshes.push(m); return m; }));
    }
    U.uOut.value = out; U.uOutBox.value.set(B.x, B.y, B.side, B.side); if (far.meshes.length) { if (C.compile) await C.compile(far.meshes[0]); if (t !== turn) return; for (const m of far.meshes) { await C.prime(m); if (t !== turn) return; } } for (const m of far.meshes) { m.visible = false; group.add(m); } far.there = far.meshes.length > 0; stat.echoes = B.echoes.length;
  }
  function aimFar(cam, more) {
    let n = 0; if (!far.there) return 0; tilesFor(far.echoes, cam, more, far.counts); const lists = new Map(); for (const k of far.of.keys()) lists.set(k, [[], [], []]);
    for (let i = 0; i < far.counts.length; i++) { const c = far.counts[i]; if (!c) continue; const e = far.echoes[i], all = e.cuts[0]; lists.get(e.of)[c > 0.45 * all ? 0 : c > 0.12 * all ? 1 : 2].push(i); }
    for (const [k, l] of lists) far.of.get(k).forEach((m, s) => { let a = l[s]; if (a.length > BEYOND.most) a = a.sort((p, q) => far.counts[q] - far.counts[p]).slice(0, BEYOND.most); m.visible = a.length > 0; if (!a.length) return; let c = 0; a.forEach((i, j) => { const e = far.echoes[i]; c = Math.max(c, far.counts[i]); m.material.uniforms.uEcho.value[j].set(e.x, e.y, e.turn, 0); }); m.geometry.instanceCount = a.length; m.geometry.setDrawRange(0, m.userData.upTo[c]); n += c * a.length; });
    return n;
  }
  async function build(files, t) {
    const t0 = performance.now(), p = await C.run(packSteps(files, { ...C, triangulate: (o, h) => { const v = l => l.map(q => new THREE.Vector2(q[0], q[1])); return THREE.ShapeUtils.triangulateShape(v(o), h.map(v)); } })); if (t !== turn) return;
    city = p; p.chunks.forEach((c, i) => { const u = material(i).uniforms; u.uPieces.value = tex(c.data, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); masks.push(u.uMask.value = tex(c.base.slice(), THREE.RedFormat, THREE.UnsignedByteType)); bytes += c.data.byteLength + c.base.byteLength; });
    p.chunks.forEach((c, i) => { const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, mats[i]), n = p.tiles.filter(l => l.chunk === i).length; g.setDrawRange(0, WHOLE.verts); m.userData.tiles = { first: new Int32Array(n), count: new Int32Array(n), n: 0 }; m.onAfterRender = follow; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 5.411; m.visible = false; meshes.push(m); });
    counts = new Uint32Array(p.tiles.length); if (wanted) await learn(wanted()); if (t !== turn) return;
    for (let i = 0; i < meshes.length; i++) { if (!i && C.compile) await C.compile(meshes[i]); if (t !== turn) return; await C.prime(meshes[i]); await C.rest(); if (t !== turn) return; }
    await beyond(files, t); if (t !== turn) return; for (const m of meshes) group.add(m); state = 'ready'; if (wanted) mark(wanted); Object.assign(stat, { houses: p.houses, pieces: p.pieces, tiles: p.tiles.length, ms: Math.round(performance.now() - t0) });
  }
  return {
    want(files) { if (asked) return asked; const t = ++turn; state = 'building'; return asked = files().then(f => (t === turn ? build(f, t) : null)).catch(e => { if (t !== turn) return; state = 'failed'; asked = null; stat.error = String(e).slice(0, 160); }); },
    ready: () => state === 'ready', settled: () => state === 'ready' || state === 'failed', mark, learn,
    aim(cam, on, more, up = 1) {
      group.visible = on && state === 'ready'; if (!group.visible) return null; rise.value = up; const flat = tilesFor(city.tiles, cam, more, counts); let n = 0, k = 0; for (const m of meshes) m.userData.tiles.n = 0;
      for (let i = 0; i < counts.length; i++) { const c = counts[i]; if (!c) continue; const l = city.tiles[i], d = meshes[l.chunk].userData.tiles; d.first[d.n] = l.first * WHOLE.verts; d.count[d.n++] = c * WHOLE.verts; n += c; k++; }
      for (const m of meshes) { const d = m.userData.tiles; m.visible = d.n > 0; if (d.n) m.geometry.setDrawRange(d.first[0], d.count[0]); } stat.drawn = n; stat.shown = k; stat.far = aimFar(cam, more); return [flat * 0.62, flat * 1.05];
    },
    forget() { turn++; for (const m of meshes) m.geometry.dispose(); for (const m of mats) for (const k of ['uPieces', 'uMask']) { m.uniforms[k].value?.dispose(); m.uniforms[k].value = null; } for (const m of far.meshes) m.geometry.dispose(); for (const t of far.tex) t.dispose(); for (const m of far.mats) for (const k of ['uPieces', 'uMask']) m.uniforms[k].value = null; Object.assign(far, { meshes: [], tex: [], counts: null, of: new Map(), there: false }); U.uOut.value = null; group.clear(); group.visible = false; meshes = []; masks = []; city = asked = wanted = null; built = new WeakMap(); bytes = 0; state = 'none'; },
    debug: () => ({ state, MB: +(bytes / 1e6).toFixed(2), ...stat }), look: () => ({ city, masks: masks.map(t => t.image.data), counts }),
  };
}
