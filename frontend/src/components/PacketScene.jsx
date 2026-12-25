"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { Packet } from "./packet/Packet";

// The drawing area reaches past his box (a share of its size), so he can jump,
// fling his arms out and swish his tail without being cut off.
const SPILL = { side: 0.14, top: 0.36, bottom: 0.04 };

/** A small photo studio to light him with: soft boxes, and the maroon hill below. */
function studio(renderer) {
  const scene = new THREE.Scene();
  const panel = (color, power, w, h, pos) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    mesh.position.set(...pos);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  scene.background = new THREE.Color("#6d655b");
  panel("#fff3e2", 9, 5, 5, [5, 6, 6]);
  panel("#e6ecff", 3.5, 4, 7, [-7, 2, 4]);
  panel("#ffffff", 7, 8, 2, [0, 6, -6]);
  panel("#7a0c0c", 1.6, 14, 14, [0, -5, 0]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose();
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  return map;
}

function contactShadow() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uFade: { value: 1 } },
    vertexShader: "varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 vP; uniform float uFade; void main() { float a = smoothstep(1.0, 0.1, length(vP)); gl_FragColor = vec4(0.06, 0.0, 0.0, a * 0.62 * uFade); }",
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.15), mat);
  mesh.renderOrder = -1;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.004, 0.05);
  return mesh;
}

export default function PacketScene({ onReady, onError }) {
  const wrapRef = useRef(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    let stopped = false;
    let raf = 0;
    let visible = true;
    let packet = null;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (error) {
      onError?.(error);
      return;
    }
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    wrap.append(renderer.domElement);
    const onLost = () => !stopped && onError?.(new Error("The graphics card dropped the scene"));
    renderer.domElement.addEventListener("webglcontextlost", onLost);

    const scene = new THREE.Scene();
    const env = studio(renderer);
    scene.environment = env;
    scene.environmentIntensity = 0.62;
    const camera = new THREE.PerspectiveCamera(21.6, 1, 1, 30);
    camera.position.set(0, 1.42, 8.6);
    camera.lookAt(0, 1.215, 0);

    const key = new THREE.DirectionalLight("#fff0dc", 2.5);
    key.position.set(2.6, 5.2, 4.6);
    key.target.position.set(0, 1.2, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 2.2, bottom: -1.7, near: 1, far: 12 });
    key.shadow.radius = 5;
    key.shadow.normalBias = 0.03;
    const rim = new THREE.DirectionalLight("#ffd9c4", 3.2);
    rim.position.set(-3.5, 3.6, -4.5);
    const rim2 = new THREE.DirectionalLight("#ffffff", 1.6);
    rim2.position.set(4, 2.5, -4);
    const shadow = contactShadow();
    scene.add(key, key.target, rim, rim2, shadow);

    // Phones start a little lighter. After that he only steps down if this machine
    // cannot keep up: first sharpness, then hairs, four steps at the most.
    const phone = !window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const quality = { dpr: Math.min(window.devicePixelRatio || 1, phone ? 1.75 : 2), ms: 12, frames: 0, steps: 0 };
    const easeOff = () => {
      Object.assign(quality, { frames: 0, ms: 12, steps: quality.steps + 1 });
      if (quality.dpr > 1) quality.dpr = Math.max(1, quality.dpr - 0.5);
      else packet.thin(0.7);
      resize();
    };
    const resize = () => {
      const { clientWidth: boxW, clientHeight: boxH } = wrap;
      if (!boxW || !boxH) return;
      const w = boxW * (1 + SPILL.side * 2);
      const h = boxH * (1 + SPILL.top + SPILL.bottom);
      const canvas = renderer.domElement;
      canvas.style.cssText = `display:block;position:absolute;pointer-events:none;width:${w}px;height:${h}px;left:${-SPILL.side * boxW}px;top:${-SPILL.top * boxH}px`;
      renderer.setPixelRatio(quality.dpr);
      renderer.setSize(w, h, false);
      camera.aspect = boxW / boxH;
      camera.setViewOffset(boxW, boxH, -SPILL.side * boxW, -SPILL.top * boxH, w, h);
      if (packet) renderer.render(scene, camera); // resizing wipes the canvas, so redraw before anyone sees it empty
    };
    const sizes = new ResizeObserver(resize);
    sizes.observe(wrap);
    resize();

    let last = 0;
    const frame = (now) => {
      raf = visible && !document.hidden && !stopped ? requestAnimationFrame(frame) : 0;
      const gap = now - last;
      last = now;
      packet.update(Math.min(gap / 1000, 0.05));
      shadow.material.uniforms.uFade.value = 1 / (1 + packet.y * 2.2);
      const low = packet.s.curl.x; // lying down he covers more of the ground
      shadow.scale.set(1 + packet.y * 0.35 + low * 0.45, 1 + packet.y * 0.35 + low * 0.25, 1);
      renderer.render(scene, camera);

      if (gap > 200) return;
      quality.ms += (gap - quality.ms) * 0.05;
      if (++quality.frames > 50 && quality.ms > 23 && quality.steps < 4) easeOff();
    };
    const wake = () => {
      if (packet && visible && !document.hidden && !raf && !stopped) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });
    watcher.observe(wrap);
    document.addEventListener("visibilitychange", wake);

    const onMove = (event) => {
      if (!packet) return;
      const r = wrap.getBoundingClientRect();
      packet.look(
        (event.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2),
        (event.clientY - (r.top + r.height * 0.42)) / (window.innerHeight / 2)
      );
    };
    // He perks up while someone is over a main button.
    const onOver = (event) => {
      if (packet) packet.excited = Boolean(event.target.closest?.(".cta-button"));
    };
    const onScroll = () => packet?.stir();
    const onClick = () => packet?.perform();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    document.addEventListener("pointerover", onOver, { passive: true });
    wrap.addEventListener("click", onClick);

    Packet.load()
      .then(async (loaded) => {
        if (stopped) return loaded.dispose();
        scene.add(loaded.object);
        if (phone) loaded.thin(0.7);
        loaded.update(0.016);
        await renderer.compileAsync(scene, camera); // so his first frame does not stutter
        if (stopped) return loaded.dispose();
        packet = loaded;
        if (process.env.NODE_ENV === "development") window.__packet = { packet, camera, renderer, quality, scene, key };
        packet.enter();
        onReady?.();
        wake();
      })
      .catch((error) => !stopped && onError?.(error));

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      sizes.disconnect();
      watcher.disconnect();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      document.removeEventListener("pointerover", onOver);
      window.removeEventListener("scroll", onScroll);
      wrap.removeEventListener("click", onClick);
      packet?.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
      env.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onReady, onError]);

  return <div ref={wrapRef} className="packet-canvas" aria-hidden="true" />;
}
