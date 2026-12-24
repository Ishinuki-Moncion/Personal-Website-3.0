/* The live clouds' field (clouds.mjs) as steps (inspection E6). From the picture's RGBA pixels at the working size
   (FW x FH) to the one-channel field: the luma, three box blurs of radius 4 along the rows (wrapping across the date
   line) then the columns (clamped at the poles), and the bytes. A generator yields every FIELD_STEP rows, columns or
   cells, and clouds.mjs gives the frame back whenever its slice is spent, so no part of it runs whole (it had run in one
   main-thread task: six blur passes of 2 MB). The arithmetic and its order are the one-task code's (a Float32 field,
   each pass's sums in doubles), so the bytes are the same (tests/unit/scene-clouds.test.mjs compares them). Pure: no
   DOM, no three.js. */

export const FW = 1024, FH = 512;          // the working field (the trial's r4 look was tuned at this size)
export const FIELD_STEP = { rows: 32, cols: 32, cells: 1 << 15 };
/** The work clouds.mjs does between two yields (ms; its slices check after each step). */
export const FIELD_SLICE_MS = 6;
const R = 4, PASSES = 3;

/** One box blur of radius r along the rows (wrapping) or the columns (clamped), src into out (both w x h). */
function* boxBlurSteps(src, out, w, h, r, horizontal) {
  const n = 2 * r + 1;
  if (horizontal) {
    for (let y = 0; y < h; y++) {
      if (y && y % FIELD_STEP.rows === 0) yield;
      const row = y * w; let s = 0;
      for (let k = -r; k <= r; k++) s += src[row + ((k + w) % w)];
      for (let x = 0; x < w; x++) {
        out[row + x] = s / n;
        s += src[row + ((x + r + 1) % w)] - src[row + ((x - r + w) % w)];
      }
    }
  } else {
    for (let x = 0; x < w; x++) {
      if (x && x % FIELD_STEP.cols === 0) yield;
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[Math.min(h - 1, Math.max(0, k)) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = s / n;
        s += src[Math.min(h - 1, y + r + 1) * w + x] - src[Math.max(0, y - r) * w + x];
      }
    }
  }
  yield;
}

/** The field's bytes (FW x FH, one a cell) from the picture's RGBA pixels at FW x FH; returns them when done. */
export function* fieldSteps(px) {
  const N = FW * FH, C = FIELD_STEP.cells;
  const f = new Float32Array(N), t = new Float32Array(N);   // ping-pong: rows f -> t, columns t -> f
  for (let c0 = 0; c0 < N; c0 += C) {
    for (let i = c0, i1 = Math.min(N, c0 + C); i < i1; i++) f[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
    yield;
  }
  for (let p = 0; p < PASSES; p++) {
    yield* boxBlurSteps(f, t, FW, FH, R, true);
    yield* boxBlurSteps(t, f, FW, FH, R, false);
  }
  const data = new Uint8Array(N);
  for (let c0 = 0; c0 < N; c0 += C) {
    for (let i = c0, i1 = Math.min(N, c0 + C); i < i1; i++) data[i] = Math.round(Math.min(1, Math.max(0, f[i])) * 255);
    yield;
  }
  return data;
}
