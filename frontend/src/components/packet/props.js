// The things Packet keeps in his hoodie, and the moth. All built from code, like he is.
// Each prop is a child of his root bone, so it turns and squashes along with him.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const TAU = Math.PI * 2;

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** A small canvas to paint on. `draw` can finish later (an image, say) and call `done`. */
function painted(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  draw(canvas.getContext("2d"), () => (map.needsUpdate = true));
  return map;
}

/** Laptop: origin at the middle of the keyboard. `lid` turns from 0 (shut) to about 1.9 (open). */
export function makeLaptop() {
  const g = new THREE.Group();
  const W = 0.78, D = 0.50;
  const shell = new THREE.MeshStandardMaterial({ color: "#93877a", roughness: 0.5, metalness: 0.1 });

  add(g, new RoundedBoxGeometry(W, 0.036, D, 3, 0.016), shell, 0, -0.018, 0);
  const keys = painted(256, 160, (c) => {
    c.fillStyle = "#2a2420";
    c.fillRect(0, 0, 256, 160);
    c.fillStyle = "#e6dccb";
    for (let row = 0; row < 5; row++)
      for (let i = 0; i < 13; i++) {
        if (row === 4 && i > 3 && i < 9) continue;
        c.fillRect(8 + i * 18.6 + (row % 2) * 2, 8 + row * 18, 14.5, 14);
      }
    c.fillRect(82, 80, 90, 14); // space bar
    c.fillStyle = "#4a4139";
    c.fillRect(88, 108, 80, 44);
  });
  const deck = add(g, new THREE.PlaneGeometry(W - 0.07, D - 0.07), new THREE.MeshStandardMaterial({ map: keys, roughness: 0.7 }), 0, 0.0015, 0);
  deck.rotation.x = -Math.PI / 2;
  deck.castShadow = false;

  // Hinged at the far edge. Shut, the screen lies face down on the keys.
  const lid = new THREE.Group();
  lid.position.set(0, 0.004, D / 2);
  g.add(lid);
  add(lid, new RoundedBoxGeometry(W, 0.024, D, 3, 0.011), shell, 0, 0.014, -D / 2);
  const logo = painted(512, 328, (c, done) => {
    const img = new Image();
    img.onload = () => {
      c.drawImage(img, 0, 0, 512, 328);
      c.globalCompositeOperation = "source-in"; // the logo's shape, in off-white
      c.fillStyle = "#efe6d8";
      c.fillRect(0, 0, 512, 328);
      done();
    };
    img.src = "/brand/raccoon.svg";
  });
  const badge = add(lid, new THREE.PlaneGeometry(0.33, 0.33 * (426 / 666)), new THREE.MeshStandardMaterial({ map: logo, transparent: true, roughness: 0.5 }), 0, 0.0275, -D / 2);
  badge.rotation.x = -Math.PI / 2;
  badge.castShadow = false;

  // The screen: lines of code that scroll as he types.
  const screen = new THREE.ShaderMaterial({
    uniforms: { uRoll: { value: 0 } },
    vertexShader: "varying vec2 vP; void main() { vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      varying vec2 vP; uniform float uRoll;
      float h(float n) { return fract(sin(n * 91.7) * 4375.5); }
      void main() {
        float y = (1.0 - vP.y) * 13.0 + uRoll, row = floor(y);
        float from = 0.07 + 0.06 * floor(h(row) * 4.0), to = from + 0.12 + 0.5 * h(row + 0.5);
        float on = step(from, vP.x) * step(vP.x, to) * step(0.32, fract(y)) * step(fract(y), 0.72);
        vec3 ink = mix(vec3(0.95, 0.88, 0.76), vec3(0.95, 0.36, 0.30), step(0.6, h(row + 0.2)));
        gl_FragColor = vec4(mix(vec3(0.10, 0.07, 0.06), ink, on), 1.0);
      }`,
  });
  const face = add(lid, new THREE.PlaneGeometry(W - 0.05, D - 0.05), screen, 0, 0.0005, -D / 2);
  face.rotation.set(Math.PI / 2, 0, Math.PI);
  face.castShadow = false;

  g.visible = false;
  return { object: g, lid, screen: screen.uniforms };
}

/** A chocolate chip cookie, lying in the x-y plane, with a shape for each bite taken. */
export function makeCookie() {
  const g = new THREE.Group();
  const R = 0.135, SIZE = 1.42;
  const dough = new THREE.MeshStandardMaterial({ color: "#c98f4e", roughness: 0.92 });
  const chip = new THREE.MeshStandardMaterial({ color: "#2b1510", roughness: 0.45 });
  const bites = [[0.02, 0.150, 0.066], [-0.088, 0.088, 0.075], [0.100, 0.062, 0.078], [0.0, 0.02, 0.085]];
  const chips = [[0.05, 0.035], [-0.045, 0.06], [-0.075, -0.03], [0.015, -0.03], [0.075, -0.045], [-0.02, -0.092], [0.0, 0.088], [0.092, 0.03]];
  const stages = bites.concat([null]).map((_, taken) => {
    const eaten = bites.slice(0, taken);
    const inside = (x, y) => eaten.every(([bx, by, br]) => Math.hypot(x - bx, y - by) > br);
    const outline = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      let r = R * (1 + 0.022 * Math.sin(a * 5 + 1) + 0.015 * Math.sin(a * 9));
      while (r > 0.012 && !inside(Math.cos(a) * r, Math.sin(a) * r)) r -= 0.003;
      outline.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    const stage = new THREE.Group();
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.018, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 1 });
    add(stage, geo, dough, 0, 0, -0.009);
    for (const [x, y] of chips) {
      if (!inside(x, y) || !inside(x, y + 0.02)) continue;
      for (const z of [0.021, -0.021]) add(stage, new THREE.SphereGeometry(0.017, 10, 8), chip, x, y, z).scale.z = 0.55;
    }
    stage.visible = taken === 0;
    g.add(stage);
    return stage;
  });

  // Crumbs: a handful that fall whenever he bites.
  const crumbs = Array.from({ length: 9 }, () => {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.011), dough);
    mesh.visible = false;
    return { mesh, v: new THREE.Vector3() };
  });
  g.visible = false;
  return {
    object: g,
    crumbs,
    size: SIZE,
    /** Show it with this many bites gone. */
    show: (taken) => stages.forEach((stage, i) => (stage.visible = i === taken)),
    crumble(at) {
      for (const { mesh, v } of crumbs) {
        mesh.visible = true;
        mesh.position.copy(at).add(v.set((Math.random() - 0.5) * 0.14, 0, Math.random() * 0.05));
        mesh.scale.setScalar(0.5 + Math.random() * 0.8);
        v.set((Math.random() - 0.5) * 0.7, Math.random() * 0.5, 0.25 + Math.random() * 0.5);
      }
    },
    fall(dt) {
      for (const { mesh, v } of crumbs) {
        if (!mesh.visible) continue;
        v.y -= 6 * dt;
        mesh.position.addScaledVector(v, dt);
        if (mesh.position.y < 0) mesh.visible = false;
      }
    },
  };
}

/** A small maroon moth. Origin at its feet, nose along +z. */
export function makeMoth() {
  const g = new THREE.Group();
  const wing = painted(128, 128, (c) => {
    c.translate(0, 64);
    const lobe = (x, y, rx, ry, turn, fill) => {
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(x, y, rx, ry, turn, 0, TAU);
      c.fill();
    };
    lobe(58, -22, 62, 30, -0.35, "#6b0d10");
    lobe(42, 28, 44, 27, 0.55, "#8d1a18");
    lobe(66, -26, 40, 17, -0.35, "#a83a2c");
    lobe(80, -30, 10, 10, 0, "#f3e4c9");
    lobe(80, -30, 5, 5, 0, "#2a0808");
    lobe(48, 32, 8, 8, 0, "#f3e4c9");
  });
  const skin = new THREE.MeshStandardMaterial({ map: wing, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  const fuzz = new THREE.MeshStandardMaterial({ color: "#e8d6ba", roughness: 1 });
  const body = add(g, new THREE.CapsuleGeometry(0.014, 0.055, 4, 10), fuzz, 0, 0.018, 0);
  body.rotation.x = Math.PI / 2;
  const wings = [1, -1].map((side) => {
    const hinge = new THREE.Group();
    hinge.position.y = 0.024;
    const geo = new THREE.PlaneGeometry(0.15, 0.15);
    geo.translate(0.075, 0, 0);
    geo.rotateX(-Math.PI / 2);
    if (side < 0) geo.scale(-1, 1, 1);
    add(hinge, geo, skin);
    g.add(hinge);
    const feeler = add(g, new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 4), fuzz, side * 0.014, 0.036, 0.056);
    feeler.rotation.set(1.0, 0, -side * 0.5);
    return { hinge, side };
  });
  g.visible = false;
  return {
    object: g,
    /** 0 = wings flat, 1.4 = nearly touching overhead. */
    flap: (angle) => wings.forEach(({ hinge, side }) => (hinge.rotation.z = side * angle)),
  };
}
