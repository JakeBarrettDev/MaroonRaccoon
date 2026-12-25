// Packet himself: loads the sculpt, dresses it, and moves it.
// Nothing here is a recorded clip. Every pose is worked out each frame from springs,
// so he reacts to whatever the visitor does and never repeats exactly.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { ACTS, IDLE, TAPS, TOGETHER } from "./acts";
import { Arm } from "./arm";
import { clothMaterial, eyeMaterial, furMaterial, lidMaterial, noseMaterial, tongueMaterial } from "./materials";
import { between, clamp, hump, paws, smooth, Spring, TAU } from "./motion";
import { makeCookie, makeLaptop, makeMoth } from "./props";

export const PACKET_URL = "/models/packet.glb";

const ARM = ["armX", "armY", "armZ", "foreX", "foreZ", "handZ", "reach", "twist", "curl"];
// Which way his left hand points at rest; twisting about it turns the palm.
const HAND_AXIS = new THREE.Vector3(0.28, -0.15, 0.04).normalize();
const Z = new THREE.Vector3(0, 0, 1);
const LASH = new THREE.Color("#0b0807");
const LASH_SHUT = new THREE.Color("#8a7767");
const turn = new THREE.Quaternion();
const flat = new THREE.Quaternion();
const axis = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);

/** Turns a bone so its length runs along `up` and its front faces `front`, both measured from his root. */
function facing(up, front) {
  const y = new THREE.Vector3(...up).normalize(), z = new THREE.Vector3(...front);
  z.addScaledVector(y, -z.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
}

// Curled up like a cat: belly down, back to the moon, body bent round towards us, chin down,
// and his tail brought round the front. `path` is where the tail runs over the ground.
const CURL = {
  at: new THREE.Vector3(-0.44, 0.43, -0.10),
  hips: facing([0.86, 0.02, -0.40], [0.30, -0.62, 0.70]),
  spine: facing([1, -0.12, 0.05], [0, -0.62, 0.78]),
  chest: facing([0.74, -0.30, 0.56], [-0.50, -0.50, 0.70]),
  head: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.20, -0.16, -0.62, "YXZ")),
  legs: -1.0,
  feet: 0.35,
  path: [[-0.69, 0.64, -0.27], [-0.94, 0.43, -0.17], [-1.04, 0.19, 0.02], [-0.96, 0.15, 0.33], [-0.70, 0.14, 0.56], [-0.37, 0.14, 0.68], [-0.07, 0.15, 0.70], [0.12, 0.17, 0.66]],
};
const SIT = { drop: 0.05, back: 0.10, recline: 0.30, hunch: 0.22, legs: -1.30, splay: 0.22 };
const CHAIN = [["hips"], ["spine", "hips"], ["chest", "spine"], ["head", "chest"]];
for (const side of ["L", "R"]) CHAIN.push([`arm${side}`, "chest"], [`fore${side}`, `arm${side}`], [`hand${side}`, `fore${side}`]);
const axis2 = (angle) => flat.setFromAxisAngle(X, angle);
const GAPE = 0.42; // he is sculpted mid-yawn; this turn of the jaw shuts it (see sculpt.py)
const TONGUE = new THREE.Vector3(0, -Math.sin(GAPE), Math.cos(GAPE)); // straight ahead, along his lower jaw
const SHELLS = { face: 22, tail: 20, body: 18, hands: 5 };

/** The triangles of his face that can grow fur: everything but the inside of his mouth. */
function outsideOnly({ index, attributes: { uv } }) {
  const keep = [];
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (tri.some((v) => uv.getX(v) < 0.56)) keep.push(...tri);
  }
  return new THREE.Uint32BufferAttribute(keep, 1);
}

export class Packet {
  static async load(url = PACKET_URL) {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    return new Packet(gltf.scene);
  }

  constructor(scene) {
    this.object = scene;
    this.bones = {};
    this.rest = {};
    this.face = { uOpen: { value: 0 }, uSmile: { value: 0.6 }, uSat: { value: 0 }, uTuck: { value: 0 }, uDrag: { value: new THREE.Vector3() } };
    this.tailDrag = { ...this.face, uDrag: { value: new THREE.Vector3() } };
    this.gaze = { uGaze: { value: new THREE.Vector3(0, 0, 1) }, uPupil: { value: 0.36 }, uScreen: { value: 0 } };
    this.shells = [];
    this.dress(scene);
    this.addEyes();
    this.addWhiskers();
    this.springs();
    this.curl = CURL;
    this.seat = SIT;
    this.addProps();

    this.pointer = { x: 0, y: 0, seen: 0, speed: 0 };
    this.t = 0;
    this.act = null; // what he is busy with: a trick, or one of his habits
    this.taps = 0;
    this.idled = 0;
    this.nextIdle = 6;
    this.fidgetAt = 5;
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
        geo.index = kind === "head" ? outsideOnly(mesh.geometry) : mesh.geometry.index;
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
      else if (mesh.name === "nose") mesh.material = noseMaterial();
      else if (mesh.name === "tongue") mesh.material = tongueMaterial();
      else if (mesh.name === "teeth") mesh.material = new THREE.MeshStandardMaterial({ color: "#c9bda4", roughness: 0.4 });
    }
  }

  addEyes() {
    const R = 0.070;
    const ball = new THREE.SphereGeometry(R, 32, 24);
    // Upper lid and lower lid: caps a hair larger than the eye that swing over it.
    const lid = new THREE.SphereGeometry(R * 1.05, 32, 16, 0, TAU, 0, Math.PI / 2);
    const eye = eyeMaterial(this.gaze);
    const skin = lidMaterial();
    // The line along the edge of the upper lid; it is what you see when he shuts his eyes.
    const lash = new THREE.TorusGeometry(R * 1.045, R * 0.05, 8, 40);
    // Along the lower lid runs a bare dark rim, and inside it the thin wet line where tears gather.
    const rim = new THREE.MeshStandardMaterial({ color: "#241c1a", roughness: 0.45 });
    const tear = new THREE.TorusGeometry(R * 1.012, R * 0.020, 6, 40);
    const wet = new THREE.MeshPhysicalMaterial({ color: "#4a3a36", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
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
      const edge = new THREE.Mesh(lash, rim), film = new THREE.Mesh(tear, wet);
      edge.rotation.x = film.rotation.x = Math.PI / 2;
      film.position.y = -R * 0.045; // the lower lid is an upside-down cap, so this is up
      lower.add(edge, film);
      const globe = new THREE.Mesh(ball, eye);
      g.add(globe, upper, lower);
      this.bones.head.add(g);
      return { g, ball: globe, upper, lower, side };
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

  addProps() {
    this.arms = { L: new Arm(this, "L", 1), R: new Arm(this, "R", -1) };
    // Where each bone is, measured from his root, kept up to date as he moves.
    this.m = Object.fromEntries(CHAIN.map(([name]) => [name, new THREE.Matrix4()]));
    this.from = Object.fromEntries(CHAIN.map(([name]) => {
      const at = new THREE.Vector3();
      for (let b = this.bones[name]; b?.isBone; b = b.parent) at.add(this.rest[b.name]);
      return [name, at];
    }));
    this.laptop = makeLaptop();
    this.cookie = makeCookie();
    this.moth = makeMoth();
    for (const p of [this.laptop, this.cookie, this.moth]) this.bones.root.add(p.object);
    for (const { mesh } of this.cookie.crumbs) this.bones.root.add(mesh);

    // The way each tail bone points at rest, and the way it should point when he is curled up.
    const joints = this.tail.map((_, i) => {
      const at = this.from.hips.clone();
      for (let k = 0; k <= i; k++) at.add(this.rest[`tail${k}`]);
      return at;
    });
    joints.push(new THREE.Vector3(-0.95, 1.31, -0.43));
    const path = CURL.path.map((p) => new THREE.Vector3(...p));
    this.wrap = this.tail.map((_, i) => new THREE.Quaternion().setFromUnitVectors(
      joints[i + 1].clone().sub(joints[i]).normalize(), path[i + 1].clone().sub(path[i]).normalize()));
  }

  /** Where a point on him (given as in his rest pose) is now, measured from his root. */
  at(bone, x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).sub(this.from[bone]).applyMatrix4(this.m[bone]);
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
      lick: new Spring(4, 0.8), lickX: new Spring(4, 0.8), glow: new Spring(2, 1),
      sit: new Spring(1.5, 0.72), curl: new Spring(0.85, 0.85), turn: new Spring(1.0, 0.85), cross: new Spring(3, 0.8),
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
    if (this.asleep) this.wake();
    p.speed = Math.min(6, p.speed + Math.hypot(x - p.x, y - p.y) * 1.2);
    p.x = clamp(x, -1.3, 1.3);
    p.y = clamp(y, -1.3, 1.3);
    p.seen = this.t;
  }

  /** Something happened on the page (a scroll, say): not worth looking at, but no time to nod off. */
  stir() {
    this.pointer.seen = Math.max(this.pointer.seen, this.t - 3);
  }

  get asleep() {
    return this.act?.name === "sleep" && this.act.end === Infinity;
  }

  wake() {
    this.finish();
    if (this.s.curl.x > 0.3) this.startle = this.t + 0.8;
    this.pointer.seen = this.t;
  }

  /** Someone clicked or tapped him. */
  perform(name) {
    const pick = name ?? TAPS[this.taps % TAPS.length];
    if (this.asleep) {
      this.wake();
      this.queued = "wave";
      return;
    }
    if (this.act) {
      // Short tricks play out. Longer habits are packed away first, then he does the next thing.
      if (!ACTS[this.act.name].out || this.queued) return;
      this.finish();
      this.queued = pick;
    } else this.begin(pick);
    if (!name) this.taps++;
  }

  begin(name) {
    this.act = { name, at: this.t, end: this.t + ACTS[name].time, memo: {} };
  }

  /** Wind down whatever he is doing, from wherever he has got to. */
  finish() {
    const { out = 0, whole } = ACTS[this.act.name];
    this.act.end = Math.min(this.act.end, this.t + (whole ? out : Math.min(out, this.t - this.act.at)));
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
    const asleep = this.act?.name === "sleep" ? s.curl.x : 0;

    // What this moment asks of him; whatever he is busy with can override any of it.
    // At rest his paws hang loosely in front of his belly, never quite still.
    this.sniff = 0;
    for (const side in this.arms) this.arms[side].rest();
    const want = {
      x: p.x, y: p.y, roll: 0, lean: 0, bodyYaw: 0, sway: Math.sin(t * 0.62) * 0.5,
      ...paws({ armX: -0.24, armZ: 0.68, foreX: -1.02, foreZ: 1.10, curl: 0.4 }),
      lid: 0, tilt: 0, low: 0, open: 0, smile: 0.55, pupil: 0.62, ears: 0, wag: 0.12 + Math.min(p.speed, 3) * 0.12,
      sit: 0, curl: 0, turn: 0, heed: 1, cross: 0, lick: 0, lickX: 0, glow: 0, gripL: null, gripR: null, thumpR: 0,
    };
    for (const [side, k] of [["L", 0], ["R", 2.3]]) {
      want[`armX${side}`] += 0.07 * Math.sin(t * 0.83 + k) + 0.04 * Math.sin(t * 1.9 + k * 2);
      want[`foreX${side}`] += 0.13 * Math.sin(t * 1.12 + k * 1.7) + 0.05 * Math.sin(t * 2.7 + k);
      want[`handZ${side}`] += 0.16 * Math.sin(t * 0.95 + k * 1.3);
      want[`curl${side}`] += 0.26 * Math.sin(t * 1.35 + k * 2.1) * Math.sin(t * 0.41 + k);
    }
    this.fidget(want);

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
    if (t < (this.startle ?? 0)) {
      Object.assign(want, { lid: -0.2, open: 0.25, ears: 0.8, pupil: 0.5, smile: 0.2 });
    } else if (this.excited && !this.act) {
      // Someone is hovering over "Get a quote": ears up, paws together, leaning in.
      Object.assign(want, { ears: 0.8, smile: 1, open: 0.18, pupil: 0.74, wag: 0.7, lean: 0.07 }, TOGETHER);
    }

    // Nothing going on? Then it is time for one of his habits; and after a long while, a nap.
    if (!this.act && this.y === 0 && !this.vy) {
      if (this.queued) this.begin(this.queued), (this.queued = null);
      else if (idle > 75) this.begin("sleep");
      else if (t > this.nextIdle && idle > 1.6 && !this.excited) this.begin(this.nextHabit());
    }
    if (this.act) {
      const { name, at, end } = this.act;
      if (t >= end) {
        ACTS[name].done?.(this);
        this.act = null;
        this.nextIdle = t + (this.idled < 3 ? between(2, 3) : between(3.5, 7)); // no long waits at first
        this.fidgetAt = t + between(1.5, 3);
      } else ACTS[name].play(this, t - at, end - t, want, dt);
    }
    this.cookie.fall(dt);

    // Eyes are never perfectly still, and nor are feet.
    if (t > this.dartAt) {
      this.dart = { x: between(-0.10, 0.10), y: between(-0.06, 0.06) };
      this.dartAt = t + between(0.5, 1.9);
    }
    if (t > this.shuffleAt && !this.act) {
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
    s.eyeX.to(clamp(want.x * 0.42 + this.dart.x * (1 - asleep), -0.42, 0.42), dt);
    s.eyeY.to(clamp(want.y * 0.36 + this.dart.y * (1 - asleep), -0.30, 0.30), dt);
    const v0 = s.yaw.v;
    // Turned aside, he looks back over his shoulder to face you, unless he is busy (heed 0).
    s.yaw.to(clamp(want.x * 0.62 - s.turn.x * want.heed * 0.9, -1.15, 1.15), dt);
    s.pitch.to(want.y * 0.30, dt);
    s.roll.to(want.roll - want.x * want.y * 0.10, dt);
    s.chestYaw.to(want.x * 0.24 + want.bodyYaw, dt);
    s.lean.to(want.lean, dt);
    s.sway.to(want.sway, dt);
    s.squash.to(0, dt);
    s.sit.to(want.sit, dt);
    s.curl.to(want.curl, dt);
    s.turn.to(want.turn, dt);
    s.cross.to(want.cross, dt);
    this.thump = want.thumpR;

    s.lidTop.to(shut ? 1.08 : want.lid, dt);
    s.lidTilt.to(want.tilt, dt);
    s.lidLow.to(shut ? 0.45 : want.low, dt);
    s.open.to(want.open, dt);
    s.smile.to(want.smile, dt);
    s.lick.to(want.lick, dt);
    s.lickX.to(want.lickX, dt);
    s.glow.to(want.glow, dt);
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
    this.arms.L.step(want.gripL, dt);
    this.arms.R.step(want.gripR, dt);
  }

  /** Small things paws do between habits. */
  fidget(want) {
    const { t } = this;
    if (t > this.fidgetAt && !this.act) {
      this.fid = { at: t, kind: Math.floor(Math.random() * 3), side: Math.random() < 0.5 ? "L" : "R", long: between(1.4, 2.6) };
      this.fidgetAt = t + this.fid.long + between(1.5, 4);
    }
    if (!this.fid || this.act) return;
    const { at, kind, side, long } = this.fid;
    const tt = t - at;
    const on = hump(0, 0.4, long - 0.4, long, tt);
    if (on <= 0) return;
    if (kind === 0) {
      // fingertips together, picking at a claw
      for (const key in TOGETHER) want[key] += (TOGETHER[key] - want[key]) * on * 0.94;
      want.curlL += (0.25 + 0.5 * Math.sin(t * 9)) * on;
      want.curlR += (0.25 - 0.5 * Math.sin(t * 9)) * on;
      want.y += (0.45 - want.y) * on * 0.6;
    } else if (kind === 1) {
      // stretches the fingers of one paw and has a look at them
      want[`foreX${side}`] -= 0.55 * on;
      want[`armX${side}`] -= 0.25 * on;
      want[`twist${side}`] += 0.9 * on;
      want[`curl${side}`] = 0.3 + 0.75 * Math.sin(tt * 7) * on;
      want.x += ((side === "L" ? 0.35 : -0.35) - want.x) * on * 0.7;
      want.y += (0.4 - want.y) * on * 0.7;
    } else {
      // a little hitch of both paws, like someone rocking on their heels
      for (const k of ["L", "R"]) {
        want[`foreX${k}`] -= 0.3 * on * (0.5 + 0.5 * Math.sin(tt * 6 + (k === "L" ? 0 : 1.2)));
        want[`curl${k}`] += 0.4 * on;
      }
      want.sway += 0.5 * Math.sin(tt * 3) * on;
    }
  }

  /** The first few are in a set order, best ones early; after that he shuffles them. */
  nextHabit() {
    const i = this.idled++;
    if (i < IDLE.length) return IDLE[i];
    if (!this.bag?.length) this.bag = IDLE.filter((n) => n !== this.lastHabit).sort(() => Math.random() - 0.5);
    return (this.lastHabit = this.bag.pop());
  }

  pose() {
    const { s, bones: b, rest, t, m } = this;
    const sit = s.sit.x, curl = clamp(s.curl.x, 0, 1);
    // slower, deeper breaths when he sleeps
    const breath = curl > 0.5 ? Math.sin(t * 1.25) * 1.9 : Math.sin(t * 1.9);
    const q = clamp(s.squash.x, -0.32, 0.3);
    b.root.scale.set(1 - q * 0.55, 1 + q, 1 - q * 0.55);
    b.root.position.y = this.y;
    b.root.rotation.y = s.turn.x;

    const sway = s.sway.x;
    b.hips.position.x = sway * 0.022;
    b.hips.position.y = rest.hips.y - Math.abs(sway) * 0.006 + breath * 0.004;
    b.hips.position.z = -SIT.back * sit;
    b.hips.position.y -= SIT.drop * sit;
    b.hips.rotation.set(s.lean.x * 0.4 - SIT.recline * sit, s.chestYaw.x * 0.25, sway * 0.022);
    b.spine.rotation.set(s.lean.x * 0.5 + SIT.hunch * sit, s.chestYaw.x * 0.35, -sway * 0.03);
    b.chest.rotation.set(s.lean.x * 0.5 - breath * 0.012 + SIT.hunch * 0.6 * sit, s.chestYaw.x * 0.4, -sway * 0.02);
    const puff = 1 + breath * 0.011;
    b.spine.scale.set(puff, 1, puff);
    b.chest.scale.set(1 / puff, 1, 1 / puff);
    b.head.position.y = rest.head.y + breath * 0.008 + q * 0.05;
    b.head.rotation.set(s.pitch.x - s.lean.x * 0.8 + breath * 0.008, s.yaw.x - s.chestYaw.x * 0.5, s.roll.x + sway * 0.03, "YXZ");
    if (curl > 0.001) {
      b.hips.position.lerp(CURL.at, curl);
      b.hips.position.y += Math.sin(Math.PI * curl) * 0.06; // rolls over, not through, the ground
      let up = null;
      for (const name of ["hips", "spine", "chest", "head"]) {
        turn.copy(CURL[name]);
        if (up) turn.premultiply(flat.copy(CURL[up]).invert());
        b[name].quaternion.slerp(turn, curl);
        up = name;
      }
    }
    for (const name of ["hips", "spine", "chest", "head"]) this.chain(name);
    // Feet stay planted while the hips move over them.
    for (const [side, k] of [["L", 1], ["R", -1]]) {
      const step = this.shuffle?.side === side ? hump(0, 0.16, 0.2, 0.42, t - this.shuffle.at) : 0;
      const tuck = smooth(0.05, 0.6, this.y) * 0.3 + step * 0.16;
      const bent = SIT.legs * sit * (1 - curl) + CURL.legs * curl;
      const thump = side === "R" ? this.thump : 0;
      b[`leg${side}`].rotation.set(-s.lean.x * 0.4 - tuck - thump * 0.5 + bent, -s.chestYaw.x * 0.25 + k * SIT.splay * sit * (1 - curl), -sway * 0.075);
      b[`leg${side}`].scale.setScalar(1 - 0.6 * curl); // drawn up underneath him
      b[`foot${side}`].rotation.set(tuck * 0.5 + CURL.feet * curl - thump * 0.15, 0, sway * 0.05);
      b[`arm${side}`].rotation.set(s[`armX${side}`].x, s[`armY${side}`].x, s[`armZ${side}`].x + breath * 0.012 * -k);
      b[`fore${side}`].rotation.set(s[`foreX${side}`].x, 0, s[`foreZ${side}`].x);
      // a little cartoon stretch when he reaches
      const reach = 1 + s[`reach${side}`].x;
      b[`fore${side}`].position.copy(rest[`fore${side}`]).multiplyScalar(reach);
      b[`hand${side}`].position.copy(rest[`hand${side}`]).multiplyScalar(reach);
      axis.copy(HAND_AXIS).setX(HAND_AXIS.x * k);
      b[`hand${side}`].quaternion.setFromAxisAngle(Z, s[`handZ${side}`].x).multiply(turn.setFromAxisAngle(axis, -k * s[`twist${side}`].x));
      b[`fing${side}`].rotation.z = -k * s[`curl${side}`].x;
      this.arms[side].pose();
      for (const name of [`arm${side}`, `fore${side}`, `hand${side}`]) this.chain(name);
      b[`shoulder${side}`].quaternion.identity().slerp(b[`arm${side}`].quaternion, 0.5);
      const ear = s[`ear${side}`];
      b[`ear${side}`].rotation.set(-s.earTilt.x * 0.10, 0, ear.x * 0.14 + k * (0.05 - s.earTilt.x * 0.30));
    }
    this.whiskers.forEach((g, i) => g.rotation.set(0, s.whisk.x * 0.5, s.whisk.x * (i ? -0.16 : 0.16)));
    b.stringL.rotation.set(s.strZ.x * 0.35 - s.lean.x, 0, s.strL.x * 0.3);
    b.stringR.rotation.set(s.strZ.x * 0.35 - s.lean.x, 0, s.strR.x * 0.3);
    this.tail.forEach((seg, i) => {
      const bone = b[`tail${i}`];
      const calm = 1 - 0.8 * curl;
      bone.rotation.set(seg.x.x * calm + (i ? 0 : SIT.recline * sit), seg.y.x * 0.6 * calm, seg.y.x * calm);
      if (curl < 0.001) return;
      // turn from the way his hips face to the way this stretch of tail should run
      if (i) flat.copy(this.wrap[i - 1]).invert();
      else flat.copy(b.hips.quaternion).invert();
      turn.copy(this.wrap[i]).premultiply(flat);
      if (i === 6) turn.multiply(axis2(0.10 * Math.sin(t * 0.7) * Math.max(0, Math.sin(t * 0.23))));
      bone.quaternion.slerp(turn, curl);
    });

    this.face.uSat.value = clamp(Math.max(sit, curl), 0, 1);
    this.face.uTuck.value = curl;
    const open = (this.face.uOpen.value = clamp(s.open.x, 0, 1.1));
    b.jaw.rotation.x = GAPE * (open * 1.1 - 1.1); // a touch past shut, so his lips press together
    // his tongue slides out past his teeth, then curls up over his lip
    const lick = clamp(s.lick.x, 0, 1.1);
    b.blep.position.copy(rest.blep).addScaledVector(TONGUE, lick * 0.085);
    b.blep.rotation.y = s.lickX.x * 0.30 * lick;
    b.lick.rotation.set(-1.25 * lick, s.lickX.x * 0.5 * lick, 0);
    this.face.uSmile.value = s.smile.x;
    this.face.uDrag.value.set(clamp(-s.yaw.v * 0.12, -0.8, 0.8), clamp(-this.vy * 0.25, -0.9, 0.9), 0);
    this.tailDrag.uDrag.value.set(0, clamp(-this.vy * 0.25, -0.9, 0.9), 0);
    this.gaze.uGaze.value.set(s.eyeX.x, -s.eyeY.x, 1).normalize();
    this.gaze.uPupil.value = s.pupil.x;
    this.gaze.uScreen.value = clamp(s.glow.x, 0, 1);
    // Shut lids sink back a little, and their edge lightens so the closed line shows in the mask.
    const closed = smooth(0.55, 0.95, s.lidTop.x);
    this.ink.color.copy(LASH).lerp(LASH_SHUT, closed);
    for (const e of this.eyes) {
      e.g.scale.z = 1 - 0.12 * closed;
      // 0 = tucked away above, 1 = closed
      e.upper.rotation.x = -0.77 + clamp(s.lidTop.x, -0.4, 1.1) * 1.12;
      e.upper.rotation.z = s.lidTilt.x * e.side;
      e.lower.rotation.x = Math.PI + 0.64 - s.lidLow.x * 0.76;
      e.ball.rotation.y = -e.side * s.cross.x;
    }
    if (this.act) ACTS[this.act.name].hold?.(this, t - this.act.at, this.act.end - t);
  }

  chain(name) {
    const bone = this.bones[name];
    bone.updateMatrix();
    const up = CHAIN.find(([n]) => n === name)[1];
    if (up) this.m[name].multiplyMatrices(this.m[up], bone.matrix);
    else this.m[name].copy(bone.matrix);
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
