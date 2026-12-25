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

// The mouth is sculpted, and each point of his face carries how far inside it sits (uv.x).
// Skin near the edge is bare dark lip; past that it is gum; whisker fur hangs over the top.
const MOUTH = /* glsl */ `
  uniform float uSmile, uOpen;
  float inMouth(vec2 baked) { return (baked.x - 0.5) * 0.06; }                       // metres; below 0 is outside
  float onJaw(vec3 p) { return smoothstep(0.15, 0.30, (1.765 - p.y) / max(0.02, p.z - 0.34)); }
`;

const HEAD_LENGTH = /* glsl */ `
  float furLength(vec3 p) {
    float mx = abs(p.x);
    float len = 0.050;
    len += 0.055 * smoothstep(0.24, 0.42, mx) * (1.0 - smoothstep(1.88, 2.02, p.y));   // ruff
    len += 0.030 * smoothstep(0.05, -0.20, p.z);                                      // nape
    len *= mix(1.0, 0.42, smoothstep(2.12, 2.24, p.y) * smoothstep(0.14, 0.22, mx));  // ears
    float front = smoothstep(0.10, 0.30, p.z);
    float eye = length((p - vec3(sign(p.x) * 0.150, 1.945, 0.33)) / vec3(1.0, 0.95, 1.0));
    len *= mix(1.0, smoothstep(0.060, 0.170, eye) * 0.85 + 0.15, front);
    len *= mix(1.0, 0.20, smoothstep(0.28, 0.48, p.z));                                // muzzle
    len *= smoothstep(0.045, 0.085, length((p - vec3(0.0, 1.845, 0.625)) / vec3(1.45, 1.0, 1.0)));
    len *= 1.0 - 0.50 * onJaw(p) * smoothstep(0.36, 0.42, p.z) * smoothstep(0.17, 0.12, mx);  // chin
    float lip = inMouth(vUv2);
    len *= 1.0 - mix(smoothstep(-0.001, 0.005, lip), smoothstep(-0.018, -0.005, lip), onJaw(p));
    len *= mix(1.0, 0.45, smoothstep(1.58, 1.50, p.y));                                // tucked into the collar
    return len;
  }
`;

// furColor returns the colour, and in .a how much of the grizzled coat pattern applies.
const HEAD_COLOR = /* glsl */ `
  uniform vec3 uCoat, uRusset, uDark, uWhite, uEar;
  vec3 turned(vec2 p, vec2 c, float a) { p -= c; return vec3(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a), 0.0); }
  vec4 furColor(vec3 p, float along, float wob) {
    float mx = abs(p.x);
    // measured round the curve of the head, so markings do not smear down the sides
    vec2 q = vec2(mx + 0.55 * max(0.0, 0.22 - p.z), p.y) + wob;
    vec4 c = vec4(mix(uCoat, uRusset, 0.55 * smoothstep(1.98, 2.18, p.y) + 0.35 * smoothstep(0.0, -0.3, p.z)), 1.0 - 0.65 * smoothstep(2.10, 2.20, p.y) * smoothstep(-0.12, 0.10, p.z));
    // throat and chin
    c = mix(c, vec4(uWhite * 0.86, 0.25), (1.0 - smoothstep(1.68, 1.80, p.y + wob)) * smoothstep(0.02, 0.20, p.z));
    // the mask: round the eye, then sweeping down and out across the cheek
    float mask = ell(q, vec2(0.150, 1.940), vec2(0.105, 0.074));
    mask = smin2(mask, ell(turned(q, vec2(0.262, 1.886), 0.46).xy, vec2(0.0), vec2(0.150, 0.066)), 0.05);
    // a white line all the way round it, broad over the brow and wide below
    float edge = 0.052 + 0.030 * smoothstep(1.90, 1.80, p.y);
    float line = 1.0 - smoothstep(edge - 0.012, edge + 0.022, mask);
    line *= smoothstep(-0.20, -0.02, p.z);
    c = mix(c, vec4(uWhite, 0.0), line);
    // white muzzle
    float muzzle = smoothstep(0.32, 0.38, p.z + wob);
    c = mix(c, vec4(uWhite, 0.0), muzzle);
    c = mix(c, vec4(uDark, 0.0), (1.0 - smoothstep(-0.010, 0.012, mask)) * (1.0 - smoothstep(0.40, 0.47, p.z + wob)) * smoothstep(-0.14, -0.04, p.z));
    // whiskers grow from rows of small dark spots
    vec2 row = vec2((p.z - 0.545) / 0.026, (p.y - 1.800 + 0.10 * (p.z - 0.545)) / 0.0165);
    row.x += 0.5 * mod(floor(row.y + 0.5), 2.0);
    float spot = length((fract(row + 0.5) - 0.5) * vec2(0.026, 0.0165));
    float field = step(abs(floor(row.y + 0.5)), 1.5) * step(abs(row.x + 0.3), 2.2) * smoothstep(0.052, 0.064, mx);
    c.rgb = mix(c.rgb, uDark * 1.5, (1.0 - smoothstep(0.0022, 0.0052, spot)) * field * 0.62);
    // the dark streak from forehead to nose
    float half_ = mix(0.030, 0.052, smoothstep(1.92, 2.08, p.y));
    float streak = (1.0 - smoothstep(half_ - 0.012, half_ + 0.018, mx + wob * 0.8)) * smoothstep(1.845, 1.875, p.y) * smoothstep(0.08, 0.2, p.z);
    c = mix(c, vec4(uDark * 1.35, 0.15), streak * (1.0 - 0.75 * smoothstep(2.08, 2.22, p.y)));
    // ears: pale rim, soft grey-brown inside, never black
    vec3 e = vec3(mx, p.y, p.z) - vec3(0.235, 2.12, -0.03);
    vec3 ax = normalize(vec3(0.115, 0.225, -0.02));
    vec3 sd = normalize(cross(ax, vec3(0.0, 0.0, 1.0)));
    float u = dot(e, ax), v = dot(e, sd), w = dot(e, cross(sd, ax));
    float ear = smoothstep(0.03, 0.07, u) * smoothstep(-0.016, 0.004, w + wob) * (1.0 - smoothstep(0.16, 0.18, abs(v)));
    c = mix(c, vec4(uWhite, 0.0), ear);
    c = mix(c, vec4(uEar, 0.0), ear * (1.0 - smoothstep(-0.012, 0.014, ell(vec2(v, u) + wob, vec2(0.0, 0.125), vec2(0.086, 0.135)))));
    return c;
  }
`;

const TAIL_LENGTH = /* glsl */ `
  float furLength(vec3 p) { return 0.135 * smoothstep(0.0, 0.16, vUv2.x) * (1.0 - 0.35 * smoothstep(0.9, 1.0, vUv2.x)); }
`;
const TAIL_COLOR = /* glsl */ `
  uniform vec3 uCoat, uRusset, uDark, uWhite;
  vec4 furColor(vec3 p, float along, float wob) {
    float ring = abs(fract((along + wob * 0.8) * 5.6 + 0.12) - 0.5) * 2.0;
    float dark = max(smoothstep(0.52, 0.66, ring), smoothstep(0.87, 0.90, along + wob * 0.6));
    return mix(vec4(mix(uCoat, uWhite, 0.30), 0.7), vec4(uDark * 1.15, 0.1), dark);
  }
`;
// uSat: 1 when he is off his feet, so his thighs come up over the hem and his soles show.
// uTuck: 1 when he is curled up, which draws his waist in so it stays inside the hoodie.
const BODY_LENGTH = /* glsl */ `
  uniform float uSat, uTuck;
  float furLength(vec3 p) {
    float len = 0.082 * smoothstep(0.10, 0.34, p.y);
    len = max(len, 0.018 * smoothstep(0.02, 0.06, p.y));
    float hem = 0.62 + 0.12 * (uSat - uTuck) * smoothstep(0.02, 0.20, p.z);
    return len * (1.0 - 0.97 * smoothstep(hem, hem + 0.08, p.y)); // nothing pokes through the hoodie
  }
`;
const BODY_COLOR = /* glsl */ `
  uniform vec3 uCoat, uRusset, uDark, uWhite, uPad;
  uniform float uSat, uTuck;
  vec4 furColor(vec3 p, float along, float wob) {
    float belly = smoothstep(0.10, 0.38, p.z) * (1.0 - smoothstep(0.10, 0.27, abs(p.x) + wob)) * smoothstep(0.16, 0.3, p.y);
    vec4 c = mix(vec4(uCoat, 1.0), vec4(mix(uCoat, uWhite, 0.55), 0.5), belly);
    c = mix(vec4(mix(uDark, uCoat, 0.42), 0.2), c, smoothstep(0.09, 0.26, p.y + wob)); // darker feet
    c.a *= 1.0 - 0.85 * smoothstep(0.54, 0.64, p.y);
    // bare soles, with a pad for the heel, one for the ball of the foot, and five toes
    float mx = abs(p.x);
    float pad = min(ell(vec2(mx, p.z), vec2(0.330, -0.055), vec2(0.040, 0.060)), ell(vec2(mx, p.z), vec2(0.360, 0.275), vec2(0.062, 0.060)));
    pad = min(pad, length(vec2(mx, p.z) - vec2(0.300, 0.395)) - 0.018);
    pad = min(pad, length(vec2(mx, p.z) - vec2(0.338, 0.428)) - 0.018);
    pad = min(pad, length(vec2(mx, p.z) - vec2(0.378, 0.432)) - 0.018);
    pad = min(pad, length(vec2(mx, p.z) - vec2(0.414, 0.412)) - 0.018);
    pad = min(pad, length(vec2(mx, p.z) - vec2(0.442, 0.374)) - 0.016);
    vec4 sole = vec4(mix(uPad, uWhite * vec3(0.72, 0.52, 0.47), 0.62 * (1.0 - smoothstep(-0.006, 0.006, pad))), 0.0);
    return mix(sole, c, max(smoothstep(0.022, 0.034, p.y), uTuck));
  }
`;
const HAND_LENGTH = /* glsl */ `
  float furLength(vec3 p) { return 0.012; }
`;
const HAND_COLOR = /* glsl */ `
  uniform vec3 uCoat, uDark, uPad;
  vec4 furColor(vec3 p, float along, float wob) {
    vec3 m = vec3(abs(p.x), p.y, p.z) - vec3(0.930, 0.983, 0.090);
    float palm = smoothstep(0.008, 0.020, dot(m, vec3(-0.472, -0.881, 0.0)));
    return vec4(mix(mix(uDark, uCoat, 0.30), uPad, palm), 0.0);
  }
`;

export const PALETTE = {
  uCoat: { value: new THREE.Color("#7b6f62") },
  uRusset: { value: new THREE.Color("#6a5141") },
  uDark: { value: new THREE.Color("#211a17") },
  uWhite: { value: new THREE.Color("#efe6d8") },
  uEar: { value: new THREE.Color("#6d5c50") },
  uPad: { value: new THREE.Color("#5a4841") },
};

const KINDS = {
  // combed back from the nose
  head: { length: HEAD_LENGTH, color: HEAD_COLOR, density: 92, comb: "vec3(sign(p.x) * 0.60 * smoothstep(0.02, 0.30, abs(p.x)), mix(-0.55, 0.5, smoothstep(1.95, 2.15, p.y)), -0.75)" },
  tail: { length: TAIL_LENGTH, color: TAIL_COLOR, density: 58, comb: "vec3(-0.25, 0.9, 0.1)" },
  body: { length: BODY_LENGTH, color: BODY_COLOR, density: 86, comb: "vec3(sign(p.x) * 0.15, -1.0, 0.05)" },
  hand: { length: HAND_LENGTH, color: HAND_COLOR, density: 110, comb: "vec3(sign(p.x) * 0.5, -0.8, 0.2)" },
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
        vec3 corner = p - vec3(sign(p.x) * 0.098, 1.752, 0.43);                      // a smile lifts these
        transformed += vec3(sign(p.x) * 0.006, 0.024, 0.0) * uSmile * exp(-dot(corner, corner) / 0.0020);` : ""}
        ${kind === "body" ? "transformed -= normal * uTuck * 0.075 * smoothstep(0.56, 0.68, p.y);" : ""}
        vec3 comb = ${k.comb} + uDrag;
        comb -= normal * dot(comb, normal);
        transformed += (normal * vShell * (1.0 - 0.28 * vShell) + comb * vShell * vShell * 0.75) * vLen;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vRest; varying float vShell; varying float vLen; varying vec2 vUv2;
        ${NOISE} ${MOUTH} ${k.color}`)
      .replace("#include <map_fragment>", `
        float tuft = vnoise(vRest * 19.0);
        // Noise stretched along the way the coat is combed, so it reads as hairs, not clumps.
        vec3 p = vRest;
        vec3 cd = normalize(${k.comb});
        vec3 sp = vRest - cd * dot(vRest, cd) * 0.72;
        float strand = vnoise(sp * ${(k.density * 1.7).toFixed(1)} + 7.0);
        float fine = vnoise(sp * ${(k.density * 3.4).toFixed(1)});
        float hair = smoothstep(0.14, 0.86, strand * 0.72 + fine * 0.28) * (0.62 + 0.55 * tuft);
        if (vShell > 0.0) {
          if (vLen < 0.004) discard;
          float a = smoothstep(vShell - 0.10, vShell + 0.12, hair) * (1.0 - 0.35 * vShell);
          if (a < 0.06) discard;
          diffuseColor.a = a;
        }
        float wob = (vnoise(vRest * 46.0) - 0.5) * 0.034 * clamp(vLen / 0.05, 0.15, 1.0);
        vec4 painted = furColor(vRest, vUv2.x, wob);
        painted.a *= smoothstep(0.006, 0.020, vLen); // bare skin is plain
        vec3 fur = painted.rgb;
        // The grizzle: each coat hair is dark at the root, pale further up, and some end in black.
        float pick = vnoise(sp * ${(k.density * 2.1).toFixed(1)} + 31.0);
        float band = smoothstep(0.30, 0.55, vShell) * (1.0 - smoothstep(0.80, 1.0, vShell));
        fur = mix(fur, mix(uCoat, vec3(0.86, 0.80, 0.70), 0.72), painted.a * band * smoothstep(0.42, 0.66, pick) * 0.60);
        fur = mix(fur, uDark, painted.a * smoothstep(0.35, 0.75, vShell) * smoothstep(0.52, 0.34, pick) * 0.60);
        // roots sit in shade, tips catch the light; no two hairs match exactly
        float depth = vLen > 0.010 ? mix(0.52, 1.10, pow(vShell, 0.8)) : 1.0;
        fur *= depth * (0.84 + 0.32 * fine) * (0.86 + 0.28 * vnoise(vRest * 5.0 + 3.0));
        fur *= mix(0.34, 1.0, ${kind === "body" ? "mix(vUv2.y, 1.0, uSat * 0.85 * (1.0 - smoothstep(0.10, 0.45, vRest.y)))" : "vUv2.y"});
        float bare = 0.0;
        ${kind === "head" ? `
        float lip = inMouth(vUv2) + (vnoise(vRest * 120.0) - 0.5) * 0.002;
        float edge = mix(-0.0045, -0.0085, onJaw(vRest));
        float skin = smoothstep(edge - 0.003, edge + 0.002, lip);
        float gum = smoothstep(0.010, 0.017, lip);
        fur = mix(fur, fur * vec3(0.62, 0.55, 0.51), smoothstep(-0.026, -0.004, lip) * (1.0 - skin) * 0.75); // greyer fur round the lips
        fur = mix(fur, vec3(0.034, 0.024, 0.024) * mix(0.6, 1.0, vUv2.y), skin);
        fur = mix(fur, mix(vec3(0.035, 0.006, 0.007), vec3(0.30, 0.095, 0.095), smoothstep(0.42, 0.58, vRest.z) * mix(0.4, 1.0, vUv2.y)) * smoothstep(0.02, 0.35, uOpen), gum);
        float groove = (1.0 - smoothstep(0.0015, 0.0055, abs(vRest.x))) * smoothstep(0.52, 0.56, vRest.z) * smoothstep(1.752, 1.760, vRest.y) * (1.0 - smoothstep(1.81, 1.83, vRest.y));
        fur = mix(fur, vec3(0.045, 0.032, 0.030), groove * 0.85);
        bare = skin;` : ""}
        diffuseColor.rgb = fur;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.55, bare);")
      // hair scatters light rather than shining; bare lips do shine
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
        float shine = mix(0.2, 0.45, bare);
        material.specularColor *= shine; material.specularColorBlended *= shine; material.specularF90 = mix(0.1, 0.35, bare);`)
      .replace("#include <opaque_fragment>", `${kind === "head" ? `
        // the hoodie's red glow, held back so his chin stays cream
        float chin = smoothstep(0.30, 0.42, vRest.z) * (1.0 - bare) * smoothstep(1.80, 1.74, vRest.y);
        outgoingLight = mix(outgoingLight, dot(outgoingLight, vec3(0.30, 0.60, 0.10)) * vec3(2.05, 1.72, 1.36), chin * 0.85);` : ""}
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `packet-fur-${kind}-${shells > 0}`;
  return mat;
}

/** Hoodie and strings: brushed cotton, with ribbing at the hem and cuffs. */
export function clothMaterial(color, ribbed = false) {
  const mat = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.9, sheen: 0.4, sheenRoughness: 0.45, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffb3a0"), 0.35),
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
          float hem = 1.0 - smoothstep(0.735, 0.748, p.y);
          h = mix(h, 0.5 + 0.5 * sin(atan(p.x, p.z) * 74.0), hem * step(abs(p.x), 0.56));
          vec3 m = vec3(abs(p.x), p.y, p.z) - vec3(0.86, 1.02, 0.08);
          vec3 ax = normalize(vec3(0.28, -0.15, 0.04));
          float u = dot(m, ax);
          vec3 s1 = normalize(cross(ax, vec3(0.0, 0.0, 1.0))), s2 = cross(ax, s1);
          float cuff = smoothstep(-0.048, -0.040, u) * step(0.70, abs(p.x));
          h = mix(h, 0.5 + 0.5 * sin(atan(dot(m, s1), dot(m, s2)) * 24.0), cuff);` : ""}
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

/**
 * His eyes: a dark iris seen through a clear, bulging front, with the world reflected in it.
 * The reflection stays where it is while the eye turns underneath, which is most of what makes
 * an eye look wet and alive. `uGaze` is where he looks, `uScreen` the glow of his laptop.
 */
export function eyeMaterial(uniforms) {
  const mat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDir; varying vec3 vAt; varying mat3 vTurn;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDir = position; vAt = (modelMatrix * vec4(position, 1.0)).xyz; vTurn = mat3(modelMatrix);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vDir; varying vec3 vAt; varying mat3 vTurn;
        uniform vec3 uGaze; uniform float uPupil; uniform float uScreen;
        ${NOISE}
        // What there is to see in front of him: open sky past some branches, over a maroon hill.
        vec3 outside(vec3 w) {
          float az = atan(w.x, w.z), el = w.y;
          float leaves = vnoise(vec3(az * 7.0, el * 7.0, 3.0)) * 0.6 + vnoise(vec3(az * 19.0, el * 19.0, 9.0)) * 0.4;
          float trees = 0.20 + 0.16 * vnoise(vec3(az * 6.0, 1.0, 5.0)) + 0.06 * vnoise(vec3(az * 21.0, 4.0, 5.0));
          float sky = 1.0 - smoothstep(0.80, 1.06, length(vec2((az - 0.34) / 0.86, (el - 0.55) / 0.42)) + (leaves - 0.5) * 0.42);
          sky *= smoothstep(trees, trees + 0.07, el);
          vec3 c = mix(vec3(1.35, 1.32, 1.25), vec3(0.62, 0.78, 1.05), smoothstep(0.35, 0.92, el)) * sky;
          float gap = 1.0 - smoothstep(0.55, 1.0, length(vec2((az + 1.05) / 0.26, (el - 0.24) / 0.34)) + (leaves - 0.5) * 0.4);
          c += vec3(0.30, 0.35, 0.44) * gap * smoothstep(-0.05, 0.05, el);
          c += mix(vec3(0.020, 0.0055, 0.0045), vec3(0.010, 0.011, 0.012), smoothstep(-0.25, 0.15, el));
          return c;
        }`)
      .replace("#include <map_fragment>", `
        vec3 d = normalize(vDir), g = normalize(uGaze);
        vec3 toEye = normalize(vAt - cameraPosition);
        vec3 look = normalize(toEye * vTurn);
        float c = dot(d, g);
        vec3 n = normalize(d + (d - g * c) * 0.40 * smoothstep(0.30, 0.75, c)); // the bulge of the cornea

        // Follow the line of sight through the front of the eye, down to the iris behind it.
        const float DEEP = 0.62, WIDE = 0.80;
        vec3 into = refract(look, n, 0.75);
        vec3 hit = d + into * max(0.0, c - DEEP) / max(0.2, -dot(into, g));
        vec3 off = (hit - g * dot(hit, g)) / WIDE;
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), g));
        vec2 q = vec2(dot(off, side), dot(off, cross(g, side)));
        float r = length(q);
        vec2 ray = q / max(r, 1e-3);
        float aa = fwidth(r);
        float fibre = vnoise(vec3(ray * 17.0, r * 2.2)) * 0.6 + vnoise(vec3(ray * 41.0, r * 4.0)) * 0.4;
        // Light comes in from the upper right and pools on the far side of the iris.
        vec3 sun = normalize(vec3(2.6, 5.2, 4.6) * vTurn);
        float pool = smoothstep(-0.15, 0.95, -dot(q, normalize(vec2(dot(sun, side), dot(sun, cross(g, side))))));
        vec3 iris = mix(vec3(0.020, 0.009, 0.006), vec3(0.165, 0.062, 0.022), pool) * (0.45 + 1.05 * fibre);
        iris *= 1.0 - 0.92 * smoothstep(0.76, 1.0, r);
        float hole = uPupil * 0.90;
        iris = mix(vec3(0.0025), iris, smoothstep(hole - 0.04 - aa, hole + 0.07 + aa, r + (fibre - 0.5) * 0.03));
        vec3 white = vec3(0.215, 0.160, 0.135) * (1.0 - 0.6 * smoothstep(1.35, 1.0, r));
        vec3 col = mix(iris, white, smoothstep(0.98 - aa, 1.03 + aa, r));
        col *= 1.0 - 0.72 * smoothstep(0.42, 0.95, d.y); // shaded by the lid

        vec3 nw = normalize(vTurn * n);
        vec3 w = reflect(toEye, nw);
        float rim = pow(1.0 - clamp(-dot(toEye, nw), 0.0, 1.0), 4.0);
        col += outside(w) + rim * vec3(0.10, 0.11, 0.13);
        // his laptop, when it is open in front of him
        vec2 pane = abs(vec2(dot(reflect(look, n), side), dot(reflect(look, n), cross(g, side)) + 0.38));
        col += uScreen * vec3(0.55, 0.72, 0.95) * (1.0 - smoothstep(0.26, 0.31, pane.x)) * (1.0 - smoothstep(0.17, 0.21, pane.y));
        diffuseColor.rgb = col;`);
  };
  mat.customProgramCacheKey = () => "packet-eye";
  return mat;
}

/** Eyelids: the same short dark fur as his mask, with a crease where the lid folds. */
export function lidMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: "#1a1411", roughness: 0.95, side: THREE.DoubleSide });
  mat.envMapIntensity = 0.45;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDir;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDir = normalize(position);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vDir;\n${NOISE}`)
      .replace("#include <map_fragment>", `
        float hair = vnoise(vec3(vDir.x * 34.0, vDir.y * 9.0, vDir.z * 34.0)) * 0.6 + vnoise(vec3(vDir.x * 80.0, vDir.y * 20.0, vDir.z * 80.0)) * 0.4;
        float fold = abs(vDir.y - 0.60 + 0.10 * vDir.x * vDir.x);
        diffuseColor.rgb *= (0.45 + 1.0 * hair) * mix(0.35, 1.0, smoothstep(0.0, 0.09, fold));`);
  };
  mat.customProgramCacheKey = () => "packet-lid";
  return mat;
}

/** Nose leather: finely pebbled, and wet. */
export function noseMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({ color: "#14100f", roughness: 0.46, clearcoat: 0.85, clearcoatRoughness: 0.20 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest; varying float vAo;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position; vAo = uv.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vRest; varying float vAo;\n${NOISE}`)
      .replace("#include <map_fragment>", `
        float pebble = vnoise(vRest * 330.0) * 0.7 + vnoise(vRest * 160.0) * 0.5;
        vec3 m = vec3(abs(vRest.x), vRest.yz) - vec3(0.0265, 1.840, 0.641);
        float nostril = 1.0 - smoothstep(0.55, 1.15, length(m / vec3(0.0145, 0.0125, 0.016)));
        diffuseColor.rgb *= mix(0.25, 1.0, vAo) * (0.75 + 0.4 * pebble);`)
      .replace("#include <opaque_fragment>", "outgoingLight *= 1.0 - 0.94 * nostril;\n#include <opaque_fragment>")
      .replace("#include <normal_fragment_maps>", `
        vec3 dpx = dFdx(vViewPosition), dpy = dFdy(vViewPosition);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
        float det = dot(dpx, r1);
        vec3 bump = sign(det) * (dFdx(pebble) * r1 + dFdy(pebble) * r2) * 0.0006;
        normal = normalize(abs(det) * normal + bump);`);
  };
  mat.customProgramCacheKey = () => "packet-nose";
  return mat;
}

/** His tongue: matt velvet with a wet film, darker towards the throat. */
export function tongueMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({ color: "#8f343c", roughness: 0.7, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  mat.envMapIntensity = 0.7;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vRest;\n${NOISE}`)
      .replace("#include <map_fragment>", `
        diffuseColor.rgb *= (0.86 + 0.28 * vnoise(vRest * 420.0)) * mix(0.16, 1.0, smoothstep(0.42, 0.53, vRest.z));
        diffuseColor.rgb *= 1.0 - 0.30 * (1.0 - smoothstep(0.001, 0.007, abs(vRest.x)));`);
  };
  mat.customProgramCacheKey = () => "packet-tongue";
  return mat;
}
