"use client";
import { useEffect, useRef, useState } from "react";

// Clawd, drawn live by the app's own code (public/clawd/mascot.js).
// He walks through `scenes` one after another; a click or tap pats him.
// If the script cannot load, or the visitor prefers reduced motion, the
// `fallback` (a still picture) is what shows.

// The app's 240 x 230 design space inside a 280 x 274 stage, as in its dashboard.
const STAGE_W = 280, STAGE_H = 274, STAGE_X = 20, STAGE_Y = 14;

const DEFAULT_SCENES = [
  { mood: "Working", idle: "None", label: "Working", seconds: 7 },
  { mood: "Attention", idle: "None", label: "Needs you", seconds: 7 },
  { mood: "Done", idle: "None", label: "Finished", seconds: 7 },
  { mood: "Ambient", idle: "Guitar", label: "Calm", seconds: 12 },
  { mood: "Ambient", idle: "Magic", label: "Calm", seconds: 12 },
  { mood: "Sleepy", idle: "None", label: "Asleep", seconds: 7 },
];

let scriptPromise = null;
function loadMascot() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.ClawdMascot) return Promise.resolve(window.ClawdMascot);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/clawd/mascot.js";
      s.async = true;
      s.onload = () => (window.ClawdMascot ? resolve(window.ClawdMascot) : reject(new Error("no mascot")));
      s.onerror = () => reject(new Error("mascot.js did not load"));
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

export default function ClawdStage({ scenes = DEFAULT_SCENES, showLabel = true, fallback = null }) {
  const canvasRef = useRef(null);
  const patRef = useRef(-100);
  const [live, setLive] = useState(false);
  const [label, setLabel] = useState("");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let stopped = false;
    let visible = true;
    const cv = canvasRef.current;
    const total = scenes.reduce((sum, s) => sum + s.seconds, 0);

    // Stop drawing while he is scrolled out of view.
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    watcher.observe(cv);

    loadMascot()
      .then(({ Mascot, LOOP }) => {
        if (stopped) return;
        setLive(true);
        const start = performance.now() / 1000;
        let lastFrame = -1000;
        let lastLabel = "";

        const frame = (ms) => {
          raf = requestAnimationFrame(frame);
          if (!visible || document.hidden || ms - lastFrame < 30) return; // about 30 frames a second
          lastFrame = ms;

          const dpr = window.devicePixelRatio || 1;
          const w = Math.max(1, Math.round(cv.clientWidth * dpr));
          const h = Math.max(1, Math.round(cv.clientHeight * dpr));
          if (cv.width !== w || cv.height !== h) {
            cv.width = w;
            cv.height = h;
          }
          const g = cv.getContext("2d");
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.clearRect(0, 0, w, h);

          // Which scene are we in, and how far into it?
          const t = performance.now() / 1000;
          let into = (t - start) % total;
          let scene = scenes[0];
          for (const s of scenes) {
            if (into < s.seconds) {
              scene = s;
              break;
            }
            into -= s.seconds;
          }
          if (scene.label !== lastLabel) {
            lastLabel = scene.label;
            setLabel(scene.label);
            if (cv.parentElement) cv.parentElement.dataset.mood = scene.mood;
          }

          // Pixel art: one design "pixel" (10 units) is a whole number of device pixels.
          let sc = Math.min(w / STAGE_W, h / STAGE_H);
          sc = Math.max(1, Math.floor(sc * 10)) / 10;
          const ox = Math.round((w - STAGE_W * sc) / 2 + STAGE_X * sc);
          const oy = Math.round((h - STAGE_H * sc) / 2 + STAGE_Y * sc);
          g.imageSmoothingEnabled = false;

          const sincePat = t - patRef.current;
          const it = into % (LOOP[scene.idle] || 32);
          Mascot.opts.outfits = false; // no seasonal hat here: the page should look the same all year
          Mascot.opts.aura = false; // his own glow is square rings made for a dark stage; the page glows instead (CSS, by data-mood)
          Mascot.opts.live = true;
          Mascot.Draw(g, ox, oy, sc, scene.mood, t, sincePat, sincePat < 2.6, scene.idle, it, "Pixel");
          Mascot.opts.live = false;
        };
        raf = requestAnimationFrame(frame);
      })
      .catch(() => {
        /* the still picture stays */
      });

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      watcher.disconnect();
    };
  }, [scenes]);

  const pat = () => {
    patRef.current = performance.now() / 1000;
  };

  return (
    <div className="clawd-stage">
      <div className="clawd-stage-plate">
        {!live && fallback}
        <canvas
          ref={canvasRef}
          className="clawd-stage-canvas"
          style={{ opacity: live ? 1 : 0 }}
          onClick={pat}
          role="img"
          aria-label="Clawd, a pixel crab, moving through his moods: working, needs you, finished, calm and asleep."
        />
      </div>
      {showLabel && live && (
        <p className="clawd-stage-label">
          <strong>{label}</strong>
          <span>. Click him for a pat.</span>
        </p>
      )}
    </div>
  );
}
