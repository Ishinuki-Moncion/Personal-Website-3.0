const D = Math.PI / 180, S = x => Math.sin(x * D), C = x => Math.cos(x * D), deg = (y, x) => Math.atan2(y, x) / D, turn = x => ((x % 360) + 360) % 360, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LAT = 35.66, LON = 139.77, HOUR = 3600000, DAY = 24 * HOUR, JST = 9 * HOUR;

export const STAND = Object.freeze({ at: [326, 12], radius: 0.047 });
export const dirOf = ([az, alt]) => [S(az) * C(alt), C(az) * C(alt), S(alt)];

export function moonOf(ms) {
  const d = ms / DAY + 2440587.5 - 2451543.5, e = 23.4393 - 3.563e-7 * d;
  const w = 282.9404 + 4.70935e-5 * d, M = turn(356.0470 + 0.9856002585 * d), E = M + 0.016709 / D * S(M) * (1 + 0.016709 * C(M)), sunLon = turn(deg(Math.sqrt(1 - 0.016709 ** 2) * S(E), C(E) - 0.016709) + w);
  const N = 125.1228 - 0.0529538083 * d, wm = 318.0634 + 0.1643573223 * d, m = turn(115.3654 + 13.0649929509 * d), ec = 0.0549, i = 5.1454; let Em = m + ec / D * S(m) * (1 + ec * C(m)); for (let k = 0; k < 3; k++) Em -= (Em - ec / D * S(Em) - m) / (1 - ec * C(Em));
  const xv = C(Em) - ec, yv = Math.sqrt(1 - ec * ec) * S(Em), r = 60.2666 * Math.hypot(xv, yv), u = deg(yv, xv) + wm, L = turn(N + wm + m), Dm = L - turn(M + w), F = L - N;
  const lon = turn(deg(S(N) * C(u) + C(N) * S(u) * C(i), C(N) * C(u) - S(N) * S(u) * C(i)) - 1.274 * S(m - 2 * Dm) + 0.658 * S(2 * Dm) - 0.186 * S(M) - 0.059 * S(2 * m - 2 * Dm) - 0.057 * S(m - 2 * Dm + M) + 0.053 * S(m + 2 * Dm) + 0.046 * S(2 * Dm - M) + 0.041 * S(m - M) - 0.035 * S(Dm) - 0.031 * S(m + M));
  const lat = Math.asin(S(u) * S(i)) / D - 0.173 * S(F - 2 * Dm) - 0.055 * S(m - F - 2 * Dm) - 0.046 * S(m + F - 2 * Dm) + 0.033 * S(F + 2 * Dm) + 0.017 * S(2 * m + F);
  const clock = turn(turn(M + w) + 180 + (ms / HOUR % 24) * 15 + LON);
  const seen = (a, b) => { const x = C(a) * C(b), y = S(a) * C(b) * C(e) - S(b) * S(e), z = S(a) * C(b) * S(e) + S(b) * C(e), H = clock - deg(y, x), q = Math.hypot(x, y); return [-S(H) * q, z * C(LAT) - C(H) * q * S(LAT), z * S(LAT) + C(H) * q * C(LAT)]; };
  const sun = seen(sunLon, 0), was = seen(lon, lat), alt = Math.asin(was[2]) / D - deg(1, r) * Math.sqrt(1 - was[2] ** 2), az = turn(deg(was[0], was[1])), moon = dirOf([az, alt]), right = [C(az), -S(az), 0], up = [-S(az) * S(alt), -C(az) * S(alt), C(alt)], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const light = [dot(sun, right), dot(sun, up), -dot(sun, moon)], pole = [0, C(LAT), S(LAT)], n = [dot(pole, right), dot(pole, up)], l = Math.hypot(...n) || 1;
  return { alt, az, sun: { alt: Math.asin(sun[2]) / D, az: turn(deg(sun[0], sun[1])) }, lit: (1 + light[2]) / 2, age: turn(lon - sunLon) / 360 * 29.530589, light, north: [n[0] / l, n[1] / l] };
}
export function momentOf(hour, now = Date.now(), day = null) { const start = day ? Date.parse(`${day}T00:00:00+09:00`) : Math.floor((now + JST) / DAY) * DAY - JST; return hour == null ? (day ? start + (now + JST) % DAY : now) : start + hour * HOUR; }
export function moonLook(ms, { day = 0, over = 0 } = {}) {
  const m = moonOf(ms), low = 1 - sm(2, 24, m.alt);
  return { ...m, k: sm(-0.8, 3.2, m.alt) * sm(0.012, 0.05, m.lit) * (1 - sm(0.02, 0.22, day)) * (1 - over), color: [1, 0.95 - 0.29 * low, 0.86 - 0.49 * low] };
}

export const MOON_GLSL = `
  uniform vec4 uMoon, uMoonL; uniform vec2 uMoonN; uniform vec3 uMoonC;
  /* its seas: [middle, half sizes] on its face, its north up */
  float moonSeas(vec2 f){
    vec4 M[12]; M[0] = vec4(-0.23, 0.54, 0.31, 0.27); M[1] = vec4(0.27, 0.47, 0.18, 0.17); M[2] = vec4(0.50, 0.15, 0.22, 0.21); M[3] = vec4(0.82, 0.29, 0.07, 0.11); M[4] = vec4(0.77, -0.10, 0.11, 0.22); M[5] = vec4(0.55, -0.26, 0.11, 0.10);
    M[6] = vec4(-0.72, 0.20, 0.25, 0.42); M[7] = vec4(-0.42, 0.00, 0.26, 0.18); M[8] = vec4(-0.28, -0.34, 0.21, 0.18); M[9] = vec4(-0.57, -0.41, 0.12, 0.12); M[10] = vec4(-0.02, 0.83, 0.40, 0.06); M[11] = vec4(0.06, 0.23, 0.12, 0.09);
    float rag = 0.34 * (vn2(f * 4.0 + 11.0) - 0.5) + 0.22 * (vn2(f * 11.0) - 0.5), dry = 1.0; for (int i = 0; i < 12; i++) dry *= smoothstep(0.62, 1.42, length((f - M[i].xy) / M[i].zw) + rag); return smoothstep(0.10, 0.80, 1.0 - dry);   // where two meet they run together
  }
  /* the Moon along a line of sight d (its height over the bent horizon): its light, and how much of the pixel it fills; w: its glow round it */
  vec4 moonAt(vec3 d, out float glow){
    vec3 r = normalize(vec3(uMoon.y, -uMoon.x, 0.0)), u = cross(r, uMoon.xyz); vec2 p = vec2(dot(d, r), dot(d, u)) / uMoon.w; float q = length(p), w = max(fwidth(q), 1e-3), ahead = step(0.0, dot(d, uMoon.xyz)); glow = 0.0; if (ahead < 0.5) return vec4(0.0);
    float share = 0.5 + 0.5 * uMoonL.z, out1 = max(q - 1.0, 0.0); glow = (0.085 * exp(-out1 * 1.7) + 0.020 * exp(-out1 * 0.42)) * share; if (q > 1.0 + w) return vec4(0.0);
    vec3 n = vec3(p, sqrt(max(1.0 - q * q, 0.0))); float lit = smoothstep(-0.03, 0.20, dot(n, uMoonL.xyz)); vec2 f = vec2(p.x * uMoonN.y - p.y * uMoonN.x, dot(p, uMoonN)), t = f - vec2(-0.14, -0.69);
    float a = atan(t.y, t.x), ray = pow(0.5 + 0.5 * cos(a * 7.0 + 1.3 * sin(a * 3.0)), 6.0) * exp(-length(t) * 2.6), tone = mix(1.0, 0.50, moonSeas(f)) * (0.92 + 0.14 * vn2(f * 17.0 + 5.0)) + 0.13 * ray + 0.15 * exp(-dot(t, t) * 90.0);
    return vec4(uMoonC * (0.80 * tone * lit + 0.012), 1.0 - smoothstep(1.0 - w, 1.0 + w, q));
  }
  /* its light on the bay: a road of broken pieces toward the eye. rf: the line of sight off still water; g: where; pxm: a pixel's share of the water (m). A glint is a hand's breadth of a wave's side turned the right
     way: far off finer than a pixel, near the eye a small flat stroke across the road */
  vec3 moonRoad(vec3 rf, vec2 g, float pxm, float tt){
    vec2 a = normalize(rf.xy), m = normalize(uMoon.xy); float side = a.x * m.y - a.y * m.x, ahead = step(0.0, dot(a, m)), up = asin(clamp(rf.z, -1.0, 1.0)) - asin(clamp(uMoon.z, -1.0, 1.0));   // across the road, and along it (radians)
    float wide = 0.050 + 0.085 * smoothstep(-0.02, 0.32, up), road = exp(-side * side / (wide * wide)) * exp(-up * up / (up > 0.0 ? 0.070 : 0.030)) * ahead, grain = max(0.75, pxm * 1.05); vec2 c = vec2(dot(g, vec2(m.y, -m.x)) / (grain * mix(2.6, 1.0, smoothstep(0.7, 1.6, pxm))), dot(g, m) / grain); c.x += 0.5 * mod(floor(c.y), 2.0) + 0.3 * vn2(g * 0.4 + tt * 0.3); vec2 f = fract(c) - 0.5;
    float spark = step(1.0 - 0.46 * road, h2(floor(c) + floor(tt * 3.0 + h2(floor(c) + 0.7)) * 1.37)) * mix(1.0 - smoothstep(0.16, 0.50, length(f * vec2(0.92, 1.25))), 1.0, smoothstep(0.7, 1.6, pxm));
    return uMoonC * (0.5 + 0.5 * uMoonL.z) * uMoonL.w * (0.060 * road + 0.95 * spark * (0.35 + 0.65 * road));
  }
`;
