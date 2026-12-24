/* The Tokyo level's buildings (TOKYO 3D, stage 1): the reader of tokyo-city.bin.gz, baked by
 * tools/build-tokyo-city.mjs from Project PLATEAU's LOD1 buildings (出典：国土交通省 PLATEAUウェブサイト
 * （https://www.mlit.go.jp/plateau/）を加工して作成; see SOURCES.md).
 *
 * The file, after gunzip (all integers little-endian):
 *   'TKC1', u32 n = the header's byte length, the header (JSON, utf-8, space-padded to 4), then three byte streams
 *   at the header's offsets (from the end of the header):
 *     rings  per building: varint ring count, then per ring a varint vertex count (the first ring is the outline,
 *            counter-clockwise seen from above; any further ring is a courtyard, clockwise)
 *     xy     every vertex, in file order, as zigzag varint steps from the vertex before it (the first from 0, 0) in
 *            units of header.q metres on the level's flat map (x east, y north, from header.origin; header.mpd
 *            metres per degree, the same map as tokyo-map.mjs)
 *     h      per building: zigzag varint ground (metres above sea level), varint block height (the LOD1 solid's,
 *            the median of the survey's points over the roof), varint peak excess (the measured height, the
 *            building's highest point, above the block's top; 0 when none), all in units of header.hq metres
 * Buildings are in Morton order of their first vertex (64 m cells), so the steps stay short. */

export const MAGIC = 'TKC1';

export function readVarint(b, st) {
  let v = 0, s = 0, x;
  do { x = b[st.i++]; v += (x & 127) * 2 ** s; s += 7; } while (x & 128);
  return v;
}
export const unzig = v => (v % 2 ? -(v + 1) / 2 : v / 2);

/** Parses the gunzipped file: { header, n, ringStart (n + 1), vertStart (rings + 1), xy (metres), ground, height, peak }. */
export function decodeCity(buf) {
  const it = decodeSteps(buf);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}
/** The same decode in slices for the main thread: yields after about `slice` milliseconds of work (a number, or a
    function read at each check: the level's slices grow when frames are slow). */
export async function decodeCityAsync(buf, { slice = 12, pause = () => new Promise(r => setTimeout(r, 0)) } = {}) {
  const it = decodeSteps(buf);
  const lim = typeof slice === 'function' ? slice : () => slice;
  let t0 = performance.now(), r = it.next();
  while (!r.done) {
    if (performance.now() - t0 > lim()) { await pause(); t0 = performance.now(); }
    r = it.next();
  }
  return r.value;
}
/** The decode as a generator: it yields every few thousand buildings or vertices and returns the decoded city. */
export function* decodeSteps(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== MAGIC) throw new Error(`tokyo-city: bad magic ${magic}`);
  const hl = bytes[4] | (bytes[5] << 8) | (bytes[6] << 16) | (bytes[7] << 24);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl)));
  const body = 8 + hl;
  const S = k => bytes.subarray(body + header.streams[k][0], body + header.streams[k][0] + header.streams[k][1]);
  const R = S('rings'), XY = S('xy'), H = S('h');
  const n = header.n, ringStart = new Uint32Array(n + 1), counts = [];
  const st = { i: 0 };
  for (let b = 0; b < n; b++) {
    const r = readVarint(R, st);
    ringStart[b + 1] = ringStart[b] + r;
    for (let k = 0; k < r; k++) counts.push(readVarint(R, st));
    if ((b & 8191) === 8191) yield b;
  }
  const vertStart = new Uint32Array(counts.length + 1);
  for (let k = 0; k < counts.length; k++) vertStart[k + 1] = vertStart[k] + counts[k];
  const nv = vertStart[counts.length], xy = new Float32Array(2 * nv), q = header.q;
  const sx = { i: 0 };
  let x = 0, y = 0;
  for (let v = 0; v < nv; v++) {
    x += unzig(readVarint(XY, sx)); y += unzig(readVarint(XY, sx)); xy[2 * v] = x * q; xy[2 * v + 1] = y * q;
    if ((v & 32767) === 32767) yield v;
  }
  const ground = new Float32Array(n), height = new Float32Array(n), peak = new Float32Array(n), hq = header.hq;
  const sh = { i: 0 };
  for (let b = 0; b < n; b++) {
    ground[b] = unzig(readVarint(H, sh)) * hq; height[b] = readVarint(H, sh) * hq; peak[b] = height[b] + readVarint(H, sh) * hq;
    if ((b & 16383) === 16383) yield b;
  }
  /* T7: the use and storey-height byte per building (stream 'u', when the file has it; header.uses names the uses) */
  const use = header.streams.u ? S('u').slice() : null;
  return { header, n, ringStart, vertStart, xy, ground, height, peak, use };
}

/** Fetches and gunzips the baked file (DecompressionStream: Chrome 80, Safari 16.4, Firefox 113). */
export async function loadCity(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`tokyo-city: ${res.status}`);
  const ds = res.body.pipeThrough(new DecompressionStream('gzip'));
  return decodeCity(await new Response(ds).arrayBuffer());
}
/** The same, decoded in slices (no task over about `slice` ms on the main thread); `bytes` (gzipped) in the result. */
export async function loadCityAsync(url, opts) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`tokyo-city: ${res.status}`);
  const t0 = performance.now();
  const ds = res.body.pipeThrough(new DecompressionStream('gzip'));
  const raw = await new Response(ds).arrayBuffer();
  const fetched = performance.now() - t0;
  const city = await decodeCityAsync(raw, opts);
  city.rawBytes = raw.byteLength; city.fetchMs = Math.round(fetched);
  return city;
}
