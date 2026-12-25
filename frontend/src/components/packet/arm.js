// An arm that can put its paw on something. Give it a grip (where the wrist goes, which
// way the paw points, which way the palm faces, all measured from his root) and it works
// out the shoulder and elbow. Without a grip it goes back to the ordinary joint springs.
import * as THREE from "three";
import { clamp, Spring } from "./motion";

const inv = new THREE.Matrix4();
const basis = new THREE.Matrix4();
const v = new THREE.Vector3(), u = new THREE.Vector3(), out = new THREE.Vector3(), elbow = new THREE.Vector3();
const a = new THREE.Vector3(), c = new THREE.Vector3();
const qArm = new THREE.Quaternion(), qFore = new THREE.Quaternion(), qHand = new THREE.Quaternion(), q = new THREE.Quaternion();
const STRETCH = 1.14; // cartoon allowance when something is just out of reach

function frame(point, palm, to) {
  a.copy(point).normalize();
  u.copy(palm).addScaledVector(a, -palm.dot(a)).normalize();
  c.crossVectors(a, u);
  return to.setFromRotationMatrix(basis.makeBasis(a, u, c));
}

export class Arm {
  constructor(packet, side, k) {
    Object.assign(this, { packet, side, k });
    this.shoulder = packet.rest[`arm${side}`].clone();
    this.upper = packet.rest[`fore${side}`].clone();
    this.lower = packet.rest[`hand${side}`].clone();
    this.L1 = this.upper.length();
    this.L2 = this.lower.length();
    this.upper.normalize();
    this.lower.normalize();
    // the paw as sculpted: pointing out along the forearm, palm down and in
    const point = this.lower.clone();
    const palm = new THREE.Vector3(point.y * k, -Math.abs(point.x), 0).normalize();
    this.restHand = frame(point, palm, new THREE.Quaternion()).invert();
    this.w = new Spring(2.6, 1);
    this.p = [new Spring(3.4, 0.78), new Spring(3.4, 0.78), new Spring(3.4, 0.78)];
    this.point = point;
    this.palm = palm;
    this.jig = new THREE.Vector3(); // quick movement added on top, too fast for the springs
    this.flick = 0; // likewise for the fingers
    this.held = false;
  }

  rest() {
    this.jig.set(0, 0, 0);
    this.flick = 0;
  }

  step(grip, dt) {
    if (grip) {
      if (!this.held && this.w.x < 0.05) {
        // start from wherever the paw is now, so it travels there in an arc
        const m = this.packet.m[`hand${this.side}`].elements;
        this.p.forEach((s, i) => ((s.x = m[12 + i]), (s.v = 0)));
        this.point.copy(this.lower).transformDirection(this.packet.m[`fore${this.side}`]);
      }
      const { p, point, palm } = grip;
      this.p[0].to(p.x, dt);
      this.p[1].to(p.y, dt);
      this.p[2].to(p.z, dt);
      const ease = 1 - Math.exp(-dt * 11);
      this.point.lerp(point, ease).normalize();
      this.palm.lerp(palm, ease).normalize();
      this.hint = grip.elbow;
    }
    this.held = Boolean(grip);
    this.w.to(grip ? 1 : 0, dt);
  }

  pose() {
    const w = clamp(this.w.x, 0, 1);
    const { bones: b, m, rest } = this.packet;
    const arm = b[`arm${this.side}`], fore = b[`fore${this.side}`], hand = b[`hand${this.side}`], fing = b[`fing${this.side}`];
    fing.rotation.z -= this.k * this.flick;
    if (w < 0.002) return;
    inv.copy(m.chest).invert();
    v.set(this.p[0].x, this.p[1].x, this.p[2].x).add(this.jig).applyMatrix4(inv).sub(this.shoulder);
    const { L1, L2 } = this;
    const far = v.length();
    const stretch = clamp(far / ((L1 + L2) * 0.995), 1, STRETCH);
    const d = clamp(far / stretch, Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.995);
    v.normalize();
    // the elbow falls down and out, unless told otherwise
    out.copy(this.hint ?? c.set(this.k * 0.75, -0.65, -0.12)).transformDirection(inv);
    out.addScaledVector(v, -out.dot(v)).normalize();
    const cos = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    elbow.copy(v).multiplyScalar(L1 * cos).addScaledVector(out, L1 * Math.sqrt(1 - cos * cos));
    a.copy(elbow).normalize();
    qArm.setFromUnitVectors(this.upper, a);
    v.multiplyScalar(d).sub(elbow).normalize();
    a.copy(this.lower).applyQuaternion(qArm);
    qFore.setFromUnitVectors(a, v).multiply(qArm); // in chest space
    out.copy(this.point).transformDirection(inv);
    elbow.copy(this.palm).transformDirection(inv);
    frame(out, elbow, qHand).multiply(this.restHand);
    qHand.premultiply(q.copy(qFore).invert());
    qFore.premultiply(q.copy(qArm).invert());

    arm.quaternion.slerp(qArm, w);
    fore.quaternion.slerp(qFore, w);
    hand.quaternion.slerp(qHand, w);
    const long = 1 + (stretch - 1) * w;
    fore.position.copy(rest[`fore${this.side}`]).multiplyScalar(long);
    hand.position.copy(rest[`hand${this.side}`]).multiplyScalar(long);
  }
}
