const DEG = Math.PI / 180;
export const LENS_CUT = 3.2 * DEG;

export const fitLens = (half, k = 0) => { const a = half * DEG, c = Math.cos(a); return (c + (1 - c) * k) / Math.sin(a); };
export const edgeOf = (f, k = 0) => { const d = fromRing(f, k, 1, 0, [0, 0, 0]); return Math.atan2(d[0], d[2]) / DEG; };

export function toRing(f, k, x, y, z, out = [0, 0, 0]) {
  const den = k ? z + (Math.sqrt(x * x + y * y + z * z) - z) * k : z;
  out[0] = (f * x) / den; out[1] = (f * y) / den; out[2] = z;
  return out;
}
export function toClip(f, k, x, y, z, near, far, out = [0, 0, 0, 0]) {
  const w = k ? z + (Math.sqrt(x * x + y * y + z * z) - z) * k : z;
  out[0] = f * x; out[1] = f * y; out[2] = ((2 * far) / (far - near)) * (z - near) * (z > near ? w / z : 1) - w; out[3] = w;
  return out;
}
export function fromRing(f, k, qx, qy, out = [0, 0, 0]) {
  const r = Math.hypot(qx, qy);
  if (r < 1e-9) { out[0] = 0; out[1] = 0; out[2] = 1; return out; }
  const b = r * (1 - k), d = r * k, n = f * f + b * b, s = Math.sqrt(Math.max(n - d * d, 0));
  const sin = Math.min(1, (d * f + b * s) / n), cos = Math.max(0, (f * s - d * b) / n);
  out[0] = (qx / r) * sin; out[1] = (qy / r) * sin; out[2] = cos;
  return out;
}

export function rayOf(cam, qx, qy, out = [0, 0, 0]) {
  const e = fromRing(cam.f, cam.k || 0, qx, qy, eye), { F, R, U } = cam;
  for (let i = 0; i < 3; i++) out[i] = F[i] * e[2] + R[i] * e[0] + U[i] * e[1];
  return out;
}
const eye = [0, 0, 0];

export function cutsFor(eyes, ax, ay, az, bx, by, bz, most = 24) {
  const L2 = (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2;
  let n = 1;
  for (const p of eyes) {
    const t = L2 > 0 ? Math.min(1, Math.max(0, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay) + (p[2] - az) * (bz - az)) / L2)) : 0;
    const d2 = (ax + (bx - ax) * t - p[0]) ** 2 + (ay + (by - ay) * t - p[1]) ** 2 + (az + (bz - az) * t - p[2]) ** 2;
    if (L2 > d2 * LENS_CUT * LENS_CUT) n = Math.max(n, Math.min(most, Math.ceil(Math.sqrt(L2 / Math.max(d2, 1)) / LENS_CUT)));
  }
  return n;
}

export const LENS_GLSL = `
  uniform float uFocal, uLensK;
  float lensDen(vec3 c){ return mix(c.z, length(c), uLensK); }
  vec2 lensRing(vec3 c){ return uFocal * c.xy / lensDen(c); }
  vec4 lensClip(vec3 c, float n, float f){ float w = lensDen(c); return vec4(uFocal * c.xy, 2.0 * f / (f - n) * (c.z - n) * (c.z > n ? w / c.z : 1.0) - w, w); }
  float lensScale(vec3 c){ return uFocal / lensDen(c); }
  float lensSwell(vec3 c){ float z = c.z / length(c), m = 1.0 / uFocal; return mix(1.0, z * z / sqrt(max(1.0 - m * m, 0.04)), uLensK); }
  vec3 lensRay(vec2 q){
    float r2 = dot(q, q), b = 1.0 - uLensK, n = uFocal * uFocal + r2 * b * b, s = sqrt(max(n - r2 * uLensK * uLensK, 0.0));
    return vec3(q * (uLensK * uFocal + b * s), uFocal * s - r2 * uLensK * b) / n;
  }
`;
