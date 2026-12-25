/* The Tokyo level's LENS: where a point of the city stands in the ring, and what a place in the ring looks at. One module,
 * pure (no three.js, no DOM), read by everything that has to agree: the city's shaders (LENS_GLSL), the names, the picking,
 * the hand on the ring and the fall from the Japan map (tests/unit/tokyo-lens.test.mjs).
 *
 * The owner's pick of 2026-12-24 for the level's opening view is a true fisheye, 90 degrees across the ring: the horizon
 * bows, the middle swells and the edge is pressed together, as a real lens does it. It is NOT a wide flat picture bent
 * afterwards (the test he picked from was; that costs 2.6 times the pixels): every vertex is placed through the lens, and
 * the ground, the water and the sky are worked out along the lens's own ray for each pixel. An edge between two vertices
 * stays straight, so what covers more than LENS_CUT of the view is cut into shorter pieces where it is built (cutsFor).
 *
 * A lens is two numbers, f and k. With c a point in the eye's axes (x right, y up, z ahead, metres):
 *     q = f * c.xy / mix(c.z, |c|, k)        q: its place in the ring, in ring radii from the centre, y up
 * k = 0 is the flat lens every other camera of the site has (q = f tan a, straight lines stay straight); k = 1 is the
 * fisheye (q = f sin a, the orthographic one). Between them it is one family without a seam, so the fall from the Japan map
 * grows the one into the other while the view comes down. fitLens gives the f that puts a chosen angle on the ring's edge. */

const DEG = Math.PI / 180;
/** The widest angle an edge near the eye may cover before it is cut (radians): under a third of a device pixel off its curve. */
export const LENS_CUT = 3.2 * DEG;

/** The f that puts `half` degrees off the axis on the ring's edge, for a lens k. */
export const fitLens = (half, k = 0) => { const a = half * DEG, c = Math.cos(a); return (c + (1 - c) * k) / Math.sin(a); };
/** The angle on the ring's edge (degrees off the axis) for a lens. */
export const edgeOf = (f, k = 0) => { const d = fromRing(f, k, 1, 0, [0, 0, 0]); return Math.atan2(d[0], d[2]) / DEG; };

/** A point in the eye's axes to the ring: out = [x, y in ring radii, z ahead of the eye in metres]. A point beside or behind
    the eye (z <= 0) has no place: callers read out[2] first, as they always did. */
export function toRing(f, k, x, y, z, out = [0, 0, 0]) {
  const den = k ? z + (Math.sqrt(x * x + y * y + z * z) - z) * k : z;
  out[0] = (f * x) / den; out[1] = (f * y) / den; out[2] = z;
  return out;
}
/** A place in the ring to the unit direction it looks along, in the eye's axes. Beyond the lens's own reach (a fisheye shows
    nothing past 90 degrees) it is held at that reach. */
export function fromRing(f, k, qx, qy, out = [0, 0, 0]) {
  const r = Math.hypot(qx, qy);
  if (r < 1e-9) { out[0] = 0; out[1] = 0; out[2] = 1; return out; }
  // f sin a - r (1 - k) cos a = r k, solved for sin a and cos a
  const b = r * (1 - k), d = r * k, n = f * f + b * b, s = Math.sqrt(Math.max(n - d * d, 0));
  const sin = Math.min(1, (d * f + b * s) / n), cos = Math.max(0, (f * s - d * b) / n);
  out[0] = (qx / r) * sin; out[1] = (qy / r) * sin; out[2] = cos;
  return out;
}

/** The camera's own axes and lens (tokyo.mjs makeCamera: F, R, U, f, k): the ring's direction q as a unit vector of the
    level's frame (x east, y north, z up). */
export function rayOf(cam, qx, qy, out = [0, 0, 0]) {
  const e = fromRing(cam.f, cam.k || 0, qx, qy, eye), { F, R, U } = cam;
  for (let i = 0; i < 3; i++) out[i] = F[i] * e[2] + R[i] * e[0] + U[i] * e[1];
  return out;
}
const eye = [0, 0, 0];

/** Into how many pieces an edge from a to b (x, y, z in the level's frame, metres) is cut so that no piece covers more than
    LENS_CUT of the view from any of the eyes (positions). 1 for almost everything: only what stands close is cut. */
export function cutsFor(eyes, ax, ay, az, bx, by, bz, most = 24) {
  const L2 = (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2;
  let n = 1;
  for (const p of eyes) {
    // the edge's nearest point to this eye
    const t = L2 > 0 ? Math.min(1, Math.max(0, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay) + (p[2] - az) * (bz - az)) / L2)) : 0;
    const d2 = (ax + (bx - ax) * t - p[0]) ** 2 + (ay + (by - ay) * t - p[1]) ** 2 + (az + (bz - az) * t - p[2]) ** 2;
    if (L2 > d2 * LENS_CUT * LENS_CUT) n = Math.max(n, Math.min(most, Math.ceil(Math.sqrt(L2 / Math.max(d2, 1)) / LENS_CUT)));
  }
  return n;
}

/* The same, for the shaders. uFocal and uLensK are the lens; c is camOf's (the point in the eye's axes).
   - lensRing(c): its place in the ring;  lensRay(q): the direction in the eye's axes a place in the ring looks along;
   - lensScale(c): ring radii a metre covers across the line of sight (a flat lens: f / z), for widths given in metres;
   - lensSwell(c): how much larger the lens draws what stands here than a flat lens of the same reach would (1.41 in the middle
     of the 90 degree fisheye, 0.71 at its edge), for sizes given in pixels: a lamp swells with the street it stands in;
   - LENS_BACK: a point past this angle has no place in the ring (a fisheye would fold it back over the picture). */
export const LENS_GLSL = /* glsl */`
  uniform float uFocal, uLensK;
  float lensDen(vec3 c){ return mix(c.z, length(c), uLensK); }
  vec2 lensRing(vec3 c){ return uFocal * c.xy / lensDen(c); }
  float lensScale(vec3 c){ return uFocal / lensDen(c); }
  float lensSwell(vec3 c){ float z = c.z / length(c), m = 1.0 / uFocal; return mix(1.0, z * z / sqrt(max(1.0 - m * m, 0.04)), uLensK); }
  vec3 lensRay(vec2 q){
    float r2 = dot(q, q), b = 1.0 - uLensK, n = uFocal * uFocal + r2 * b * b, s = sqrt(max(n - r2 * uLensK * uLensK, 0.0));
    return vec3(q * (uLensK * uFocal + b * s), uFocal * s - r2 * uLensK * b) / n;
  }
`;
