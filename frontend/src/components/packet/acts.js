// What Packet does: tricks for whoever taps him, and the habits he keeps when left alone.
//
// Each act bends what he "wants" for a while, and the springs do the acting.
//   play(me, t, u, want, dt)  t = seconds since it began, u = seconds until it ends
//   hold(me, t, u)            runs once he is posed, to put things in his paws
//   out                       how long he needs to pack up; acts without it are never cut short
//   whole                     packing up always takes that long, however early he is stopped
// Anything he gets out or sits down for is driven by min(t, u), so it plays backwards at the
// end, and he can be interrupted at any moment without a jump.
import * as THREE from "three";
import { clamp, hump, paws, smooth } from "./motion";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
const mix = (a, b, k) => a + (b - a) * k;
const hash = (n) => {
  const f = Math.sin(n * 127.1) * 43758.5453;
  return f - Math.floor(f);
};
const SIDES = [["L", 1], ["R", -1]];

// Paws meeting in front of his chest.
export const TOGETHER = paws({ armX: -0.91, armY: -0.15, armZ: 0.78, foreX: -0.22, foreZ: 1.29, curl: 0.3 });

// What he gets up to on his own, best ones early. Nobody waits long on a home page.
export const IDLE = ["rub", "laptop", "moth", "cookie", "scratch", "curious", "stretch"];
// What a tap brings, in order.
export const TAPS = ["wave", "cookie", "curious", "laptop", "rub", "moth", "scratch", "stretch"];

const LAP = { at: V(0, 0.72, 0.79), tilt: -0.10, turn: -0.98, open: 1.90 };
const NOSE = [0, 1.888, 0.640];
const BITES = [2.5, 3.9, 5.2, 6.4];

const flight = new THREE.CatmullRomCurve3([V(0.1, 0.9, -0.9), V(0.75, 1.9, -0.45), V(1.15, 2.35, 0.5), V(0.35, 2.55, 0.95), V(-0.75, 2.2, 0.9), V(-0.35, 1.75, 1.25), V(0.30, 2.15, 1.10), V(0, 1.90, 0.72)]);

/** Point his face at something, given where it is measured from his root. */
function watch(w, p, k = 1) {
  const near = Math.max(0.35, p.z) + 0.35;
  w.x = mix(w.x, clamp((Math.atan2(p.x, near) / 0.62) * 0.75, -1.2, 1.2), k);
  w.y = mix(w.y, clamp((-Math.atan2(p.y - 1.93, near) / 0.30) * 0.55, -1.2, 1.2), k);
}

export const ACTS = {
  wave: {
    time: 2.7,
    play(_, t, u, w) {
      const up = hump(0.05, 0.45, 2.1, 2.6, t);
      w.armXR = mix(w.armXR, -0.15, up);
      w.armZR = mix(w.armZR, -0.62, up);
      w.foreXR = mix(w.foreXR, -0.25, up);
      w.foreZR = mix(w.foreZR, -0.62 + Math.sin(t * 10.5) * 0.30, up);
      w.handZR = Math.sin(t * 10.5 - 0.7) * 0.22 * up;
      w.twistR = 1.35 * up;
      w.curlR = mix(w.curlR, 0.08, up);
      w.roll = -0.10 * up;
      w.smile = 1;
      w.open = 0.22 * hump(0.3, 0.5, 1.8, 2.2, t);
      w.ears = 0.5 * up;
      w.wag = 0.6;
    },
  },

  // Head on one side, nose working.
  curious: {
    time: 2.6,
    play(me, t, u, w) {
      const on = hump(0, 0.35, 2.0, 2.5, t);
      w.x *= 1 - 0.7 * on;
      w.y = w.y * (1 - on) - (0.16 + 0.07 * Math.sin(t * 11)) * on;
      w.roll = 0.27 * on;
      w.lean = 0.10 * on;
      w.ears = 0.9 * on;
      w.pupil = 0.62 + 0.12 * on;
      me.sniff = 0.35 * hump(0.4, 0.5, 1.7, 1.9, t);
    },
  },

  // Rubs his paws together like someone with a plan.
  rub: {
    time: 5.2,
    out: 0.6,
    play(me, t, u, w, dt) {
      const m = Math.min(t, u);
      const on = smooth(0, 0.45, m);
      if (m > 0.08) {
        // quick, quick, slow
        const pace = 0.35 + 0.65 * smooth(-0.5, 0.2, Math.sin(t * 1.9 + 0.6));
        me.act.memo.phase = (me.act.memo.phase ?? 0) + pace * dt * 14;
        const a = me.act.memo.phase;
        for (const [side, k] of SIDES) {
          // the paws slide past each other and the elbows see-saw
          const slide = Math.sin(a) * k;
          me.at("chest", 0.070 * k, 1.215, 0.590, tmp);
          w[`grip${side}`] = { p: tmp.clone(), point: V(-0.30 * k, 0.80, 0.50 + 0.25 * slide), palm: V(-k, -0.1, -0.12), elbow: V(0.9 * k, -0.45 + 0.35 * slide, 0) };
          me.arms[side].jig.set(0, 0.066 * slide, 0.050 * Math.cos(a) * k).multiplyScalar(on);
          me.arms[side].flick = 0.22 * slide * on;
          w[`curl${side}`] = 0.12;
        }
        w.roll += 0.06 * Math.sin(a * 0.5) * on;
        w.sway += 0.7 * Math.sin(a * 0.5) * on;
      }
      const look = t < 2.6 ? 0.5 : -0.5;
      w.x = mix(w.x, look, on * 0.9);
      w.y = mix(w.y, 0.16, on);
      w.lean = 0.09 * on;
      w.lid = 0.30 * on;
      w.tilt = 0.16 * on; // brows together: up to something
      w.low = 0.30 * on;
      w.smile = 1.25;
      w.ears = -0.25 * on;
      w.wag = 0.5;
    },
  },

  // Flops down, gets his laptop out and does some work.
  laptop: {
    time: 17.5,
    out: 2.7,
    play(me, t, u, w, dt) {
      const m = Math.min(t, u);
      const { laptop, act: { memo } } = me;
      const work = smooth(2.3, 2.6, m);
      const thinks = hump(8.6, 9.0, 10.5, 10.8, t) * work;
      const eager = me.excited ? 1 : 0;
      const burst = Math.max(eager, smooth(-0.55, -0.25, Math.sin(t * 1.25 - 1.6)));
      const going = work * burst * (1 - smooth(0.05, 0.4, thinks));

      w.sit = smooth(0.95, 1.35, m);
      w.turn = LAP.turn * smooth(0.55, 1.2, m);
      memo.lid = smooth(1.75, 2.3, m);
      laptop.screen.uRoll.value += going * dt * 1.6;

      // Right paw: behind his back, round with the laptop, then to the keys.
      if (m > 0.05 && m < 1.75) {
        const p = m < 0.75 ? me.at("spine", -0.50, 1.02, -0.36, tmp) : tmp.set(-0.36, 0, -0.02).applyMatrix4(laptop.object.matrix);
        w.gripR = { p: p.clone(), point: m < 0.75 ? V(0.5, -0.1, -0.8) : V(0.75, 0, 0.5), palm: m < 0.75 ? V(0.3, 0, 1) : V(0, 1, 0), elbow: V(-0.9, 0, -0.5) };
      }
      // Left paw: lifts the lid.
      if (m > 1.35 && m <= 2.3) {
        tmp.set(0.16, 0.02 + Math.sin(memo.lid * LAP.open) * 0.44, 0.25 - Math.cos(memo.lid * LAP.open) * 0.44).applyMatrix4(laptop.object.matrix);
        tmp.y = Math.min(tmp.y, 1.05);
        tmp.z = Math.min(tmp.z, 0.80);
        w.gripL = { p: tmp.clone(), point: V(-0.2, 0.2, 1), palm: V(0, -0.5, 0.6) };
      }
      for (const [side, k] of SIDES) {
        if (w[`grip${side}`] || m <= 1.75) continue;
        const beat = t * 8.5 + (k > 0 ? 0 : 0.5);
        const key = Math.floor(beat);
        const press = Math.sin((beat - key) * Math.PI);
        const reach = 0.15 * k + (hash(key * 2 + k) - 0.5) * 0.13 * going;
        tmp.set(reach, 0.080, -0.27 + (hash(key + k * 7) - 0.5) * 0.07 * going).applyMatrix4(laptop.object.matrix);
        w[`grip${side}`] = { p: tmp.clone(), point: V(-0.10 * k, -0.22, 1), palm: V(0, -1, -0.2) };
        me.arms[side].jig.y = 0.070 * press * going;
        w[`curl${side}`] = 0.30;
        me.arms[side].flick = 0.55 * (press - 0.4) * going;
      }
      if (thinks > 0.05) {
        // paw to his chin: hmm
        me.at("head", -0.13, 1.585, 0.56, tmp);
        w.gripR = { p: tmp.clone(), point: V(0.25, 0.95, 0.15), palm: V(0.3, 0.1, -1) };
        w.curlR = 0.7;
      }

      // Eyes on the screen, except when someone moves, or to share a smile.
      const peek = Math.max(smooth(1.4, 0.9, me.t - me.pointer.seen), eager, hump(5.6, 5.8, 7.0, 7.3, t), hump(13.2, 13.4, 14.6, 14.9, t)) * work;
      const down = smooth(1.2, 1.7, m);
      w.heed = mix(1, peek, down);
      w.x = mix(w.x * mix(1, peek, down), -0.35, thinks);
      w.y = mix(mix(w.y, mix(0.95, w.y * 0.6 + 0.1, peek), down), -0.55, thinks);
      w.roll = 0.16 * thinks - 0.05 * peek * down;
      w.lid = 0.10 * down * (1 - peek);
      w.ears = 0.7 * Math.max(peek * down, hump(10.7, 10.9, 11.6, 12.0, t));
      w.smile = mix(0.5, 1, Math.max(peek, hump(10.7, 10.9, 12, 12.4, t)));
      w.pupil = 0.62 + 0.10 * peek;
      w.glow = memo.lid * (1 - 0.7 * peek); // the screen, reflected in his eyes
      w.lean = 0.05 * down + 0.05 * going;
      w.wag = 0.12 + 0.35 * peek;
    },
    hold(me, t, u) {
      const m = Math.min(t, u);
      const { object: o, lid } = me.laptop;
      o.visible = m > 0.6;
      // From behind his back, round his right side, and down onto his lap.
      const go = smooth(0.75, 1.75, m);
      me.at("spine", -0.05, 1.02, -0.50, tmp);
      tmp2.set(-1.05, 1.15, 0.45);
      const a = (1 - go) * (1 - go), b = 2 * go * (1 - go), c = go * go;
      o.position.set(0, 0, 0).addScaledVector(tmp, a).addScaledVector(tmp2, b).addScaledVector(LAP.at, c);
      o.rotation.set(mix(-1.45, LAP.tilt, go), mix(0, 0, go) + 0.5 * Math.sin(Math.PI * go), 0);
      o.scale.setScalar(mix(0.72, 1, smooth(0, 0.4, go)));
      lid.rotation.x = smooth(1.75, 2.3, m) * LAP.open;
      o.updateMatrix();
    },
    done: (me) => (me.laptop.object.visible = false),
  },

  // A cookie from the pocket of his hoodie. (The only one this website uses.)
  cookie: {
    time: 9,
    out: 1.5,
    play(me, t, u, w) {
      const { memo } = me.act;
      const m = Math.min(t, u);
      const taken = memo.taken ?? 0;
      const gone = taken >= BITES.length;
      const next = BITES.find((b) => t < b + 0.5) ?? 99;
      const lift = hump(next - 0.42, next - 0.06, next + 0.1, next + 0.5, t) * smooth(1.0, 1.5, u);
      if (!gone && t >= BITES[taken] && u > 1.2) {
        memo.taken = taken + 1;
        me.s.pitch.v += 1.6;
        me.cookie.crumble(me.at("head", 0, 1.74, 0.62));
      }
      const chew = (memo.taken ? 1 : 0) * smooth(0.12, 0.3, t - (BITES[(memo.taken ?? 1) - 1] ?? 0)) * (1 - lift) * (1 - smooth(1.15, 1.4, t - (BITES[(memo.taken ?? 1) - 1] ?? 0)));

      // Into the pocket, then up in both paws.
      const pull = smooth(0.55, 1.1, m);
      me.at("spine", 0, 0.92, 0.50, tmp);
      me.at("chest", 0, 1.23, 0.62, tmp2);
      const c = tmp.lerp(tmp2, pull).clone();
      me.at("head", 0, 1.600, 0.680, tmp2);
      c.lerp(tmp2, lift);
      const both = smooth(0.7, 0.9, m);
      if (!gone) {
        w.gripR = { p: V(c.x - 0.215, c.y - 0.095, c.z - 0.075), point: V(0.30, 0.42, 0.75), palm: V(1, 0, -0.25) };
        if (both > 0.5) w.gripL = { p: V(c.x + 0.215, c.y - 0.095, c.z - 0.075), point: V(-0.30, 0.42, 0.75), palm: V(-1, 0, -0.25) };
        w.curlL = w.curlR = 0.35;
      } else if (u > 0.5) {
        // all gone; pat the tummy
        me.at("spine", -0.13, 0.98, 0.53, tmp);
        w.gripR = { p: tmp.clone(), point: V(0.95, 0, 0.15), palm: V(0.05, 0, -1) };
        me.arms.R.jig.z = 0.06 * Math.max(0, Math.sin(t * 13));
        w.curlR = 0.1;
      }
      const busy = smooth(0.1, 0.5, m) * (gone ? 0 : 1);
      w.x = mix(w.x, 0, busy * (1 - 0.6 * chew));
      w.y = mix(w.y, mix(0.62, 0.22, lift), busy * (1 - 0.8 * chew));
      w.lean = 0.05 * lift;
      w.open = Math.max(0.95 * hump(next - 0.3, next - 0.08, next, next + 0.07, t) * lift, 0.26 * chew * (0.5 + 0.5 * Math.sin(t * 17)));
      // and he licks the crumbs off his lip
      w.lick = hump(7.60, 7.75, 8.25, 8.45, t) * smooth(0, 0.4, u) * (gone ? 1 : 0);
      w.lickX = Math.cos((t - 7.65) * 5.5);
      w.open = Math.max(w.open, 0.34 * w.lick);
      w.pupil = mix(0.62, 0.86, busy * (1 - chew) * (1 - smooth(2.4, 2.6, t)));
      w.lid = 0.14 * chew + (gone ? 0.35 * smooth(6.9, 7.2, t) * smooth(0, 0.5, u) : 0);
      w.low = 0.55 * chew + (gone ? 0.4 : 0);
      w.ears = 0.6 * busy * (1 - chew);
      w.smile = 1.1;
      w.wag = 0.7;
      w.roll = 0.06 * Math.sin(t * 5) * chew;
      me.sniff = 0.25 * chew + 0.3 * hump(1.4, 1.5, 2.0, 2.1, t);
    },
    hold(me, t, u) {
      const { memo } = me.act;
      const m = Math.min(t, u);
      const o = me.cookie.object;
      const taken = memo.taken ?? 0;
      o.visible = m > 0.5 && taken < BITES.length;
      if (!o.visible) return;
      me.cookie.show(taken);
      // It goes wherever his paws really are.
      const a = me.m.handR.elements, b = me.m.handL.elements;
      const both = smooth(0.85, 1.25, m);
      tmp.set(a[12] + 0.215, a[13] + 0.095, a[14] + 0.075);
      tmp2.set((a[12] + b[12]) / 2, (a[13] + b[13]) / 2 + 0.095, (a[14] + b[14]) / 2 + 0.075);
      o.position.copy(tmp).lerp(tmp2, both);
      o.rotation.set(-0.30, 0.12 * Math.sin(t * 1.3), 0.06 * Math.sin(t * 2.1));
      o.scale.setScalar(smooth(0.5, 0.8, m) * me.cookie.size);
    },
    done: (me) => (me.cookie.object.visible = false),
  },

  // A moth takes a fancy to his nose.
  moth: {
    time: 9.6,
    out: 1.2,
    whole: true, // the moth always gets its full time to fly off
    play(me, t, u, w) {
      const { memo } = me.act;
      if (t + u < 9.5) memo.shooed ??= { at: t, long: u }; // someone tapped him: off it goes
      const stay = memo.shooed ? 1 - smooth(0, 0.25, t - memo.shooed.at) : 1;
      const p = memo.at ?? tmp.copy(flight.points[0]);
      const sat = hump(3.7, 3.9, 6.05, 6.1, t) * stay;
      const sneeze = hump(5.45, 5.9, 6.0, 6.08, t) * stay; // the wind-up
      const burst = hump(6.02, 6.08, 6.3, 6.6, t) * stay;
      watch(w, p, smooth(0.5, 0.9, t) * smooth(0, 0.6, u) * (1 - sat));
      w.x *= 1 - sat;
      w.y = mix(w.y, 0.06, sat) - 0.75 * sneeze + 1.1 * burst;
      w.cross = 0.85 * sat * (1 - sneeze);
      w.ears = 0.9 * smooth(0.5, 1, t) * smooth(0, 0.6, u) * (1 - burst);
      w.pupil = mix(0.70, 0.46, sat);
      w.lid = sat * -0.15 + sneeze * 0.75 + burst * 1.05;
      w.low = 0.45 * burst;
      w.open = 0.45 * sneeze + 0.9 * burst + 0.15 * sat * (1 - sneeze);
      w.smile = 0.7;
      me.sniff = 0.45 * hump(4.7, 4.8, 5.8, 6.0, t);
      if (t > 6.02 && !memo.achoo && !memo.shooed) {
        memo.achoo = true;
        me.s.squash.v -= 2.4;
        me.s.pitch.v += 5;
        for (const seg of me.tail) seg.x.v += 1.4;
      }
      // Frozen on tiptoe while it sits there; then a wistful reach as it goes.
      if (sat > 0.3)
        for (const [side, k] of SIDES) {
          me.at("chest", 0.27 * k, 1.20, 0.50, tmp);
          w[`grip${side}`] = { p: tmp.clone(), point: V(0.35 * k, 0.45, 0.8), palm: V(0, -0.6, 0.8) };
          w[`curl${side}`] = -0.1;
        }
      const reach = hump(6.9, 7.3, 8.4, 9.0, t) * smooth(0, 0.6, u);
      if (reach > 0.2 && !memo.shooed) {
        me.at("chest", -0.42, 1.72, 0.42, tmp);
        w.gripR = { p: tmp.clone(), point: V(-0.15, 0.95, 0.25), palm: V(0.1, -0.2, 1), elbow: V(-0.9, -0.6, 0) };
        w.curlR = 0.3 + 0.5 * Math.sin(t * 7);
        w.roll = 0.08 * reach;
      }
    },
    hold(me, t, u) {
      const { memo } = me.act;
      const { object: o, flap } = me.moth;
      o.visible = true;
      memo.left ??= t > 6.05 ? { at: 6.05, long: 2.95 } : memo.shooed;
      const away = memo.left ? smooth(0, 1, (t - memo.left.at) / memo.left.long) : 0;
      const nose = me.at("head", ...NOSE, tmp2);
      if (away > 0) {
        memo.from ??= o.position.clone();
        // up and off towards the moon
        tmp.set(-0.75, 3.3, -5.5).sub(memo.from).multiplyScalar(away).add(memo.from);
        tmp.x += Math.sin(away * 9) * 0.35 * (1 - away);
        tmp.y += Math.sin(away * Math.PI) * 0.55;
        o.position.copy(tmp);
        o.scale.setScalar(0.92 * (1 - smooth(0.75, 1, away)));
      } else {
        const in_ = smooth(0, 1, t / 3.8) * 0.5 + Math.min(1, t / 3.8) * 0.5;
        flight.getPoint(in_, tmp);
        const flit = 1 - smooth(0.8, 1, in_);
        tmp.x += 0.07 * Math.sin(t * 7.1) * flit;
        tmp.y += (0.09 * Math.sin(t * 9.3) + 0.05 * Math.sin(t * 15)) * flit;
        o.position.copy(tmp).lerp(nose, smooth(0.86, 1, in_));
        o.scale.setScalar(0.92);
      }
      const resting = hump(3.75, 3.95, 6.0, 6.05, t) * (memo.left ? 1 - smooth(0, 0.12, t - memo.left.at) : 1);
      flap(mix(0.35 + 0.85 * Math.sin(t * 46), 0.52 + 0.42 * Math.sin(t * 3.2), resting));
      // In flight it faces where it is going; on his nose it faces him.
      memo.last ??= o.position.clone();
      const dx = o.position.x - memo.last.x, dz = o.position.z - memo.last.z;
      if (Math.hypot(dx, dz) > 0.002 && resting < 0.5) memo.yaw = Math.atan2(dx, dz);
      o.rotation.set(mix(0.25, 1.0, resting), mix(memo.yaw ?? 0, 0, resting), 0, "YXZ");
      memo.last.copy(o.position);
      memo.at = (memo.at ?? new THREE.Vector3()).copy(o.position);
    },
    done: (me) => (me.moth.object.visible = false),
  },

  // Finds the itch. His foot joins in.
  scratch: {
    time: 4.6,
    out: 0.6,
    play(me, t, u, w) {
      const m = Math.min(t, u);
      const on = smooth(0.1, 0.5, m);
      const good = smooth(1.0, 1.6, t) * smooth(0.2, 0.7, u);
      if (m > 0.1) {
        const go = Math.sin(t * 24);
        me.at("spine", -0.17 + 0.05 * Math.sin(t * 1.6), 0.97, 0.525, tmp);
        w.gripR = { p: tmp.clone(), point: V(0.9, -0.25, 0.2), palm: V(0.05, 0, -1) };
        me.arms.R.jig.set(0.018 * go, 0.040 * go, 0).multiplyScalar(on);
        w.curlR = 0.65;
        me.arms.R.flick = 0.25 * go * on;
      }
      w.thumpR = 0.75 * Math.max(0, Math.sin(t * 26)) * good * smooth(-0.3, 0.1, Math.sin(t * 2.2 + 0.4));
      w.roll = 0.20 * good;
      w.y = mix(w.y, -0.30, good);
      w.x = mix(w.x, 0.25, on);
      w.lid = 0.62 * good;
      w.low = 0.45 * good;
      w.smile = 1.2;
      w.open = 0.12 * good;
      w.ears = -0.35 * good;
      w.sway = 1.1 * on;
      w.wag = 0.5;
    },
  },

  // A long stretch and a yawn.
  stretch: {
    time: 3.8,
    out: 0.7,
    play(me, t, u, w) {
      const m = Math.min(t, u);
      stretchOut(w, smooth(0.15, 0.9, m) * smooth(0.2, 1.0, u), t);
      if (t > 3.0 && !me.act.memo.shook) {
        me.act.memo.shook = true;
        me.s.yaw.v += 5; // and a shake of the head
      }
    },
  },

  // Yawns, sits, rolls over and curls up with his tail round him, until somebody comes.
  sleep: {
    time: Infinity,
    out: 1.6,
    play(me, t, u, w) {
      const up = smooth(0.45, 1.45, u);
      const eyes = u === Infinity ? 1 : 0; // disturbed: his eyes open at once, the rest follows
      stretchOut(w, hump(0.2, 0.9, 1.7, 2.3, t) * up, t);
      const nod = smooth(2.0, 3.0, t) * eyes;
      w.sit = hump(2.0, 2.6, 1e8, 1e9, t) * smooth(0, 0.7, u);
      w.curl = smooth(3.0, 3.6, t) * up;
      w.x *= 1 - nod;
      w.y = mix(w.y, 0.5, nod);
      w.lid = Math.max(w.lid, nod);
      w.low = Math.max(w.low, 0.45 * nod);
      w.tilt = -0.1 * nod;
      w.ears = -0.5 * nod;
      w.smile = mix(w.smile, 0.5, nod);
      w.wag = mix(w.wag, 0.02, nod);
      if (w.curl > 0.1) {
        // paws under his chin; now and then they run after something in a dream
        const dream = smooth(0.90, 0.97, Math.sin(t * 0.55)) * Math.sin(t * 19) * 0.02;
        for (const [side, k] of SIDES) {
          tmp.set(k > 0 ? 0.62 : 0.30, k > 0 ? 0.09 : 0.14, k > 0 ? 0.42 : 0.46);
          w[`grip${side}`] = { p: tmp.clone(), point: V(k > 0 ? -0.35 : 0.55, -0.1, 0.8), palm: V(0, -1, 0) };
          me.arms[side].jig.set(dream * k, dream, 0);
          w[`curl${side}`] = 0.8;
        }
      }
    },
  },
};

function stretchOut(w, on, t) {
  if (on <= 0) return;
  const quiver = 0.02 * Math.sin(t * 31) * on;
  for (const [side, k] of SIDES) {
    w[`armX${side}`] = mix(w[`armX${side}`], 0.10, on);
    w[`armZ${side}`] = mix(w[`armZ${side}`], (0.92 + quiver) * k, on);
    w[`foreX${side}`] = mix(w[`foreX${side}`], -0.20, on);
    w[`foreZ${side}`] = mix(w[`foreZ${side}`], 1.05 * k, on);
    w[`curl${side}`] = mix(w[`curl${side}`], -0.25, on);
  }
  w.x *= 1 - on;
  w.y = mix(w.y, -0.85, on);
  w.lean = -0.10 * on;
  w.lid = 1.02 * on;
  w.low = 0.45 * on;
  w.open = 1.05 * on;
  w.ears = -0.6 * on;
  w.smile = mix(w.smile, 0.2, on);
}
