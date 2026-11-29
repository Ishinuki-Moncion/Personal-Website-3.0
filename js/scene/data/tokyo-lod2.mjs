/* The Tokyo level's DETAILED buildings about Tokyo Station (T7): the reader of tokyo-lod2.bin.gz, baked by
 * tools/build-tokyo-lod2.mjs from Project PLATEAU's LOD2 buildings (出典：国土交通省 PLATEAUウェブサイト
 * （https://www.mlit.go.jp/plateau/）を加工して作成; see SOURCES.md). No three.js here: typed arrays out.
 *
 * The frame is tokyo-city.mjs's: x metres east and y metres north of header.origin on the level's flat map
 * (header.mpd metres per degree), z metres above sea level (each building seated on its survey ground, the ground its
 * LOD1 block has).
 *
 * The file, after gunzip (all integers little-endian):
 *   'TKL2', u32 n = the header's byte length, the header (JSON, utf-8, space-padded to 4), then five byte streams at
 *   the header's offsets (header.streams[k] = [offset from the end of the header, length]):
 *     b           per building: varint position count, varint triangle count, zigzag varint footprint centre x and
 *                 y (steps from the building before, the first from 0, 0; units header.q metres), zigzag varint
 *                 ground (units q), varint top minus ground (units q), then 7 bytes: use class (header.uses),
 *                 storeys above ground (0 = not given), seed (u32, FNV-1a 32 of PLATEAU's gml_id), LOD1 part (0 =
 *                 tokyo-city-a, 1 = tokyo-city-b, 255 = no block; header.lod1 names those files and their sha256),
 *                 then varint the block's index in that LOD1 file (the order tokyo-city.mjs decodes; 0 when none)
 *     px, py, pz  every position (welded: one a corner point of the building, in first-use order, building by
 *                 building), as zigzag varint steps from the position before it (the first from 0), units q
 *     i           every triangle, building by building, its corners as indices local to the building (counter-
 *                 clockwise seen from outside). Each building keeps a FIFO of its last header.fifo (16) directed
 *                 edges, newest first (emptied at each building), and m, one more than the largest index so far
 *                 (0 at each building). A triangle is one byte e, then:
 *                   e > 0: corners x, y are the edge at FIFO place e (1 = newest) reversed (the stored edge is
 *                          y -> x), then varint (m - z) gives the third corner z (0 = a new position);
 *                   e = 0: three varints (m - index), one a corner, in winding order (m updated after each).
 *                 Then the triangle's edges (x, y), (y, z), (z, x) go into the FIFO in that order.
 *   Buildings are in Morton order of their footprint centre (64 m cells), then gml_id. header: n, np (positions),
 *   nt (triangles), bounds [x0, y0, z0, x1, y1, z1] metres, q, origin, mpd, uses, station, r, cut, lod1, wards.
 *
 * There are no normals in the file: the decode gives each face its flat normal (from the quantised corners) and
 * splits a position into one vertex per distinct face normal (normals equal to 1/127), so the arrays it returns are
 * indexed and flat-shaded as they stand.
 *
 * decodeLod2 returns { header, n, np, nv, nt, vertStart, triStart (n + 1 each), position (Float32, 3 a vertex,
 * metres), normal (Int8, 3 a vertex, x y z times 127), index (Uint32, 3 a triangle, into the vertices), centre (Float32,
 * 2 a building), ground, top (Float32, metres above sea level), use, storeys, lod1Part (Uint8), seed, lod1Index
 * (Uint32) }. To hide a building's LOD1 block: lod1Part[b] picks tokyo-city-a (0) or -b (1), lod1Index[b] is the
 * block's index in that file's decode; 255 means the building has no block. */

export const MAGIC = 'TKL2';

function readVarint(b, st) {
  let v = 0, s = 0, x;
  do { x = b[st.i++]; v += (x & 127) * 2 ** s; s += 7; } while (x & 128);
  return v;
}
const unzig = v => (v % 2 ? -(v + 1) / 2 : v / 2);

/** Parses the gunzipped file (see the head comment). */
export function decodeLod2(buf) {
  const it = decodeLod2Steps(buf);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}
/** The same decode in slices for the main thread: yields after about `slice` milliseconds of work (a number, or a
    function read at each check), as tokyo-city.mjs's decodeCityAsync does. */
export async function decodeLod2Async(buf, { slice = 12, pause = () => new Promise(r => setTimeout(r, 0)), welded = false } = {}) {
  const it = decodeLod2Steps(buf, { welded }), lim = typeof slice === 'function' ? slice : () => slice;
  let t0 = performance.now(), r = it.next();
  while (!r.done) {
    if (performance.now() - t0 > lim()) { await pause(); t0 = performance.now(); }
    r = it.next();
  }
  return r.value;
}
/** The decode as a generator: it yields every few hundred buildings. With { welded: true } (r4 l2, the level's
    drawing) it stops before the split: { header, n, np, nt, posStart, triStart (n + 1 each), W (Int32, 3 a position, the
    welded positions in header.q units, the file's frame), local (Uint32, 3 a triangle: corners as indices into the
    building's own positions, from posStart[b]), centre, ground, top, use, storeys, seed, lod1Part, lod1Index }; the
    flat normals are left to the drawing (from the screen derivatives), so nothing is split. */
export function* decodeLod2Steps(buf, { welded = false } = {}) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== MAGIC) throw new Error(`tokyo-lod2: bad magic ${magic}`);
  const hl = bytes[4] | (bytes[5] << 8) | (bytes[6] << 16) | (bytes[7] << 24);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl)));
  const body = 8 + hl, q = header.q, n = header.n;
  const S = k => bytes.subarray(body + header.streams[k][0], body + header.streams[k][0] + header.streams[k][1]);
  const Bs = S('b'), Xs = S('px'), Ys = S('py'), Zs = S('pz'), Is = S('i');
  const posStart = new Uint32Array(n + 1), triStart = new Uint32Array(n + 1), centre = new Float32Array(2 * n);
  const ground = new Float32Array(n), top = new Float32Array(n), use = new Uint8Array(n), storeys = new Uint8Array(n);
  const seed = new Uint32Array(n), lod1Part = new Uint8Array(n), lod1Index = new Uint32Array(n);
  const sb = { i: 0 };
  let cx = 0, cy = 0;
  for (let b = 0; b < n; b++) {
    posStart[b + 1] = posStart[b] + readVarint(Bs, sb); triStart[b + 1] = triStart[b] + readVarint(Bs, sb);
    cx += unzig(readVarint(Bs, sb)); cy += unzig(readVarint(Bs, sb)); centre[2 * b] = cx * q; centre[2 * b + 1] = cy * q;
    const g = unzig(readVarint(Bs, sb)); ground[b] = g * q; top[b] = (g + readVarint(Bs, sb)) * q;
    const o = sb.i;
    use[b] = Bs[o]; storeys[b] = Bs[o + 1]; seed[b] = (Bs[o + 2] | (Bs[o + 3] << 8) | (Bs[o + 4] << 16) | (Bs[o + 5] << 24)) >>> 0; lod1Part[b] = Bs[o + 6];
    sb.i = o + 7;
    lod1Index[b] = readVarint(Bs, sb);
  }
  const np = posStart[n], nt = triStart[n];
  if (np !== header.np || nt !== header.nt) throw new Error(`tokyo-lod2: counts ${np}/${nt} != header ${header.np}/${header.nt}`);
  // the welded positions (integers at q)
  const W = new Int32Array(3 * np), sx = { i: 0 }, sy = { i: 0 }, sz = { i: 0 };
  let x = 0, y = 0, z = 0;
  for (let v = 0; v < np; v++) {
    x += unzig(readVarint(Xs, sx)); y += unzig(readVarint(Ys, sy)); z += unzig(readVarint(Zs, sz)); W[3 * v] = x; W[3 * v + 1] = y; W[3 * v + 2] = z;
    if ((v & 32767) === 32767) yield v;   // r4 l2: slices through the positions too (about 1.1 million)
  }
  yield 0;
  if (welded) {   // r4 l2: the welded positions as they are and each triangle's corners local to its building, no normals
    const local = new Uint32Array(3 * nt), si = { i: 0 }, loc = [0, 0, 0];
    const K = header.fifo, fa = new Int32Array(K), fb = new Int32Array(K);
    let head = 0;
    const push = (a, c) => { head = (head + K - 1) % K; fa[head] = a; fb[head] = c; };
    for (let b = 0; b < n; b++) {
      let m = 0;
      fa.fill(-1); fb.fill(-1); head = 0;
      for (let t = triStart[b]; t < triStart[b + 1]; t++) {
        const e = Is[si.i++];
        if (e) { const s = (head + e - 1) % K; loc[0] = fb[s]; loc[1] = fa[s]; const i = m - readVarint(Is, si); loc[2] = i; if (i + 1 > m) m = i + 1; }
        else for (let k = 0; k < 3; k++) { const i = m - readVarint(Is, si); loc[k] = i; if (i + 1 > m) m = i + 1; }
        push(loc[0], loc[1]); push(loc[1], loc[2]); push(loc[2], loc[0]);
        local[3 * t] = loc[0]; local[3 * t + 1] = loc[1]; local[3 * t + 2] = loc[2];
      }
      if ((b & 1023) === 1023) yield b;
    }
    return { header, n, np, nt, posStart, triStart, W, local, centre, ground, top, use, storeys, seed, lod1Part, lod1Index };
  }
  // the faces, their flat normals, the split vertices
  let cap = Math.max(1024, Math.ceil(np * 2.4)), position = new Float32Array(3 * cap), normal = new Int8Array(3 * cap), nv = 0;
  const index = new Uint32Array(3 * nt), vertStart = new Uint32Array(n + 1), si = { i: 0 }, seen = new Map(), loc = [0, 0, 0];
  const K = header.fifo, fa = new Int32Array(K), fb = new Int32Array(K);
  let head = 0;
  const push = (a, c) => { head = (head + K - 1) % K; fa[head] = a; fb[head] = c; };
  for (let b = 0; b < n; b++) {
    const p0 = posStart[b];
    let m = 0;
    seen.clear(); fa.fill(-1); fb.fill(-1); head = 0;
    for (let t = triStart[b]; t < triStart[b + 1]; t++) {
      const e = Is[si.i++];
      if (e) {   // the reversed edge at FIFO place e, then the third corner
        const s = (head + e - 1) % K;
        loc[0] = fb[s]; loc[1] = fa[s];
        const i = m - readVarint(Is, si); loc[2] = i; if (i + 1 > m) m = i + 1;
      } else for (let k = 0; k < 3; k++) { const i = m - readVarint(Is, si); loc[k] = i; if (i + 1 > m) m = i + 1; }
      push(loc[0], loc[1]); push(loc[1], loc[2]); push(loc[2], loc[0]);
      const a = 3 * (p0 + loc[0]), c = 3 * (p0 + loc[1]), d = 3 * (p0 + loc[2]);
      const ux = W[c] - W[a], uy = W[c + 1] - W[a + 1], uz = W[c + 2] - W[a + 2], vx = W[d] - W[a], vy = W[d + 1] - W[a + 1], vz = W[d + 2] - W[a + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, L = Math.hypot(fx, fy, fz) || 1;
      const nx = Math.round((fx / L) * 127), ny = Math.round((fy / L) * 127), nz = Math.round((fz / L) * 127);
      const nk = ((nx + 128) << 16) | ((ny + 128) << 8) | (nz + 128);
      for (let k = 0; k < 3; k++) {
        const key = loc[k] * 16777216 + nk;
        let v = seen.get(key);
        if (v === undefined) {
          if (nv === cap) { cap = Math.ceil(cap * 1.5); const P = new Float32Array(3 * cap), N = new Int8Array(3 * cap); P.set(position); N.set(normal); position = P; normal = N; }
          v = nv++;
          const w = 3 * (p0 + loc[k]);
          position[3 * v] = W[w] * q; position[3 * v + 1] = W[w + 1] * q; position[3 * v + 2] = W[w + 2] * q;
          normal[3 * v] = nx; normal[3 * v + 1] = ny; normal[3 * v + 2] = nz;
          seen.set(key, v);
        }
        index[3 * t + k] = v;
      }
    }
    vertStart[b + 1] = nv;
    if ((b & 255) === 255) yield b;
  }
  position = position.slice(0, 3 * nv); normal = normal.slice(0, 3 * nv);
  return { header, n, np, nv, nt, vertStart, triStart, position, normal, index, centre, ground, top, use, storeys, seed, lod1Part, lod1Index };
}

/** Fetches, gunzips (DecompressionStream: Chrome 80, Safari 16.4, Firefox 113) and decodes the baked file in slices;
    `rawBytes` and `fetchMs` in the result, as tokyo-city.mjs's loadCityAsync. */
export async function loadLod2Async(url, opts) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`tokyo-lod2: ${res.status}`);
  const t0 = performance.now();
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const fetched = performance.now() - t0;
  const d = await decodeLod2Async(raw, opts);   // opts: { slice, pause, welded }
  d.rawBytes = raw.byteLength; d.fetchMs = Math.round(fetched);
  return d;
}
