export const FRONT = { from: 2.2, full: 5, run: 4.7, reach: 2.1, soft: 0.06 };

export function frontAt(z) {
  if (!(z > FRONT.from)) return 0;
  const left = (FRONT.full - z) / (FRONT.full - FRONT.from);
  return left <= 0 ? FRONT.reach : FRONT.reach * Math.min(1, -Math.log(left) / FRONT.run);
}

export const GLSL_FRONT = `
uniform vec4 uFront;
float behindFront(vec2 frag){ return uFront.z - length((frag - uLens.xy) / uLens.z - uFront.xy); }
float onMap(vec2 frag){ return uFront.z <= 0.0 ? 0.0 : smoothstep(0.0, ${FRONT.soft.toFixed(3)}, behindFront(frag)); }
`;
export const mapSide = glsl => (glsl.includes('uniform vec4 uFront;') ? '' : GLSL_FRONT) + `
float mapShare(){ return uFront.w < 0.0 ? uFade : uFront.w * onMap(gl_FragCoord.xy); }
float mapK(){ return mix(1.0, 1.0 - smoothstep(uLens.z - 1.5, uLens.z + 0.5, length(gl_FragCoord.xy - uLens.xy)), uLens.w) * mapShare(); }
`;
