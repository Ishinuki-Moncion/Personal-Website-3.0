/* M3, a critically damped spring (no imports, so Node's unit tests load it as is).

   Why a spring where the scene used a plain lerp (x += (target - x) * (1 - exp(-rate * dt))): a lerp's speed is
   proportional to its distance, so the moment its target moves it is already at full speed. The thing it drives
   starts with a jerk and changes direction with a corner. A critically damped spring carries a velocity: it starts
   from rest gently, turns round smoothly when its target moves, and still never overshoots a target it was at rest
   for (after D. Holden, "Spring-It-On: The Game Developer's Spring-Roll-Call", theorangeduck.com, 2021).

   Two properties the scene relies on, both pinned in tests/unit/scene-spring.test.mjs:
   - exact for any step: the closed form of x'' = -2 w x' - w^2 (x - target), so one step of a second lands where a
     hundred steps of 10 ms land (a slow frame, or the software renderer's one frame a second, changes nothing);
   - it stays inside its targets: its response is a weighted average of the targets it has been given (the weights,
     w^2 t e^(-w t), are never negative), so a follower whose targets are held to a limit never passes the limit,
     however the target jumps about.
   story.mjs moves the levels with the same closed form, two stages in series (its own copy: it predates this). */

/** A spring at x, at rest. */
export const spring = (x = 0) => ({ x, v: 0 });

/** Advance s = { x, v } toward target over dt seconds. w: its natural frequency, 1/s (it is half way after 1.68 / w
    seconds, nine tenths after 3.89 / w, within a thousandth after 9.23 / w). Returns s. */
export function springStep(s, target, w, dt) {
  if (!(dt > 0)) return s;
  const d = s.x - target, e = Math.exp(-w * dt), k = s.v + w * d;
  s.x = target + (d + k * dt) * e;
  s.v = (s.v - w * k * dt) * e;
  return s;
}

/** Land on the target exactly once the spring is within eps of it and nearly still (so the scene comes to rest and a
    still read-out stops changing). Returns true when it is at rest on the target. */
export function springLand(s, target, eps, w) {
  if (s.x === target && s.v === 0) return true;
  if (Math.abs(s.x - target) < eps && Math.abs(s.v) < eps * w * 4) { s.x = target; s.v = 0; return true; }
  return false;
}

/** Put it somewhere, at rest. */
export function springSet(s, x, v = 0) { s.x = x; s.v = v; return s; }
