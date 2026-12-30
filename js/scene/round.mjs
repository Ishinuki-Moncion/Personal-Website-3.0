export const ROUND = { amount: 1, from: 1.3, full: 5, off: 13.9, horizon: 40 };
export const AWAY = 0.80;
export const GLSL_AWAY = `
float turnedAway(float r, float day, float land){ r = min(r, 1.0); return 1.0 - ${AWAY.toFixed(2)} * (2.0 - uRound.y) * (1.0 - sqrt(1.0 - r * r)) * (1.0 - day * (1.0 - land)) * (1.0 - day * smoothstep(0.86, 0.985, r)); }
/* which place would stand under q for the plain camera of that scale: by broad day the drawn map's light lies in the ring as it did there */
vec3 plainUnder(vec2 q){ float l = length(q), t = tan(asin(min(l, 1.0)) / 2.0) / uRound.x, k = 2.0 * t / (1.0 + t * t); return vec3(l > 1e-9 ? q / l * k : vec2(0.0), (1.0 - t * t) / (1.0 + t * t)); }
`;
const DEG = Math.PI / 180, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function horizonAt(h, S, n) { const y = Math.min(S * Math.tan(h / 2), n / 2 * Math.tan(Math.PI / 2 / n)); let N = 1; for (let i = 0; i < 12; i++) N = Math.sin(n * Math.atan(2 * N * y / n)); return N; }
export function roundAt(z, S, out = [0, 0, 0], amount = ROUND.amount) {
  const k = Math.min(1, amount); out[0] = S; out[1] = 2; out[2] = 1; if (!(k > 0) || !(z > ROUND.from) || z >= ROUND.off) return out;
  const at5 = S / z * ROUND.full, near = 2 * Math.atan(1 / at5), far = near + k * (ROUND.horizon * DEG - near);
  if (z <= ROUND.full) {
    const plain = 2 * Math.atan(1 / S), h = (plain ** 12 + far ** 12 - near ** 12) ** (1 / 12);
    out[1] = 2 - k * sm(Math.log(ROUND.from), Math.log(ROUND.full), Math.log(z)); out[2] = horizonAt(h, S, out[1]); return out;
  }
  const w = 1 - sm(Math.log(ROUND.full), Math.log(ROUND.off), Math.log(z));
  out[1] = 2 - k * w; out[2] = 1 - (1 - horizonAt(far, at5, 2 - k)) * w * w; return out;
}
export const scaleOf = d => Math.sqrt((d + 1) / (d - 1)), scaleAt = h => Math.sqrt((2 + h) / h);

export function ringOf(x, y, z, [S, n, N], out = { x: 0, y: 0, e: 0 }) {
  const l = Math.hypot(x, y), a = n * Math.atan(2 * N * S * l / Math.max(1 + z, 1e-9) / n), k = l > 1e-12 ? Math.sin(a) / N / l : S;
  out.x = x * k; out.y = y * k; out.e = a / Math.asin(Math.min(N, 1)); return out;
}
export function placeUnder(x, y, [S, n, N], out = [0, 0, 0]) {
  const r = Math.hypot(x, y), t = n / (2 * N * S) * Math.tan(Math.asin(Math.min(N * Math.min(r, 1), 1)) / n), k = 2 * t / (1 + t * t);
  out[0] = r > 1e-12 ? x / r * k : 0; out[1] = r > 1e-12 ? y / r * k : 0; out[2] = (1 - t * t) / (1 + t * t); return out;
}

export const GLSL_ROUND = `
uniform vec3 uRound;
vec3 ringOf(vec3 w){ w = normalize(w); float l = length(w.xy), a = uRound.y * atan(2.0 * uRound.z * uRound.x * l / max(1.0 + w.z, 1e-6) / uRound.y); return vec3(l > 1e-9 ? w.xy / l * sin(a) / uRound.z : w.xy * uRound.x, a / asin(min(uRound.z, 1.0))); }
vec2 onScreen(vec3 w){ return uLens.xy + uLens.z * ringOf(w).xy; }
vec3 placeUnder(vec2 q){ float l = length(q), t = uRound.y / (2.0 * uRound.z * uRound.x) * tan(asin(min(uRound.z * min(l, 1.0), 1.0)) / uRound.y), k = 2.0 * t / (1.0 + t * t); return vec3(l > 1e-9 ? q / l * k : vec2(0.0), (1.0 - t * t) / (1.0 + t * t)); }
float facing(float r){ float T = 2.0 * uRound.x / (uRound.x * uRound.x - 1.0); r = min(r, 1.0); return T * sqrt(1.0 - r * r) / sqrt(T * T + r * r); }
vec3 eyeOver(vec2 q, vec3 n){ float l = length(q), c = facing(l), s = length(n.xy); vec2 u = l > 1e-9 ? q / l : vec2(0.0); return n * c - vec3(u * n.z, -s) * sqrt(max(1.0 - c * c, 0.0)); }
`;
