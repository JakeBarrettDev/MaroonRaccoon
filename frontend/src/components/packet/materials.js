// Packet's surfaces. He has no textures: every colour, marking and hair is worked
// out in the shader from where that point sits on his body, so he stays sharp at
// any size. Positions below are in his rest pose (see design/packet-sculpt/sculpt.py).
import * as THREE from "three";

const NOISE = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
  float ell(vec2 p, vec2 c, vec2 r) { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
  float smin2(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
`;

// The mouth: a "w" under the nose that can smile and open. Shared by the vertex
// shader (which drops the jaw) and the fragment shader (which paints it).
const MOUTH = /* glsl */ `
  uniform float uOpen;
  uniform float uSmile;
  const float MOUTH_W = 0.205;
  float lipY(float mx) {
    float t = clamp(mx / MOUTH_W, 0.0, 1.0);
    return 1.500 - 0.042 * sin(3.14159 * min(t * 1.15, 1.0)) + uSmile * 0.055 * t * t;
  }
`;

const HEAD_LENGTH = /* glsl */ `
  float furLength(vec3 p) {
    float mx = abs(p.x);
    float len = 0.085;
    len += 0.055 * smoothstep(0.55, 0.85, mx) * (1.0 - smoothstep(1.75, 1.95, p.y));  // cheeks
    len *= mix(1.0, 0.55, smoothstep(2.12, 2.35, p.y));                              // ears
    float front = smoothstep(0.15, 0.5, p.z);
    float eye = ell(vec2(mx, p.y), vec2(0.30, 1.775), vec2(0.23, 0.25));
    len *= mix(1.0, smoothstep(-0.02, 0.22, eye) * 0.75 + 0.22, front);
    len *= mix(1.0, 0.34, front * (1.0 - smoothstep(0.18, 0.40, length(vec2(mx, p.y - 1.54)))));
    float nose = length((p - vec3(0.0, 1.61, 0.83)) / vec3(1.3, 1.0, 1.0));
    len *= smoothstep(0.075, 0.16, nose);
    float lip = abs(p.y - lipY(mx));
    float inMouth = front * (1.0 - smoothstep(MOUTH_W - 0.01, MOUTH_W + 0.04, mx));
    len *= mix(1.0, smoothstep(0.008, 0.05 + uOpen * 0.10, lip), inMouth);
    return len;
  }
`;

const HEAD_COLOR = /* glsl */ `
  uniform vec3 uRed, uDark, uWhite;
  vec3 furColor(vec3 p, float along, float wob) {
    float mx = abs(p.x);
    vec2 q = vec2(mx, p.y) + wob;
    float front = smoothstep(-0.16, 0.04, p.z + wob);
    // pale brows above the mask, pale lower face and cheeks
    float brow = ell(q, vec2(0.39, 1.86), vec2(0.36, 0.27));
    float lower = q.y - (1.585 + 0.10 * smoothstep(0.55, 1.0, mx));
    float muzzle = ell(q, vec2(0.0, 1.50), vec2(0.36, 0.20));
    float pale = min(min(brow, lower), muzzle);
    // the red blaze running down between the eyes to the nose
    float blaze = max(mx + wob - (0.075 + 0.26 * smoothstep(1.72, 2.12, p.y)), 1.60 - p.y);
    pale = max(pale, -blaze);
    vec3 c = mix(uRed, uWhite, (1.0 - smoothstep(-0.012, 0.012, pale)) * front);
    // the bandit mask
    float mask = ell(q, vec2(0.315, 1.765), vec2(0.235, 0.225));
    vec2 r = q - vec2(0.50, 1.665);
    r = vec2(r.x * 0.88 - r.y * 0.47, r.x * 0.47 + r.y * 0.88);
    mask = smin2(mask, ell(r, vec2(0.0), vec2(0.27, 0.125)), 0.09);
    c = mix(c, uDark, (1.0 - smoothstep(-0.012, 0.012, mask)) * front);
    // ears: pale rim, dark inside
    vec3 e = vec3(mx, p.y, p.z) - vec3(0.47, 2.18, -0.02);
    vec3 ax = normalize(vec3(0.33, 0.52, -0.04));
    vec3 sd = normalize(cross(ax, vec3(0.0, 0.0, 1.0)));
    float u = dot(e, ax), v = dot(e, sd), w = dot(e, cross(sd, ax));
    float ear = smoothstep(0.02, 0.06, u) * smoothstep(0.0, 0.03, w);
    float rim = length(vec2(v, max(u - 0.22, 0.0) * 0.9)) - (0.235 - 0.12 * u);
    c = mix(c, uWhite, ear * (1.0 - smoothstep(-0.015, 0.015, rim)));
    c = mix(c, uDark, ear * smoothstep(0.03, 0.09, u) * (1.0 - smoothstep(-0.015, 0.015, rim + 0.085)));
    return c;
  }
`;

const TAIL_LENGTH = /* glsl */ `
  float furLength(vec3 p) { return 0.15 * smoothstep(0.0, 0.18, vUv2.x); }
`;
const TAIL_COLOR = /* glsl */ `
  uniform vec3 uRed, uDark, uWhite;
  vec3 furColor(vec3 p, float along, float wob) {
    float t = (along + wob * 0.55) * 7.0;
    float ring = abs(fract(t * 0.5) - 0.5) * 2.0;      // 0..1..0 over a pair of rings
    vec3 c = mix(uRed, uDark, smoothstep(0.46, 0.54, ring));
    return mix(c, uDark, smoothstep(0.855, 0.875, along + wob * 0.4));
  }
`;
const DARK_LENGTH = /* glsl */ `
  float furLength(vec3 p) { return 0.034 * smoothstep(0.02, 0.10, p.y) * (1.0 - 0.6 * smoothstep(0.55, 0.65, abs(p.x))); }
`;
const DARK_COLOR = /* glsl */ `
  uniform vec3 uRed, uDark, uWhite;
  vec3 furColor(vec3 p, float along, float wob) { return uDark; }
`;

export const PALETTE = {
  uRed: { value: new THREE.Color("#9c0a0e") },
  uDark: { value: new THREE.Color("#2c100f") },
  uWhite: { value: new THREE.Color("#f6efe4") },
};

const KINDS = {
  head: { length: HEAD_LENGTH, color: HEAD_COLOR, density: 62, comb: "vec3(sign(p.x) * 0.55 * smoothstep(0.1, 0.5, abs(p.x)), mix(-0.75, 0.7, smoothstep(2.05, 2.3, p.y)), -0.55)" },
  tail: { length: TAIL_LENGTH, color: TAIL_COLOR, density: 44, comb: "vec3(-0.25, 0.9, 0.1)" },
  dark: { length: DARK_LENGTH, color: DARK_COLOR, density: 80, comb: "vec3(0.0, -1.0, 0.2)" },
};

/**
 * Fur, drawn as thin shells over the skin: each shell keeps only the hairs tall
 * enough to reach it. `shells` = 0 gives the skin itself.
 */
export function furMaterial(kind, shells, uniforms) {
  const k = KINDS[kind];
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 });
  mat.transparent = shells > 0; // shells draw from the skin outwards, so they blend correctly
  mat.envMapIntensity = 0.85;
  mat.userData.shells = { value: shells };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, PALETTE, uniforms, { uShells: mat.userData.shells });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        varying vec3 vRest; varying float vShell; varying float vLen; varying vec2 vUv2;
        uniform float uShells; uniform vec3 uDrag;
        ${NOISE} ${MOUTH} ${k.length}`)
      .replace("#include <begin_vertex>", `
        vec3 transformed = position;
        vec3 p = position;
        vRest = p; vUv2 = uv;
        vShell = uShells > 0.5 ? (float(gl_InstanceID) + 1.0) / uShells : 0.0;
        vLen = furLength(p);
        ${kind === "head" ? `
        float jaw = smoothstep(0.35, 0.6, p.z) * (1.0 - smoothstep(0.18, 0.34, abs(p.x))) * smoothstep(0.0, 0.05, lipY(abs(p.x)) - p.y);
        transformed.y -= uOpen * 0.085 * jaw;
        transformed.z -= uOpen * 0.03 * jaw;` : ""}
        vec3 comb = ${k.comb} + uDrag;
        comb -= normal * dot(comb, normal);
        transformed += (normal * vShell * (1.0 - 0.28 * vShell) + comb * vShell * vShell * 0.75) * vLen;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vRest; varying float vShell; varying float vLen; varying vec2 vUv2;
        ${NOISE} ${MOUTH} ${k.color}`)
      .replace("#include <map_fragment>", `
        float tuft = vnoise(vRest * 13.0);
        float strand = vnoise(vRest * ${k.density.toFixed(1)} + 7.0);
        float fine = vnoise(vRest * ${(k.density * 2.3).toFixed(1)});
        float hair = smoothstep(0.14, 0.86, strand * 0.72 + fine * 0.28) * (0.62 + 0.55 * tuft);
        if (vShell > 0.0) {
          if (vLen < 0.004) discard;
          float a = smoothstep(vShell - 0.10, vShell + 0.12, hair) * (1.0 - 0.35 * vShell);
          if (a < 0.06) discard;
          diffuseColor.a = a;
        }
        float wob = (vnoise(vRest * 34.0) - 0.5) * 0.045 * clamp(vLen / 0.06, 0.12, 1.0);
        vec3 fur = furColor(vRest, vUv2.x, wob);
        // roots sit in shade, tips catch the light; no two hairs match exactly
        float depth = vLen > 0.012 ? mix(0.50, 1.10, pow(vShell, 0.8)) : 1.0;
        fur *= depth * (0.86 + 0.28 * fine);
        fur *= mix(0.34, 1.0, vUv2.y);
        ${kind === "head" ? `
        float mx = abs(vRest.x);
        float ly = lipY(mx);
        float onFace = smoothstep(0.45, 0.55, vRest.z);
        float wide = 1.0 - smoothstep(MOUTH_W - 0.012, MOUTH_W, mx);
        float line = (1.0 - smoothstep(0.007, 0.013, abs(vRest.y - ly))) * wide;
        line = max(line, (1.0 - smoothstep(0.006, 0.012, mx)) * step(1.50, vRest.y) * step(vRest.y, 1.60));
        float gape = uOpen * 0.115 * sqrt(max(0.0, 1.0 - pow(mx / (MOUTH_W * 0.86), 2.0)));
        float below = ly - vRest.y;
        float inside = step(0.0, below) * (1.0 - smoothstep(gape - 0.006, gape + 0.004, below)) * step(0.02, uOpen);
        vec3 maw = mix(vec3(0.10, 0.006, 0.010), vec3(0.62, 0.10, 0.11), smoothstep(gape * 0.45, gape * 0.62, below) * (1.0 - smoothstep(0.075, 0.105, mx)));
        float fang = step(below, (0.036 - abs(mx - 0.112) * 1.7) * min(1.0, uOpen * 2.0)) * step(0.0, below);
        maw = mix(maw, vec3(0.95, 0.92, 0.86), fang);
        fur = mix(fur, vec3(0.035, 0.008, 0.010), line * onFace);
        fur = mix(fur, maw, inside * onFace);` : ""}
        diffuseColor.rgb = fur;`)
      // hair scatters light rather than shining
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
        material.specularColor *= 0.2; material.specularColorBlended *= 0.2; material.specularF90 = 0.1;`);
  };
  mat.customProgramCacheKey = () => `packet-fur-${kind}-${shells > 0}`;
  return mat;
}

/** Hoodie, shirt and strings: brushed cotton, with ribbing at the hem and cuffs. */
export function clothMaterial(color, ribbed = false) {
  const mat = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.9, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffb3a0"), 0.35),
  });
  mat.envMapIntensity = 0.8;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest; varying float vAo;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position; vAo = uv.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vRest; varying float vAo;\n${NOISE}
        float weave(vec3 p) {
          float h = vnoise(p * 95.0) * 0.5 + vnoise(p * 190.0) * 0.25;
          ${ribbed ? `
          float hem = 1.0 - smoothstep(0.505, 0.52, p.y);
          h = mix(h, 0.5 + 0.5 * sin(atan(p.x, p.z) * 74.0), hem * step(abs(p.x), 0.5));
          vec3 m = vec3(abs(p.x), p.y, p.z) - vec3(0.83, 0.62, 0.06);
          vec3 ax = normalize(vec3(0.23, -0.24, 0.04));
          float u = dot(m, ax);
          vec3 s1 = normalize(cross(ax, vec3(0.0, 0.0, 1.0))), s2 = cross(ax, s1);
          float cuff = smoothstep(-0.055, -0.045, u) * step(0.62, abs(p.x));
          h = mix(h, 0.5 + 0.5 * sin(atan(dot(m, s1), dot(m, s2)) * 30.0), cuff);` : ""}
          return h;
        }`)
      .replace("#include <map_fragment>", `
        float wv = weave(vRest);
        diffuseColor.rgb *= mix(0.80, 1.06, wv) * mix(0.26, 1.0, vAo);`)
      .replace("#include <normal_fragment_maps>", `
        vec3 dpx = dFdx(vViewPosition), dpy = dFdy(vViewPosition);
        float hx = dFdx(wv), hy = dFdy(wv);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
        float det = dot(dpx, r1);
        vec3 bump = sign(det) * (hx * r1 + hy * r2) * 0.0035;
        normal = normalize(abs(det) * normal + bump);`);
  };
  mat.customProgramCacheKey = () => `packet-cloth-${ribbed}`;
  return mat;
}

/** A glossy eye whose iris is painted wherever `uGaze` points. */
export function eyeMaterial(uniforms) {
  const mat = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03 });
  mat.envMapIntensity = 0.9;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDir;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDir = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDir; uniform vec3 uGaze; uniform float uPupil;")
      .replace("#include <map_fragment>", `
        vec3 d = normalize(vDir);
        float ang = acos(clamp(dot(d, normalize(uGaze)), -1.0, 1.0));
        float aa = fwidth(ang) + 0.004;
        vec3 side = normalize(cross(uGaze, vec3(0.0, 1.0, 0.0)));
        float spoke = atan(dot(d, cross(side, uGaze)), dot(d, side));
        float iris = 0.70;
        float r = ang / iris;
        vec3 col = vec3(0.96, 0.94, 0.90) * (1.0 - 0.35 * smoothstep(0.9, 1.5, ang));
        vec3 warm = mix(vec3(0.36, 0.055, 0.02), vec3(0.95, 0.36, 0.07), smoothstep(0.2, -0.9, dot(d, cross(side, uGaze)) / 0.55));
        warm *= 0.82 + 0.25 * sin(spoke * 27.0 + sin(spoke * 11.0) * 2.0) * smoothstep(0.45, 0.8, r);
        warm *= 1.0 - 0.85 * smoothstep(0.80, 1.0, r);
        col = mix(warm, col, smoothstep(iris - aa, iris + aa, ang));
        col = mix(vec3(0.006), col, smoothstep(uPupil - aa, uPupil + aa, ang));
        diffuseColor.rgb = col;`)
      // two painted catchlights, so his eyes are alive from every angle
      .replace("#include <opaque_fragment>", `
        vec3 k1 = normalize(uGaze * 0.9 + vec3(0.34, 0.40, 0.0)), k2 = normalize(uGaze * 0.9 + vec3(-0.26, -0.30, 0.0));
        float g1 = acos(clamp(dot(d, k1), -1.0, 1.0)), g2 = acos(clamp(dot(d, k2), -1.0, 1.0));
        outgoingLight = mix(outgoingLight, vec3(1.0), 1.0 - smoothstep(0.155 - aa, 0.155 + aa, g1));
        outgoingLight = mix(outgoingLight, vec3(1.0, 0.92, 0.85), 0.7 * (1.0 - smoothstep(0.07 - aa, 0.07 + aa, g2)));
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "packet-eye";
  return mat;
}
