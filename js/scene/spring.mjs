export const spring = (x = 0) => ({ x, v: 0 });

export function springStep(s, target, w, dt) {
  if (!(dt > 0)) return s;
  const d = s.x - target, e = Math.exp(-w * dt), k = s.v + w * d;
  s.x = target + (d + k * dt) * e;
  s.v = (s.v - w * k * dt) * e;
  return s;
}

export function springLand(s, target, eps, w) {
  if (s.x === target && s.v === 0) return true;
  if (Math.abs(s.x - target) < eps && Math.abs(s.v) < eps * w * 4) { s.x = target; s.v = 0; return true; }
  return false;
}

export function springSet(s, x, v = 0) { s.x = x; s.v = v; return s; }
