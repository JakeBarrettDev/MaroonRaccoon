// Packet himself: loads the sculpt, dresses it, and moves it.
// Nothing here is a recorded clip. Every pose is worked out each frame from springs,
// so he reacts to whatever the visitor does and never repeats exactly.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clothMaterial, eyeMaterial, furMaterial, PALETTE } from "./materials";

export const PACKET_URL = "/models/packet.glb";

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Rises to 1 between a and b, falls back to 0 between c and d. */
const hump = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
const between = (lo, hi) => lo + Math.random() * (hi - lo);

/** A damped spring. `f` is how fast it moves (Hz); `z` below 1 overshoots. */
class Spring {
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

const ARM = ["armX", "armY", "armZ", "foreX", "foreZ", "handZ", "reach", "twist", "curl"];
// Which way his left hand points at rest; twisting about it turns the palm.
const HAND_AXIS = new THREE.Vector3(0.28, -0.15, 0.04).normalize();
const Z = new THREE.Vector3(0, 0, 1);
const LASH = new THREE.Color("#0b0807");
const LASH_SHUT = new THREE.Color("#8a7767");
const turn = new THREE.Quaternion();
const axis = new THREE.Vector3();
const SHELLS = { face: 22, tail: 20, body: 18, hands: 5 };

export class Packet {
  static async load(url = PACKET_URL) {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    return new Packet(gltf.scene);
  }

  constructor(scene) {
    this.object = scene;
    this.bones = {};
    this.rest = {};
    this.face = { uOpen: { value: 0 }, uSmile: { value: 0.6 }, uDrag: { value: new THREE.Vector3() } };
    this.tailDrag = { ...this.face, uDrag: { value: new THREE.Vector3() } };
    this.gaze = { uGaze: { value: new THREE.Vector3(0, 0, 1) }, uPupil: { value: 0.36 } };
    this.shells = [];
    this.dress(scene);
    this.addEyes();
    this.addWhiskers();
    this.springs();

    this.pointer = { x: 0, y: 0, seen: 0, speed: 0 };
    this.t = 0;
    this.trick = null;
    this.nextTrick = 0;
    this.blinkAt = 2;
    this.earAt = 3;
    this.glance = { at: 7, until: 0, x: 0, y: 0 };
    this.dart = { x: 0, y: 0 };
    this.dartAt = 1;
    this.shuffleAt = 6;
    this.excited = false;
    this.y = 0;
    this.vy = 0;
  }

  // ---------------------------------------------------------------- looks

  dress(scene) {
    const meshes = [];
    scene.traverse((o) => {
      if (o.isBone) {
        this.bones[o.name] = o;
        this.rest[o.name] = o.position.clone();
      }
      if (o.isSkinnedMesh) meshes.push(o);
    });
    const kinds = { face: "head", tail: "tail", body: "body", hands: "hand" };
    for (const mesh of meshes) {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      const kind = kinds[mesh.name];
      if (kind) {
        const uniforms = mesh.name === "tail" ? this.tailDrag : this.face;
        mesh.material = furMaterial(kind, 0, uniforms);
        // The hairs: one mesh drawn many times over, each copy a little further out.
        const n = SHELLS[mesh.name];
        const geo = new THREE.InstancedBufferGeometry();
        geo.index = mesh.geometry.index;
        geo.attributes = mesh.geometry.attributes;
        geo.instanceCount = n;
        const fur = new THREE.SkinnedMesh(geo, furMaterial(kind, n, uniforms));
        fur.bind(mesh.skeleton, mesh.bindMatrix);
        fur.frustumCulled = false;
        fur.receiveShadow = true;
        mesh.parent.add(fur);
        this.shells.push(fur);
      } else if (mesh.name === "hoodie") mesh.material = clothMaterial("#6f0a11", true);
      else if (mesh.name === "strings") mesh.material = clothMaterial("#fbf6ee");
      else if (mesh.name === "nose") {
        mesh.material = new THREE.MeshPhysicalMaterial({ color: "#15100f", roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25 });
      }
    }
  }

  addEyes() {
    const R = 0.070;
    const ball = new THREE.SphereGeometry(R, 32, 24);
    // Upper lid and lower lid: caps a hair larger than the eye that swing over it.
    const lid = new THREE.SphereGeometry(R * 1.05, 32, 16, 0, TAU, 0, Math.PI / 2);
    const eye = eyeMaterial(this.gaze);
    const skin = new THREE.MeshStandardMaterial({ color: "#1c1512", roughness: 0.9, side: THREE.DoubleSide });
    // The line along the edge of the upper lid; it is what you see when he shuts his eyes.
    const lash = new THREE.TorusGeometry(R * 1.045, R * 0.05, 8, 40);
    const ink = this.ink = new THREE.MeshStandardMaterial({ color: LASH, roughness: 0.8 });
    this.eyes = [1, -1].map((side) => {
      const g = new THREE.Group();
      g.position.set(0.150 * side, 1.945 - this.restWorldY("head"), 0.302 - this.rest.head.z);
      g.rotation.y = 0.22 * side; // a raccoon's eyes look slightly outwards
      const upper = new THREE.Mesh(lid, skin);
      const lower = new THREE.Mesh(lid, skin);
      const line = new THREE.Mesh(lash, ink);
      line.rotation.x = Math.PI / 2;
      upper.add(line);
      g.add(new THREE.Mesh(ball, eye), upper, lower);
      this.bones.head.add(g);
      return { g, upper, lower, side };
    });
  }

  addWhiskers() {
    const hair = new THREE.MeshStandardMaterial({ color: "#f4ede2", roughness: 0.6, transparent: true, opacity: 0.8 });
    this.whiskers = [1, -1].map((side) => {
      const g = new THREE.Group();
      g.position.set(0.062 * side, 1.795 - this.restWorldY("head"), 0.55 - this.rest.head.z);
      for (let i = 0; i < 5; i++) {
        const rise = (i - 1.6) * 0.075;
        const long = 0.40 - Math.abs(i - 2) * 0.035;
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(0, (i - 2) * 0.012, -i * 0.012),
          new THREE.Vector3(side * long * 0.55, rise * 0.7 + 0.025, -0.05),
          new THREE.Vector3(side * long, rise - 0.045, -0.22)
        );
        const tube = new THREE.TubeGeometry(curve, 14, 0.0027, 4);
        // taper to a point
        const at = tube.attributes.position, mid = new THREE.Vector3(), v = new THREE.Vector3();
        for (let k = 0; k < at.count; k++) {
          const f = Math.floor(k / 5) / 14;
          curve.getPointAt(f, mid);
          v.fromBufferAttribute(at, k).sub(mid).multiplyScalar(1 - 0.8 * f).add(mid);
          at.setXYZ(k, v.x, v.y, v.z);
        }
        g.add(new THREE.Mesh(tube, hair));
      }
      this.bones.head.add(g);
      return g;
    });
  }

  restWorldY(name) {
    let y = 0;
    for (let b = this.bones[name]; b?.isBone; b = b.parent) y += this.rest[b.name].y;
    return y;
  }

  // ---------------------------------------------------------------- motion

  springs() {
    const s = (this.s = {
      eyeX: new Spring(5.5, 0.9), eyeY: new Spring(5.5, 0.9),
      yaw: new Spring(1.5, 0.62), pitch: new Spring(1.5, 0.7), roll: new Spring(1.3, 0.55),
      chestYaw: new Spring(1.0, 0.7), lean: new Spring(1.2, 0.6), sway: new Spring(0.8, 0.8),
      squash: new Spring(3.2, 0.32),
      lidTop: new Spring(9, 1), lidLow: new Spring(7, 1), lidTilt: new Spring(4, 0.8), open: new Spring(6, 0.6), smile: new Spring(3, 0.8, 0.6), pupil: new Spring(3, 0.7, 0.36),
      earL: new Spring(3.4, 0.28), earR: new Spring(3.1, 0.28), earTilt: new Spring(2.4, 0.5),
      whisk: new Spring(5, 0.25), strL: new Spring(1.9, 0.16), strR: new Spring(2.1, 0.16), strZ: new Spring(2.0, 0.18),
      wag: new Spring(1.2, 0.8),
    });
    for (const side of ["L", "R"])
      for (const j of ARM) s[j + side] = new Spring(2.3, 0.6);
    this.tail = Array.from({ length: 7 }, (_, i) => ({ y: new Spring(1.9 - i * 0.1, 0.32), x: new Spring(2.0 - i * 0.1, 0.34) }));
  }

  /** Fewer layers of hair, for slower machines. The fur gets coarser, not shorter. */
  thin(share) {
    for (const fur of this.shells) {
      const n = Math.max(5, Math.round(fur.geometry.instanceCount * share));
      fur.geometry.instanceCount = fur.material.userData.shells.value = n;
    }
  }

  /** Pointer in units of half a screen away from his face. */
  look(x, y) {
    const p = this.pointer;
    if (this.t - p.seen > 92) this.startle = this.t + 0.7;
    p.speed = Math.min(6, p.speed + Math.hypot(x - p.x, y - p.y) * 1.2);
    p.x = clamp(x, -1.3, 1.3);
    p.y = clamp(y, -1.3, 1.3);
    p.seen = this.t;
  }

  /** Something happened on the page (a scroll, say): not worth looking at, but no time to nod off. */
  stir() {
    this.pointer.seen = Math.max(this.pointer.seen, this.t - 3);
  }

  perform(name) {
    if (this.trick && this.t - this.trick.at < TRICKS[this.trick.name].time) return;
    const order = ["wave", "wash", "curious"];
    const pick = name ?? order[this.nextTrick++ % order.length];
    this.trick = { name: pick, at: this.t };
  }

  /** Arrive by dropping onto the hill. */
  enter() {
    this.y = 0.28;
    this.vy = 0.9;
    this.greet = true;
  }

  update(dt) {
    if (!(dt > 0)) return; // two frames can share a timestamp, and the springs divide by dt
    // Fixed small steps keep the springs steady whatever the screen's frame rate.
    const steps = Math.max(1, Math.ceil(dt / 0.009));
    for (let i = 0; i < steps; i++) this.step(dt / steps);
    this.pose();
  }

  step(dt) {
    const { s, pointer: p } = this;
    const t = (this.t += dt);
    p.speed *= Math.exp(-dt * 2.2);
    const idle = t - p.seen;
    const sleepy = smooth(90, 97, idle);

    // What this moment asks of him; a trick can override any of it.
    // At rest his paws hang loosely in front of his belly, the way a standing raccoon holds them.
    this.sniff = 0;
    const want = {
      x: p.x, y: p.y, roll: 0, lean: 0, bodyYaw: 0, sway: Math.sin(t * 0.62) * 0.5,
      ...paws({ armX: -0.24, armZ: 0.68, foreX: -1.02, foreZ: 1.10, curl: 0.4 }),
      lid: 0, tilt: 0, low: 0, open: 0, smile: 0.55, pupil: 0.62, ears: 0, wag: 0.12 + Math.min(p.speed, 3) * 0.12,
    };

    // Left alone, he looks about; left longer, he nods off.
    const g = this.glance;
    if (t > g.at) {
      g.until = t + between(1.2, 2.6);
      g.at = g.until + between(3, 7);
      g.x = between(-1, 1);
      g.y = between(-0.35, 0.3);
    }
    if (idle > 2.5) {
      const on = t < g.until;
      want.x = on ? g.x : 0;
      want.y = on ? g.y : 0;
      want.roll = on ? g.x * -0.09 : 0;
    }
    if (sleepy > 0) {
      want.x *= 1 - sleepy;
      want.y = 0.75 * sleepy + 0.06 * Math.sin(t * 1.4);
      want.lid = sleepy;
      want.tilt = -0.1 * sleepy;
      want.low = 0.45 * sleepy;
      want.ears = -0.5 * sleepy;
      want.smile = 0.35;
      want.wag = 0.1;
    }
    if (t < (this.startle ?? 0)) {
      Object.assign(want, { lid: -0.2, open: 0.25, ears: 0.8, pupil: 0.5, smile: 0.2 });
    } else if (this.excited) {
      // Someone is hovering over "Get a quote": ears up, paws together, leaning in.
      Object.assign(want, { ears: 0.8, smile: 1, open: 0.18, pupil: 0.74, wag: 0.7, lean: 0.07 },
        TOGETHER);
    }

    if (this.trick) {
      const { name, at } = this.trick;
      const tt = t - at;
      if (tt > TRICKS[name].time) this.trick = null;
      else TRICKS[name].play(this, tt, want);
    }

    // Eyes are never perfectly still, and nor are feet.
    if (t > this.dartAt) {
      this.dart = { x: between(-0.10, 0.10), y: between(-0.06, 0.06) };
      this.dartAt = t + between(0.5, 1.9);
    }
    if (t > this.shuffleAt && !this.trick && !sleepy) {
      this.shuffle = { at: t, side: Math.random() < 0.5 ? "L" : "R" };
      this.shuffleAt = t + between(5, 11);
    }

    // Blinks, sometimes twice.
    if (t > this.blinkAt) {
      this.blinkEnd = t + 0.11;
      this.blinkAt = t + (Math.random() < 0.18 ? 0.26 : between(2.2, 5.5));
    }
    const shut = t < (this.blinkEnd ?? 0);
    // Ear flicks.
    if (t > this.earAt) {
      (Math.random() < 0.5 ? s.earL : s.earR).v += between(5, 9) * (Math.random() < 0.5 ? -1 : 1);
      this.earAt = t + between(2.5, 6);
    }

    // Gravity.
    const wasUp = this.y > 0;
    let slam = 0;
    if (wasUp || this.vy > 0) {
      this.vy -= 15 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        slam = -this.vy;
        this.y = this.vy = 0;
        s.squash.v -= slam * 3.0;
        for (const seg of this.tail) seg.x.v += slam * 0.45;
        if (this.greet) {
          this.greet = false;
          this.perform("wave");
        }
      }
    }
    const air = this.y > 0.02 ? 1 : 0;

    // Eyes lead, the head follows, the shoulders come last.
    s.eyeX.to(clamp(want.x * 0.42 + this.dart.x * (1 - sleepy), -0.42, 0.42), dt);
    s.eyeY.to(clamp(want.y * 0.36 + this.dart.y * (1 - sleepy), -0.30, 0.30), dt);
    const v0 = s.yaw.v;
    s.yaw.to(want.x * 0.62, dt);
    s.pitch.to(want.y * 0.30, dt);
    s.roll.to(want.roll - want.x * want.y * 0.10, dt);
    s.chestYaw.to(want.x * 0.24 + want.bodyYaw, dt);
    s.lean.to(want.lean, dt);
    s.sway.to(want.sway, dt);
    s.squash.to(0, dt);

    s.lidTop.to(shut ? 1.08 : want.lid, dt);
    s.lidTilt.to(want.tilt, dt);
    s.lidLow.to(shut ? 0.45 : want.low, dt);
    s.open.to(want.open, dt);
    s.smile.to(want.smile, dt);
    s.pupil.to(want.pupil, dt);

    // Loose parts are pushed around by the rest of him.
    const accel = (s.yaw.v - v0) / dt;
    const lift = air ? -this.vy * 0.9 : 0;
    s.earL.to(-lift * 0.12, dt, -accel * 0.35 + slam * 40);
    s.earR.to(lift * 0.12, dt, -accel * 0.35 - slam * 40);
    s.earTilt.to(want.ears, dt);
    s.whisk.to(-s.yaw.v * 0.06 + (this.sniff ?? 0) * Math.sin(t * 38), dt, slam * 20);
    s.strL.to(-s.chestYaw.v * 0.25 - s.sway.v * 0.05, dt, slam * 25);
    s.strR.to(-s.chestYaw.v * 0.25 - s.sway.v * 0.05, dt, -slam * 25);
    s.strZ.to(-s.lean.x + lift * 0.35, dt, -slam * 30);
    s.wag.to(want.wag, dt);

    this.wagPhase = (this.wagPhase ?? 0) + dt * (1.5 + s.wag.x * 4.2);
    this.tail.forEach((seg, i) => {
      const wave = Math.sin(this.wagPhase - i * 0.55);
      seg.y.to(wave * (0.05 + s.wag.x * 0.085) - s.chestYaw.v * 0.10, dt);
      seg.x.to(Math.sin(t * 1.1 - i * 0.5) * 0.045 + lift * 0.05, dt);
    });

    for (const side of ["L", "R"])
      for (const j of ARM)
        s[j + side].to(want[j + side] + (j === "armZ" ? (side === "L" ? 1 : -1) * lift * 0.22 : 0), dt);
  }

  pose() {
    const { s, bones: b, rest, t } = this;
    const breath = Math.sin(t * 1.9);
    const q = clamp(s.squash.x, -0.32, 0.3);
    b.root.scale.set(1 - q * 0.55, 1 + q, 1 - q * 0.55);
    b.root.position.y = this.y;

    const sway = s.sway.x;
    b.hips.position.x = sway * 0.022;
    b.hips.position.y = rest.hips.y - Math.abs(sway) * 0.006 + breath * 0.004;
    b.hips.rotation.set(s.lean.x * 0.4, s.chestYaw.x * 0.25, sway * 0.022);
    b.spine.rotation.set(s.lean.x * 0.5, s.chestYaw.x * 0.35, -sway * 0.03);
    b.chest.rotation.set(s.lean.x * 0.5 - breath * 0.012, s.chestYaw.x * 0.4, -sway * 0.02);
    const puff = 1 + breath * 0.011;
    b.spine.scale.set(puff, 1, puff);
    b.chest.scale.set(1 / puff, 1, 1 / puff);
    b.head.position.y = rest.head.y + breath * 0.008 + q * 0.05;
    b.head.rotation.set(s.pitch.x - s.lean.x * 0.8 + breath * 0.008, s.yaw.x - s.chestYaw.x * 0.5, s.roll.x + sway * 0.03, "YXZ");
    // Feet stay planted while the hips move over them.
    for (const [side, k] of [["L", 1], ["R", -1]]) {
      const step = this.shuffle?.side === side ? hump(0, 0.16, 0.2, 0.42, t - this.shuffle.at) : 0;
      const tuck = smooth(0.05, 0.6, this.y) * 0.3 + step * 0.16;
      b[`leg${side}`].rotation.set(-s.lean.x * 0.4 - tuck, -s.chestYaw.x * 0.25, -sway * 0.075);
      b[`foot${side}`].rotation.set(tuck * 0.5, 0, sway * 0.05);
      b[`arm${side}`].rotation.set(s[`armX${side}`].x, s[`armY${side}`].x, s[`armZ${side}`].x + breath * 0.012 * -k);
      b[`fore${side}`].rotation.set(s[`foreX${side}`].x, 0, s[`foreZ${side}`].x);
      // a little cartoon stretch when he reaches
      const reach = 1 + s[`reach${side}`].x;
      b[`fore${side}`].position.copy(rest[`fore${side}`]).multiplyScalar(reach);
      b[`hand${side}`].position.copy(rest[`hand${side}`]).multiplyScalar(reach);
      axis.copy(HAND_AXIS).setX(HAND_AXIS.x * k);
      b[`hand${side}`].quaternion.setFromAxisAngle(Z, s[`handZ${side}`].x).multiply(turn.setFromAxisAngle(axis, -k * s[`twist${side}`].x));
      b[`fing${side}`].rotation.z = -k * s[`curl${side}`].x;
      b[`shoulder${side}`].quaternion.identity().slerp(b[`arm${side}`].quaternion, 0.5);
      const ear = s[`ear${side}`];
      b[`ear${side}`].rotation.set(-s.earTilt.x * 0.10, 0, ear.x * 0.14 + k * (0.05 - s.earTilt.x * 0.30));
    }
    this.whiskers.forEach((g, i) => g.rotation.set(0, s.whisk.x * 0.5, s.whisk.x * (i ? -0.16 : 0.16)));
    b.stringL.rotation.set(s.strZ.x * 0.35 - s.lean.x, 0, s.strL.x * 0.3);
    b.stringR.rotation.set(s.strZ.x * 0.35 - s.lean.x, 0, s.strR.x * 0.3);
    this.tail.forEach((seg, i) => b[`tail${i}`].rotation.set(seg.x.x, seg.y.x * 0.6, seg.y.x));

    this.face.uOpen.value = clamp(s.open.x, 0, 1.1);
    this.face.uSmile.value = s.smile.x;
    this.face.uDrag.value.set(clamp(-s.yaw.v * 0.12, -0.8, 0.8), clamp(-this.vy * 0.25, -0.9, 0.9), 0);
    this.tailDrag.uDrag.value.set(0, clamp(-this.vy * 0.25, -0.9, 0.9), 0);
    this.gaze.uGaze.value.set(s.eyeX.x, -s.eyeY.x, 1).normalize();
    this.gaze.uPupil.value = s.pupil.x;
    // Shut lids sink back a little, and their edge lightens so the closed line shows in the mask.
    const closed = smooth(0.55, 0.95, s.lidTop.x);
    this.ink.color.copy(LASH).lerp(LASH_SHUT, closed);
    for (const e of this.eyes) {
      e.g.scale.z = 1 - 0.12 * closed;
      // 0 = tucked away above, 1 = closed
      e.upper.rotation.x = -0.77 + clamp(s.lidTop.x, -0.4, 1.1) * 1.12;
      e.upper.rotation.z = s.lidTilt.x * e.side;
      e.lower.rotation.x = Math.PI + 0.78 - s.lidLow.x * 0.9;
    }
  }

  dispose() {
    this.object.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.dispose();
    });
    for (const f of this.shells) f.skeleton?.dispose();
  }
}

/** The same pose for both arms; the right is the mirror of the left. */
function paws({ armX = 0, armY = 0, armZ = 0, foreX = 0, foreZ = 0, handZ = 0, reach = 0, twist = 0, curl = 0 }) {
  return {
    armXL: armX, armYL: -armY, armZL: -armZ, foreXL: foreX, foreZL: -foreZ, handZL: -handZ, reachL: reach, twistL: twist, curlL: curl,
    armXR: armX, armYR: armY, armZR: armZ, foreXR: foreX, foreZR: foreZ, handZR: handZ, reachR: reach, twistR: twist, curlR: curl,
  };
}

// Paws meeting in front of his chest.
const TOGETHER = paws({ armX: -0.91, armY: -0.15, armZ: 0.78, foreX: -0.22, foreZ: 1.29, curl: 0.3 });

// Each trick bends what he "wants" for a while; the springs do the acting.
const TRICKS = {
  wave: {
    time: 2.7,
    play(_, t, w) {
      const up = hump(0.05, 0.45, 2.1, 2.6, t);
      const mix = (from, to) => from + (to - from) * up;
      w.armXR = mix(w.armXR, -0.15);
      w.armZR = mix(w.armZR, -0.62);
      w.foreXR = mix(w.foreXR, -0.25);
      w.foreZR = mix(w.foreZR, -0.62 + Math.sin(t * 10.5) * 0.30);
      w.handZR = Math.sin(t * 10.5 - 0.7) * 0.22 * up;
      w.twistR = 1.35 * up;
      w.curlR = mix(w.curlR, 0.08);
      w.roll = -0.10 * up;
      w.smile = 1;
      w.open = 0.22 * hump(0.3, 0.5, 1.8, 2.2, t);
      w.ears = 0.5 * up;
      w.wag = 0.6;
    },
  },
  // Raccoons knead and rub their food between their paws. He looks down to do it.
  wash: {
    time: 3.0,
    play(_, t, w) {
      const on = hump(0, 0.35, 2.5, 2.95, t);
      const rub = Math.sin(t * 15) * on;
      for (const key in TOGETHER) w[key] += (TOGETHER[key] - w[key]) * on;
      w.foreXL += rub * 0.15;
      w.foreXR -= rub * 0.15;
      w.x *= 1 - on;
      w.y = w.y * (1 - on) + 0.62 * on * (1 - smooth(1.9, 2.2, t));
      w.lean = 0.06 * on;
      w.lid = 0.14 * on * (1 - smooth(1.9, 2.2, t));
      w.smile = 0.8;
    },
  },
  // Head on one side, nose working.
  curious: {
    time: 2.6,
    play(me, t, w) {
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
};
