// Small maths shared by everything that moves.
export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Rises to 1 between a and b, falls back to 0 between c and d. */
export const hump = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
export const between = (lo, hi) => lo + Math.random() * (hi - lo);

/** A damped spring. `f` is how fast it moves (Hz); `z` below 1 overshoots. */
export class Spring {
  constructor(f, z, x = 0) {
    this.k = (TAU * f) ** 2;
    this.c = 2 * z * TAU * f;
    this.x = x;
    this.v = 0;
  }
  to(target, dt, push = 0) {
    this.v += (this.k * (target - this.x) - this.c * this.v + push) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

/** The same pose for both arms; the right is the mirror of the left. */
export function paws({ armX = 0, armY = 0, armZ = 0, foreX = 0, foreZ = 0, handZ = 0, reach = 0, twist = 0, curl = 0 }) {
  return {
    armXL: armX, armYL: -armY, armZL: -armZ, foreXL: foreX, foreZL: -foreZ, handZL: -handZ, reachL: reach, twistL: twist, curlL: curl,
    armXR: armX, armYR: armY, armZR: armZ, foreXR: foreX, foreZR: foreZ, handZR: handZ, reachR: reach, twistR: twist, curlR: curl,
  };
}
