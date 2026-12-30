export const FW = 1024, FH = 512;
export const FIELD_STEP = { rows: 32, cols: 32, cells: 1 << 15 };
export const FIELD_SLICE_MS = 6;
const R = 4, PASSES = 3;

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

export function* fieldSteps(px) {
  const N = FW * FH, C = FIELD_STEP.cells;
  const f = new Float32Array(N), t = new Float32Array(N);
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
