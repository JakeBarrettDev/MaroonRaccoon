/*
 * Clawd's drawing code, copied unchanged from Clawd Reminder 1.2.1
 * (dashboard/index.html, from "const MOODS" to the end of "const Mascot", app commit 22ed7e2).
 * MIT licence, Copyright (c) 2026 Maroon Raccoon. Clawd himself belongs to Anthropic; this is an unofficial fan project.
 *
 * Do not edit by hand. To update, copy the same block from the app again and keep the
 * wrapper lines at the top and bottom of this file.
 */
(function () {
const MOODS = ['Ambient', 'Working', 'Attention', 'Done', 'Happy', 'Sleepy', 'Offline'];
const IDLES = ['None', 'Stretch', 'Guitar', 'Coffee', 'Book', 'Laptop', 'March', 'Look', 'Dance', 'Game', 'Yawn',
  'Caught', 'Celebrate', 'Wave', 'Think', 'Plant', 'Juggle',
  'Yoyo', 'Bubbles', 'Balloon', 'Skip', 'Snack', 'Butterfly', 'Plane', 'Knit',
  'Duck', 'Fish', 'Telescope', 'Easel', 'Cube', 'Sweep', 'Boat',          // Pixel only, like everything below
  'Tap', 'Claw', 'Tilt', 'Sneeze', 'Nod',                                 // fidgets: a second or two, between things
  'Write', 'Globe', 'Gift',                                               // an entry for the Inkwell; a snow globe; a parcel he should not be shaking
  'Hourglass', 'Search', 'Ponder'];                                       // second takes on waiting, searching and thinking
const STYLES = ['Rounded', 'Pixel', 'Stitched', 'Outline', 'ThreeD', 'Blocky3D'];

// ====================================================================================
// The 3D styles. Blender renders every animation ahead of time as numbered pictures
// (avatar/make3d.cmd) and the bridge serves them; this plays them. Each picture is the same square,
// 280 design units across with the ground on his usual feet line, so frames swap without a jump.
// An animation is fetched when it first plays, starting from the frame on show; the last two stay in memory.
// ====================================================================================
const Sprites = (() => {
  const FPS = 24, KEEP = 2, AT_ONCE = 4;
  const CLIP = { Laptop: 'laptop', Book: 'book', Look: 'look', March: 'march', Juggle: 'juggle', Think: 'think', Dance: 'dance',
    Coffee: 'coffee', Guitar: 'guitar', Game: 'game', Plant: 'plant', Stretch: 'stretch', Yawn: 'yawn', Wave: 'wave',
    Celebrate: 'celebrate', Caught: 'caught' };
  const ONCE = new Set(['stretch', 'yawn', 'wave', 'celebrate', 'caught']);     // play through and hold the last frame
  const MOOD = { Working: 'think', Attention: 'attention', Done: 'done', Happy: 'happy', Sleepy: 'sleepy', Offline: 'offline' };
  const clips = new Map();
  let manifest = null, asked = 0, recent = [], last = null;

  const is3D = style => style === 'ThreeD' || style === 'Blocky3D';

  function fill(c, model, clip, n, from) {
    // Every frame once, in order from the one on show; a frame that failed to arrive gets one more try at the end.
    const todo = [];
    for (let i = 0; i < n; i++) todo.push([(from + i) % n, true]);
    const one = () => {
      if (c.dead || !todo.length) return;
      const [f, again] = todo.shift();
      fetch('/3d/' + model + '/' + clip + '_' + String(f).padStart(3, '0') + '.png?v=' + manifest.version)
        .then(r => r.ok ? r.blob() : Promise.reject())
        .then(b => createImageBitmap(b))
        .then(b => { if (c.dead) b.close(); else c.frames[f] = b; }, () => { if (again) todo.push([f, false]); })
        .then(one);
    };
    for (let i = 0; i < AT_ONCE; i++) one();
  }

  function drop(key) {
    const c = clips.get(key);
    c.dead = true;
    for (const b of c.frames) if (b && b !== last) b.close();
    clips.delete(key);
  }

  // Draws the frame for this moment. False until the pictures are there, and the drawn Clawd stands in.
  function draw(g, style, mood, idle, t, it) {
    if (!manifest) {
      if (Date.now() - asked > 3000) {
        asked = Date.now();
        fetch('/3d/manifest').then(r => r.json()).then(m => { if (m && m.models) manifest = m; }, () => {});
      }
      return false;
    }
    const model = style === 'Blocky3D' ? 'blocky' : 'cute', have = manifest.models[model];
    if (!have || !have.ambient) return false;
    let clip = CLIP[idle], local = true;
    if (!clip || !have[clip]) { clip = have[MOOD[mood]] ? MOOD[mood] : 'ambient'; local = false; }
    const n = have[clip];
    let f = Math.floor((local ? it : t) * FPS);
    f = ONCE.has(clip) ? Math.max(0, Math.min(n - 1, f)) : ((f % n) + n) % n;

    const key = model + '/' + clip;
    let c = clips.get(key);
    if (!c) { c = { frames: new Array(n), dead: false }; clips.set(key, c); fill(c, model, clip, n, f); }
    recent = recent.filter(k => k !== key);
    recent.push(key);
    while (recent.length > KEEP) drop(recent.shift());

    let img = null;
    for (let back = 0; back < n && !img; back++) img = c.frames[((f - back) % n + n) % n];    // not here yet: the nearest earlier one
    img = img || last;                                                                          // or the last picture shown
    if (!img) return false;
    last = img;
    g.imageSmoothingEnabled = true;
    g.drawImage(img, -20, -30, 280, 280);
    return true;
  }

  return { is3D, draw };
})();

const Mascot = (() => {
  const W = 240, H = 230;
  const P = 10;               // one "pixel" of the Pixel style, in design units
  const PI = Math.PI, RAD = PI / 180;
  const sin = Math.sin, abs = Math.abs;

  const BodyColor = [217, 119, 87], DarkColor = [184, 95, 67], EyeColor = [42, 29, 23], Glint = [255, 236, 220];
  const InkColor = [29, 42, 74], InkEdge = [58, 79, 134];       // the stain on the claw he writes with, and its paler rim
  const F_UI = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", sans-serif';
  const F_SYMBOL = '"Segoe UI Symbol", "Segoe UI", "Apple Symbols", "Noto Sans Symbols2", "Noto Sans Symbols", sans-serif';
  const F_MONO = 'Consolas, "Cascadia Mono", Menlo, "Roboto Mono", monospace';

  let style = 'Pixel';
  let wear = 0, wearClock = 0, wearNow = 0;       // how far on his headphones are, from 0 (off) to 1 (on)
  let sideNow = false;            // he is drawn turned to the side this frame
  let halfNow = false;            // or half-way there: the one held frame of a turn
  let drowsy = false;             // eyes half shut: the moment before a nap, and the moment after
  let reach = 0;                  // how much further out the Pixel arms are held, for a stretch
  let accent = [255, 255, 255];   // line color of the Outline style, set per frame
  let forcedGaze = NaN;           // an activity can point the eyes; NaN leaves them alone
  let forcedGazeY = 0;
  let eyeL = 89, eyeR = 151;      // eye centers; the side view moves them, set per frame
  let closedEye = -1;             // 0 or 1 closes that eye for a wink
  let hiddenEye = -1;
  let mirrored = false;           // walking to the right he is drawn turned over, and the light must not turn with him

  // Set by whoever draws him. celebrateKind: 0 two jumps, 1 a flip, 2 a handstand, 3 fireworks, 4 a party hat.
  // outfits: seasonal hats. plain: no glow behind him (the scene's outings). gdi: hard-edged blocks cover
  // exactly the device pixels GDI+ would fill, so the scene matches the Windows screensaver.
  // shade: the Pixel style drawn large (the scene's mid and close shots) gets a few tones of his own colour, lit from the upper left.
  // ink: the tip of his right claw is stained from typing and writing (it is on the left as he faces you).
  const opts = { celebrateKind: 0, outfits: true, decor: true, plain: false, gdi: false, aura: true, shade: false, ink: true, radio: false, live: false, relaxed: false };      // aura: his glow, and the sparkles when he has finished
  const CelebrateLengths = [2.2, 1.5, 2.8, 3.2, 3.2];
  function CelebrateLength() { return CelebrateLengths[opts.celebrateKind]; }

  // A colour is [r, g, b] or [r, g, b, a]; alpha is 0..255 and truncated like C#'s (int) cast.
  function css(c, a) {
    if (a === undefined) a = c.length > 3 ? c[3] : 255;
    a = Math.max(0, Math.min(255, Math.trunc(a)));
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a / 255) + ')';
  }
  function withAlpha(c, a) { return [c[0], c[1], c[2], Math.max(0, Math.min(255, Math.trunc(a)))]; }
  function Darker(c) { return [Math.trunc(c[0] * 0.8), Math.trunc(c[1] * 0.8), Math.trunc(c[2] * 0.8)]; }
  function Lighter(c) { return [Math.trunc(c[0] + (255 - c[0]) * 0.22), Math.trunc(c[1] + (255 - c[1]) * 0.22), Math.trunc(c[2] + (255 - c[2]) * 0.22)]; }

  // Math.Round in C# rounds halves to even.
  function round(v) {
    const r = Math.round(v);
    return (abs(v % 1) === 0.5 && r % 2 !== 0) ? r - 1 : r;
  }
  function Snap(v) { return round(v / P) * P; }

  function GlowColor(m) {
    switch (m) {
      case 'Working': return [255, 138, 61];
      case 'Attention': return [255, 210, 61];
      case 'Done':
      case 'Happy': return [76, 217, 123];
      default: return [190, 140, 110];
    }
  }

  function roundedPath(g, x, y, w, h, r) {
    r = Math.max(0.5, Math.min(r, Math.min(w, h) / 2));
    g.beginPath();
    g.arc(x + r, y + r, r, PI, 1.5 * PI);
    g.arc(x + w - r, y + r, r, 1.5 * PI, 2 * PI);
    g.arc(x + w - r, y + h - r, r, 0, 0.5 * PI);
    g.arc(x + r, y + h - r, r, 0.5 * PI, PI);
    g.closePath();
  }

  // A plain smooth rounded rectangle, whatever the art style.
  function Fill(g, c, x, y, w, h, r) {
    roundedPath(g, x, y, w, h, r);
    g.fillStyle = css(c);
    g.fill();
  }

  // A hard-edged rectangle. Its edges are rounded to whole device pixels so pixel art stays sharp at any scale.
  function Block(g, c, x, y, w, h) {
    g.fillStyle = css(c);
    const m = g.getTransform();
    if (m.b !== 0 || m.c !== 0) { g.fillRect(x, y, w, h); return; }
    let x0 = m.a * x + m.e, x1 = m.a * (x + w) + m.e, y0 = m.d * y + m.f, y1 = m.d * (y + h) + m.f;
    if (x1 < x0) { const s = x0; x0 = x1; x1 = s; }
    if (y1 < y0) { const s = y0; y0 = y1; y1 = s; }
    if (opts.gdi) {
      // Edges snap to a sixteenth of a pixel, then a device pixel is filled when its centre is inside the
      // rectangle; a sliver between centres is not drawn.
      const edge = v => Math.ceil(Math.floor(v * 16 + 0.5) / 16 - 0.5);
      x0 = edge(x0); y0 = edge(y0); x1 = edge(x1); y1 = edge(y1);
      if (x1 <= x0 || y1 <= y0) { g.setTransform(m); return; }
    } else {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      if (w > 0 && x1 === x0) x1 = x0 + 1;
      if (h > 0 && y1 === y0) y1 = y0 + 1;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.setTransform(m);
  }

  // One piece of the plush (a leg, an arm, the body), drawn the way the style wants.
  function Part(g, c, x, y, w, h, r) {
    if (style === 'Pixel') {
      Block(g, c, Snap(x), Snap(y), Math.max(P, Snap(w)), Math.max(P, Snap(h)));
      return;
    }
    if (style === 'Outline') {
      roundedPath(g, x, y, w, h, r);
      g.fillStyle = 'rgb(20,17,15)';      // opaque, so nothing shows through
      g.fill();
      g.strokeStyle = css(accent);
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.setLineDash([]);
      g.stroke();
      return;
    }
    Fill(g, c, x, y, w, h, r);
  }

  function Text(g, s, font, size, bold, c, cx, cy) {
    g.font = (bold ? 'bold ' : '') + size + 'px ' + font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = css(c);
    g.fillText(s, cx, cy);
  }

  function Line(g, c, width, x1, y1, x2, y2, cap) {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.strokeStyle = css(c);
    g.lineWidth = width;
    g.lineCap = cap || 'butt';
    g.setLineDash([]);
    g.stroke();
  }

  // GDI+ arcs: a bounding box, a start angle and a sweep, in degrees clockwise from the x axis.
  function arcPath(g, x, y, w, h, start, sweep) {
    g.beginPath();
    g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, start * RAD, (start + sweep) * RAD);
  }
  function Arc(g, c, width, x, y, w, h, start, sweep, cap) {
    arcPath(g, x, y, w, h, start, sweep);
    g.strokeStyle = css(c);
    g.lineWidth = width;
    g.lineCap = cap || 'butt';
    g.setLineDash([]);
    g.stroke();
  }
  function Ellipse(g, c, x, y, w, h) {
    if (w <= 0 || h <= 0) return;
    g.beginPath();
    g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 2 * PI);
    g.fillStyle = css(c);
    g.fill();
  }

  function Polygon(g, c, pts) {
    g.beginPath();
    pts.forEach((p, i) => { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
    g.closePath();
    g.fillStyle = css(c);
    g.fill();
  }
  function Bezier(g, c, width, x0, y0, x1, y1, x2, y2, x3, y3) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.bezierCurveTo(x1, y1, x2, y2, x3, y3);
    g.strokeStyle = css(c);
    g.lineWidth = width;
    g.lineCap = 'butt';
    g.setLineDash([]);
    g.stroke();
  }

  // A hollow square, for pixel bubbles and rings.
  function Ring(g, c, x, y, size, w) {
    Block(g, c, x, y, size, w); Block(g, c, x, y + size - w, size, w);
    Block(g, c, x, y + w, w, size - w * 2); Block(g, c, x + size - w, y + w, w, size - w * 2);
  }

  // Seasonal hats: a pilgrim's in the second half of November, a red one through December, a party hat for New Year.
  function HatOn() { return opts.outfits && Season.hat() !== ''; }

  // Where the butterfly is: coming in from the right, resting on his head, leaving to the left.
  function ButterflyAt(it) {
    const rest = HatOn() ? -4 : 34;       // on his head, or on his hat when he has one on
    if (it < 4.5) {
      const u = it / 4.5;
      return [240 - 120 * u + sin(it * 3) * 14 * (1 - u), rest * u + Math.cos(it * 4) * 10 * (1 - u)];
    }
    if (it < 10.5) return [120, rest];
    const v = Math.min(1.0, (it - 10.5) / 3.5);
    return [120 - 140 * v + sin(it * 3) * 12 * v, rest - (rest + 26) * v + Math.cos(it * 4) * 8 * v];
  }

  // Where the paper plane is: in his raised hand, or on one of its two laps overhead.
  function PlaneAt(it) {
    if (it < 1.0 || it > 8.6) return [222, 46];
    const a = (it - 1.0) / 7.6 * PI * 4;
    return [120 + 100 * Math.cos(a), 6 - 28 * sin(a)];
  }

  // A striped party hat with a pompom.
  function PartyHat(g, pixel, headY) {
    const pink = [255, 120, 150], gold = [255, 210, 61], white = [255, 255, 255];
    if (pixel) {
      Block(g, pink, 90, headY - 10, 60, 10); Block(g, gold, 100, headY - 20, 40, 10);
      Block(g, pink, 110, headY - 30, 20, 10); Block(g, white, 115, headY - 40, 10, 10);
    } else {
      Polygon(g, pink, [[120, headY - 46], [94, headY + 3], [146, headY + 3]]);
      Line(g, gold, 5, 104, headY - 12, 136, headY - 12); Line(g, gold, 5, 111, headY - 28, 129, headY - 28);
      Ellipse(g, white, 113, headY - 54, 14, 14);
    }
  }

  // A soft red hat with a white band, its end flopped over to one side under the weight of the bobble.
  function SantaHat(g, pixel, headY) {
    const red = [204, 48, 54], deep = [164, 34, 44], white = [246, 244, 240];
    if (pixel) {
      Block(g, red, 100, headY - 40, 50, 10); Block(g, red, 90, headY - 30, 80, 10); Block(g, red, 80, headY - 20, 90, 10);
      Block(g, deep, 150, headY - 30, 20, 10); Block(g, deep, 140, headY - 20, 30, 10);
      Block(g, white, 170, headY - 30, 20, 20);
      Block(g, white, 70, headY - 10, 100, 10);
    } else {
      Polygon(g, red, [[78, headY - 2], [90, headY - 28], [108, headY - 43], [132, headY - 47], [158, headY - 38], [182, headY - 16], [172, headY - 9], [162, headY - 2]]);
      Ellipse(g, white, 168, headY - 21, 20, 20);
      Fill(g, white, 70, headY - 10, 100, 15, 7);
    }
  }

  // How a celebration moves the whole figure. Returns how far he is off the ground, and the stretch.
  function CelebrateMove(g, it, pixel) {
    const kind = opts.celebrateKind;
    if (kind === 1) {             // a flip: up, once round, and down
      const u = Math.min(1.0, it / 1.3);
      const up = -sin(PI * u) * 34;
      g.translate(120, 110 + up);
      g.rotate(360 * u * u * (3 - 2 * u) * RAD);
      g.translate(-120, -(110 + up));
      return [up, 1];
    }
    if (kind === 2) {             // a handstand: over, hold with the legs kicking, and back
      const over = Math.min(1.0, it / 0.5) - Math.max(0.0, Math.min(1.0, (it - 2.2) / 0.5));
      g.translate(120, 110);
      g.rotate(180 * over * over * (3 - 2 * over) * RAD);
      g.translate(-120, -110);
      return [0, 1];
    }
    if (kind >= 3) {              // fireworks or the party hat: a happy bounce while they go
      const hop = abs(sin(it * PI / 0.8));
      return [pixel ? (hop > 0.6 ? -10 : 0) : -hop * 6, 1];
    }
    const jump = abs(sin(it * PI / 0.55));
    return [pixel ? (jump > 0.5 ? -10 : 0) : -jump * 12, 1 + 0.05 * jump];
  }

  // What goes with a celebration: confetti, fireworks, or a party hat. headY is the top of his head.
  function CelebrateExtras(g, it, pixel, headY) {
    const colors = [[255, 210, 61], [76, 217, 123], [110, 170, 255], [255, 120, 150]];
    const kind = opts.celebrateKind;
    if (kind === 1 || kind === 2) return;       // he is the show
    if (kind === 3) {
      // Three bursts, one after another, each opening out and falling a little as it fades.
      const bx = [40, 200, 120], by = [30, 22, 16];
      for (let b = 0; b < 3; b++) {
        const p = (it - 0.15 - b * 0.75) / 1.3;
        if (p < 0 || p > 1) continue;
        const r = 50 * (1 - (1 - p) * (1 - p));
        if (p < 0.18) {           // the flash as it opens
          const flash = [255, 250, 220, 230];
          if (pixel) Block(g, flash, Snap(bx[b]) - 10, Snap(by[b]) - 10, 20, 20);
          else Ellipse(g, flash, bx[b] - 9, by[b] - 9, 18, 18);
        }
        for (let k = 0; k < 12; k++) {
          const a = k * PI / 6;
          const x = bx[b] + Math.cos(a) * r, y = by[b] + sin(a) * r + 12 * p * p;
          const c = withAlpha(colors[(b + k % 2) % 4], 255 * (1 - p));
          if (pixel) Block(g, c, Snap(x) - 5, Snap(y) - 5, 10, 10);
          else Ellipse(g, c, x - 4.5, y - 4.5, 9, 9);
        }
      }
      return;
    }
    if (kind === 4) PartyHat(g, pixel, headY);
    // Confetti falling past.
    const alpha = Math.trunc(255 * Math.min(1.0, (CelebrateLength() - it) / 0.5));
    for (let i = 0; i < 16; i++) {
      const cx = 14 + (i * 53) % 212, cy = -26 + it * (62 + (i * 7) % 30) + (i * 29) % 50;
      if (cy > 180 || alpha <= 0) continue;
      const c = withAlpha(colors[i % 4], alpha);
      if (pixel) Block(g, c, Snap(cx), Snap(cy), 10, 10);
      else { g.fillStyle = css(c); g.fillRect(cx, cy, 6, 6); }
    }
  }

  // While the radio is on (opts.radio) he wears headphones where a hat would go: a band over his head and a cup
  // each side, with a cushion the colour of the page's accent.
  function DrawHeadphones(g, pixel, headY) {
    const shell = [52, 56, 70], pad = [236, 228, 216];
    if (sideNow) {
      // Turned to the side: the band over the narrower head, the far cup a sliver, the near one on the side of his head.
      if (pixel) {
        Block(g, shell, 90, headY - 10, 130, 10);
        Block(g, shell, 80, headY, 10, 60);
        Block(g, shell, 200, headY + 20, 20, 40); Block(g, pad, 205, headY + 35, 10, 10);
      } else {
        Arc(g, shell, 9, 68, headY - 14, 152, 110, 190, 160, 'round');
        Fill(g, shell, 60, headY + 30, 16, 46, 7);
        Fill(g, shell, 194, headY + 26, 26, 50, 10); Ellipse(g, pad, 202, headY + 44, 10, 14);
      }
      return;
    }
    if (halfNow && pixel) {
      // Half-turned: between the two.
      Block(g, shell, 60, headY - 10, 150, 10);
      Block(g, shell, 50, headY, 10, 60);
      Block(g, shell, 190, headY + 20, 20, 40); Block(g, pad, 195, headY + 35, 10, 10);
      return;
    }
    if (pixel) {
      Block(g, shell, 40, headY - 10, 160, 10);
      Block(g, shell, 30, headY, 10, 20); Block(g, shell, 200, headY, 10, 20);
      Block(g, shell, 20, headY + 20, 20, 40); Block(g, shell, 200, headY + 20, 20, 40);
      Block(g, pad, 20, headY + 30, 10, 20); Block(g, pad, 210, headY + 30, 10, 20);
    } else {
      Arc(g, shell, 9, 30, headY - 14, 180, 110, 190, 160, 'round');
      Fill(g, shell, 18, headY + 30, 24, 46, 9); Fill(g, shell, 198, headY + 30, 24, 46, 9);
      Fill(g, pad, 20, headY + 38, 8, 30, 4); Fill(g, pad, 212, headY + 38, 8, 30, 4);
    }
  }

  // His boombox, on the ground beside him, with a note or two rising from it in time.
  function DrawBoombox(g, pixel, t) {
    const shell = [52, 56, 70], cone = [22, 24, 30], trim = [236, 228, 216], note = [217, 119, 87];
    if (pixel) {
      Block(g, shell, 210, 140, 30, 10);
      Block(g, shell, 190, 150, 70, 40);
      Block(g, cone, 200, 160, 20, 20); Block(g, cone, 230, 160, 20, 20);
      Block(g, trim, 220, 160, 10, 10);
    } else {
      Fill(g, shell, 204, 138, 34, 16, 6); Fill(g, shell, 190, 150, 62, 40, 7);
      Ellipse(g, cone, 196, 158, 22, 22); Ellipse(g, cone, 226, 160, 18, 18);
      Fill(g, trim, 218, 154, 12, 4, 2);
    }
    for (let i = 0; i < 2; i++) {
      const u = (t * 0.45 + i * 0.5) % 1;
      const nx = 222 + i * 12 + Math.sin(u * 6.28 + i) * 5, ny = 132 - u * 70;
      const c = [note[0], note[1], note[2], Math.round(255 * (1 - u))];
      if (pixel) { Block(g, c, Snap(nx), Snap(ny), 10, 10); Block(g, c, Snap(nx) + 10, Snap(ny) - 20, 5, 30); }
      else { Ellipse(g, c, nx, ny, 11, 9); Fill(g, c, nx + 8, ny - 20, 3, 25, 1); }
    }
  }

  // What is on his head: the headphones, or the hat for the time of year.
  function DrawOutfit(g, pixel, headY) {
    if (wearNow > 0) {            // on their way on or off they are held above his head, coming down or going up
      const up = (1 - wearNow) * 40;
      DrawHeadphones(g, pixel, headY - (pixel ? Snap(up) : up));
      return;
    }
    if (!HatOn()) return;
    const hat = Season.hat();
    g.save();
    g.translate(sideNow ? (pixel ? 30 : 26) : (halfNow ? 10 : 0), 0);         // turned, his head is narrower and further over
    if (hat === 'santa') SantaHat(g, pixel, headY);
    else if (hat === 'party') PartyHat(g, pixel, headY);
    else PilgrimHat(g, pixel, headY);
    g.restore();
  }

  function PilgrimHat(g, pixel, headY) {
    const felt = [34, 30, 30], band = [96, 72, 50], gold = [232, 190, 80];
    if (pixel) {
      Block(g, felt, 90, headY - 40, 60, 30); Block(g, band, 90, headY - 20, 60, 10);
      Block(g, gold, 110, headY - 20, 20, 10); Block(g, felt, 70, headY - 10, 100, 10);
    } else {
      Fill(g, felt, 92, headY - 42, 56, 40, 6); Fill(g, band, 92, headY - 18, 56, 9, 0);
      Fill(g, gold, 111, headY - 21, 18, 14, 2); Fill(g, felt, 115, headY - 17, 10, 6, 1);
      Fill(g, felt, 68, headY - 6, 104, 9, 4);
    }
  }

  function Sparkle(g, cx, cy, size, alpha) {
    const c = [255, 244, 200, Math.trunc(alpha)];
    if (style === 'Pixel') {
      if (size < 7) { Block(g, c, cx - 3, cy - 3, 6, 6); return; }
      Block(g, c, cx - 3, cy - 9, 6, 18);
      Block(g, c, cx - 9, cy - 3, 18, 6);
      return;
    }
    if (size < 0.5) return;
    const n = size * 0.28;
    const pts = [[cx, cy - size], [cx + n, cy - n], [cx + size, cy], [cx + n, cy + n],
      [cx, cy + size], [cx - n, cy + n], [cx - size, cy], [cx - n, cy - n]];
    g.beginPath();
    pts.forEach((p, i) => { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
    g.closePath();
    g.fillStyle = css(c);
    g.fill();
  }

  const PixelLegX = [40, 80, 130, 170];
  const HeartRows = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];

  // The ink on his writing claw, Pixel style: x, y is the top left of the two rows at the claw's tip. Small, in the
  // scene, it is one dark pixel under a paler one; drawn large there, a corner of three with the paler one inside.
  // On the dashboard's dark page the paler blue is the one at the very edge, so the tip does not seem bitten off.
  function Stain(g, x, y) {
    if (!opts.ink) return;
    if (opts.shade) { Block(g, InkColor, x, y, 10, 20); Block(g, InkColor, x + 10, y + 10, 10, 10); Block(g, InkEdge, x + 10, y, 10, 10); }
    else if (opts.gdi) { Block(g, InkColor, x, y + 10, 10, 10); Block(g, InkEdge, x, y, 10, 10); }
    else { Block(g, InkEdge, x, y, 10, 20); Block(g, InkColor, x + 10, y + 10, 10, 10); }
  }

  // The same in the smooth styles: a small smudge inside the tip, darker at its middle, his own colour left all round it.
  function Smudge(g, x, y, w, h) {
    if (!opts.ink) return;
    Fill(g, InkEdge, x, y, w, h, Math.min(w, h) / 2);
    if (style !== 'Outline') Fill(g, InkColor, x + 2, y + 3, w - 4, h - 5, Math.min(w, h) / 2);
  }

  function Sipping(it) { return it % 6.0 > 4.2; }
  function SideView(idle, it) { return (idle === 'Laptop' && it > 1.0 && it < 14.4) || idle === 'Easel' || idle === 'Sweep'; }
  // Fidgets are small things done where he stands. They are not a change of activity: no settle before or after.
  function Fidget(idle) { return idle === 'Tap' || idle === 'Claw' || idle === 'Tilt' || idle === 'Sneeze' || idle === 'Nod'; }
  // Typing has two breaks in each round of it: hands off the keys and eyes up, thinking; and a quick run of keys, pleased.
  function TypingPause(it) { return it > 7.0 && it < 8.3; }
  function TypingFast(it) { return it > 10.5 && it < 11.7; }
  // In the evening the cup is tea. Only for the Clawd whose screen this is; the scenes keep their coffee.
  function TeaTime() { const h = new Date().getHours(); return opts.live && (h >= 17 || h < 4); }

  // Between one thing and the next. Pixel style only, and only for the Clawd whose screen this is (opts.live): the
  // scenes and the record covers pass their own times and are drawn exactly as asked.
  // Each step is a pose held for a few frames, in whole pixels; nothing here is tweened.
  //   The settle: on any change of activity he stands plain for a moment, a pixel lower on bent legs, so that
  //     whatever the new activity holds arrives a frame late.
  //   The fetch: a cup or a book is reached for before it is in his claw, and put down the same way after.
  //     Thinking, the arm is half-way to his chin first, and half-way down after. The laptop comes out from behind
  //     him in two poses: a claw gone behind his back, then the laptop, shut, at his side.
  //   The half-turn: turning to the side or back, the body narrows in two steps.
  //   Drowsy: eyes half shut as he nods off, and again as he wakes.
  // Nothing urgent waits for any of it. Being needed, a session finishing, being caught, celebrating, a pat, the
  // bridge going away: each cuts straight in, and cancels whatever was part-way.
  const DIP = 0.13, FETCH = 0.14, STEP = 0.12, LIDS = 0.26;        // seconds each pose is held
  const tr = { idle: 'None', mood: '', from: 'None', at: -1e9, side: false, sideAt: -1e9, mirror: false, turnMirror: false,
    moodFrom: '', moodAt: -1e9, seen: -1e9, relaxed: false, relaxAt: -1e9 };
  // Things held in the right claw are reached for with that arm a pixel out and down; things held in both are met by
  // both claws coming together in front of him, empty, the frame before.
  function FetchRight(a) { return a === 'Coffee' || a === 'Book' || a === 'Duck' || a === 'Fish' || a === 'Telescope' || a === 'Search' || a === 'Hourglass'; }
  function FetchBoth(a) { return a === 'Cube' || a === 'Boat' || a === 'Knit' || a === 'Write' || a === 'Globe' || a === 'Gift'; }
  function FetchOut(a) { return FetchRight(a) || FetchBoth(a) || a === 'Think' ? FETCH : 0; }
  function FetchIn(a, it) { return a === 'Laptop' ? (it < 1.0 ? 2 * STEP : 0) : FetchOut(a); }      // no laptop to get out when he goes straight back to typing
  function Between(idle, mood, it) {
    const clock = performance.now() / 1000;
    const wantSide = SideView(idle, it) || idle === 'March';
    const calm = clock - tr.seen < 0.5 && idle !== 'Caught' && idle !== 'Celebrate' &&
      (mood === 'Ambient' || mood === 'Working' || mood === 'Sleepy' || (mood === 'Done' && tr.mood === 'Done'));
    const key = Fidget(idle) ? 'None' : idle;
    const changed = key !== tr.idle;
    tr.relaxAt = !calm ? -1e9 : (opts.relaxed !== tr.relaxed ? clock : tr.relaxAt);       // the pleased eyes open again through half-shut lids
    tr.relaxed = opts.relaxed;
    if (!calm) tr.at = tr.sideAt = tr.moodAt = -1e9;
    else {
      if (changed) { tr.from = tr.idle; tr.at = clock; }
      if (mood !== tr.mood) { tr.moodFrom = tr.mood; tr.moodAt = clock; }
      // A turn that comes with a change of activity waits for the old thing to be put down, and shares the settle.
      if (wantSide !== tr.side) { tr.sideAt = changed ? clock + FetchOut(tr.from) : clock; tr.turnMirror = tr.mirror; }
    }
    tr.idle = key; tr.mood = mood; tr.side = wantSide; tr.seen = clock;
    const a = clock - tr.at, out = FetchOut(tr.from), turn = clock - tr.sideAt;
    const b = { idle, dip: 0, fetch: '', step: 0, half: turn >= 0 && turn < DIP, side: false, mirror: false, drowsy: false };
    if (a < out) { b.idle = 'None'; b.fetch = tr.from; }                         // putting the old thing down
    else if (a < out + DIP) { b.idle = 'None'; b.dip = P; }                      // the settle
    else if (a < out + DIP + FetchIn(idle, it)) { b.idle = 'None'; b.fetch = idle; b.step = a < out + DIP + STEP ? 0 : 1; }      // reaching for the new one
    if (b.half) { b.idle = 'None'; b.mirror = tr.turnMirror; }
    b.side = b.dip > 0 && wantSide && !b.half;                                   // side view to side view: he stays turned
    b.drowsy = (clock - tr.moodAt < LIDS && ((mood === 'Sleepy' && tr.moodFrom === 'Ambient') || (mood !== 'Sleepy' && tr.moodFrom === 'Sleepy'))) ||
      (mood === 'Done' && clock - tr.relaxAt < LIDS);
    return b;
  }

  // t: seconds since start, drives every animation. sincePat: seconds since the last pat, for the squish and the heart.
  function Draw(g, ox, oy, scale, mood, t, sincePat, heart, idle, it, artStyle) {
    style = artStyle || 'Pixel';
    reach = 0;
    // Headphones go on and come off over most of a second, not all at once. (A record cover has them simply on.)
    if (opts.cover) wearNow = 1;
    else {
      const clock = performance.now() / 1000, step = Math.min(0.1, Math.max(0, clock - wearClock));
      wearClock = clock;
      wear = Math.max(0, Math.min(1, wear + (opts.radio ? step : -step) / 0.9));
      wearNow = wear;
    }
    g.save();
    const pixel = style === 'Pixel';
    g.imageSmoothingEnabled = !pixel;
    g.translate(ox, oy);
    g.scale(scale, scale);

    const grey = mood === 'Offline';
    const body = grey ? [124, 116, 110] : BodyColor;
    const dark = grey ? [98, 92, 87] : DarkColor;
    const shade = pixel && opts.shade, hi = Lighter(body), deep = Darker(dark);
    mirrored = false;
    if (grey) accent = [140, 132, 126];
    else if (mood === 'Ambient' || mood === 'Sleepy') accent = [255, 170, 110];
    else accent = GlowColor(mood);

    // Glow behind the plush.
    let pulse;
    switch (mood) {
      case 'Working': pulse = 0.65 + 0.35 * sin(t * 4); break;
      case 'Attention': pulse = sin(t * 7) > 0 ? 1.0 : 0.45; break;
      case 'Done': pulse = 0.7 + 0.3 * sin(t * 1.5); break;
      case 'Happy': pulse = 1.0; break;
      case 'Sleepy': pulse = 0.18; break;
      case 'Offline': pulse = 0; break;
      default: pulse = 0.32 + 0.14 * sin(t * 0.7); break;
    }
    if (pulse > 0 && !opts.plain && opts.aura) {
      const gc = GlowColor(mood);
      if (pixel) {
        for (let i = 3; i >= 1; i--)
          Block(g, withAlpha(gc, 28 * pulse), 40 - i * 12, 80 - i * 12, 160 + i * 24, 140 + i * 24);
      } else {
        // A path gradient over the ellipse (2, 28, 236, 200): full at the centre, clear at the rim.
        g.save();
        g.translate(120, 128);
        g.scale(118, 100);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        gr.addColorStop(0, css(gc, 205 * pulse));
        gr.addColorStop(1, css(gc, 0));
        g.fillStyle = gr;
        g.beginPath();
        g.arc(0, 0, 1, 0, 2 * PI);
        g.fill();
        g.restore();
      }
    }

    g.translate(0, 30);     // headroom for the marks above the head

    // Squish when patted, pivoting on the feet.
    if (sincePat < 0.28) {
      const k = 1 - 0.09 * sin(PI * sincePat / 0.28);
      g.translate(120, 188);
      g.scale(1 + (1 - k) * 0.6, k);
      g.translate(-120, -188);
    }

    // Body motion: breathing, or a hop when it wants attention.
    let dy;
    if (mood === 'Attention') dy = -abs(sin(t * 6)) * 7;
    else if (mood === 'Sleepy') dy = sin(t * 0.9) * 2;
    else if (mood === 'Working') dy = sin(t * 5) * 1;
    else if (mood === 'Offline') dy = 0;
    else dy = sin(t * 1.6) * 1.5;
    if (pixel) dy = Snap(dy);       // pixel art moves a whole pixel or not at all

    // The 3D styles are a rendered picture of the whole figure; only the marks are drawn here.
    g.save();               // upright: a celebration can turn him over, and the marks stay as they are
    if (Sprites.is3D(style) && idle === 'Celebrate') CelebrateMove(g, it, false);
    if (Sprites.is3D(style) && Sprites.draw(g, style, mood, idle, t, it)) {
      if (!(idle === 'Celebrate' && opts.celebrateKind === 4)) DrawOutfit(g, false, 50);
      g.restore();
      if (idle === 'Celebrate') CelebrateExtras(g, it, false, 50);
      if (idle === 'Guitar' || idle === 'Dance') {
        for (let i = 0; i < 3; i++) {
          const ph = (it * 0.45 + i / 3.0) % 1.0;
          Text(g, i % 2 === 0 ? '\u266A\uFE0E' : '\u266B\uFE0E', F_SYMBOL, 22, false, [255, 224, 150, Math.trunc(sin(PI * ph) * 230)],
            196 + ph * 26 + sin(ph * 9) * 5, 44 - ph * 56);
        }
      }
      Marks(g, mood, t, 0, false, heart, sincePat);
      g.restore();
      return;
    }

    // A change of activity or a turn in progress: see Between. From here on 'idle' is the pose this frame shows.
    let dip = 0, fetch = '', step = 0, plainSide = false, turnMirror = false;
    halfNow = false; drowsy = false;
    if (opts.live && pixel) {
      const b = Between(idle, mood, it);
      idle = b.idle; dip = b.dip; fetch = b.fetch; step = b.step; halfNow = b.half; plainSide = b.side; turnMirror = b.mirror; drowsy = b.drowsy;
    }

    // An activity borrows the eyes, arms and legs without changing the mood's glow or marks.
    // Finished a while ago (opts.relaxed): the green glow and the sparkles still say so, and his face goes back to plain.
    const relaxed = mood === 'Done' && opts.relaxed;
    let eyeMood = relaxed ? 'Ambient' : mood, armMood = mood;
    let hideLeft = false, hideRight = false;
    let swing = 0, lean = 0, stretch = 1;
    let upLeft = false, upRight = false;
    let halfLeft = false, halfRight = false;      // Pixel: an arm one pixel up, the frame between down and up
    let tilt = 0;           // Pixel: his head a pixel to one side
    forcedGaze = NaN;
    forcedGazeY = 0;
    if (idle === 'Guitar') {
      eyeMood = 'Done'; hideLeft = true; hideRight = true;
      if (pixel) dy = sin(it * 3) > 0.6 ? -10 : 0; else dy += sin(it * 6) * 1.5;
    } else if (idle === 'Book') {
      // Glasses on, eyes resting down and to the side on the book, with the odd glance up at you.
      eyeMood = 'Ambient';
      hideRight = true;
      const glance = it % 11.0 > 9.8;
      forcedGaze = glance ? 0 : 5;
      forcedGazeY = glance ? 0 : 5;
      if (it % 21.0 > 13.4 && it % 21.0 < 14.2) eyeMood = 'Done';        // a good line
    } else if (idle === 'Coffee') { eyeMood = Sipping(it) ? 'Done' : 'Ambient'; hideRight = true; }
    else if (idle === 'Stretch') { eyeMood = 'Sleepy'; armMood = 'Happy'; if (!pixel) dy -= 3; }
    else if (idle === 'Laptop') {
      // Typing is a three-quarter side view, facing a laptop on the left.
      // It opens by lifting the laptop out overhead, and turns back to the front at the end.
      if (SideView(idle, it)) {
        eyeMood = 'Working'; hideLeft = true; hideRight = true;
        if (TypingPause(it)) { eyeMood = 'Ambient'; forcedGaze = 0; forcedGazeY = -6; }
        else if (TypingFast(it)) eyeMood = 'Done';
      }
      else if (it <= 1.0) hideLeft = true;
    } else if (idle === 'March') {
      // A walk in three-quarter view: both eyes showing, legs stepping in pairs, the near arm swinging,
      // a small bob on each step. He walks one way, turns, and walks back.
      eyeMood = 'Ambient';
      hideLeft = true; hideRight = true;
      swing = sin(it * 8);
      const goingRight = it > 4.5;
      const along = goingRight ? (it - 4.5) / 4.5 : it / 4.5;        // 0 to 1 along this leg of the walk
      let dx = (goingRight ? -1 : 1) * (10 - along * 20);
      dy = -abs(swing) * 3;
      if (pixel) { dx = Snap(dx); dy = abs(swing) > 0.7 ? -10 : 0; }
      g.translate(dx, 0);
      if (goingRight) { g.translate(300, 0); g.scale(-1, 1); mirrored = true; }       // mirror about his middle
    } else if (idle === 'Look') { eyeMood = 'Ambient'; forcedGaze = it % 2.6 < 1.3 ? -8 : 8; }
    else if (idle === 'Dance') {
      // Held poses that snap on the beat, squashing wide then stretching tall.
      eyeMood = 'Done';
      const beatUp = sin(it * 7) > 0;
      upLeft = beatUp; upRight = !beatUp;
      dy = pixel ? (beatUp ? -10 : 0) : (beatUp ? -5 : 0);
      lean = beatUp ? 4 : -4;
      stretch = beatUp ? 1.05 : 0.96;
    } else if (idle === 'Game') { eyeMood = it % 8 > 6.8 ? 'Done' : 'Working'; hideLeft = true; hideRight = true; }
    else if (idle === 'Yawn') {
      // A yawn is a long stretch, since he has no mouth to open: eyes shut, both arms up, then right out at the
      // top of it, a little taller and leaning back, and down again.
      const k = sin(Math.min(1.0, it / 3.2) * PI);
      if (k > 0.2) eyeMood = 'Sleepy';
      upLeft = upRight = k > 0.3;
      if (pixel) reach = k > 0.75 ? P : 0;
      else { stretch = 1 + 0.07 * k; lean = -3 * k; }
    }
    else if (idle === 'Celebrate') {
      // Both arms up, and one of five ways of celebrating.
      eyeMood = 'Done'; upLeft = true; upRight = true;
      [dy, stretch] = CelebrateMove(g, it, pixel);
    } else if (idle === 'Wave') { eyeMood = 'Ambient'; forcedGaze = 0; armMood = 'Attention'; }
    else if (idle === 'Think') {
      // Eyes up and to the side, a hand at the chin, until the idea lands.
      const idea = it > 6.2;
      eyeMood = idea ? 'Done' : 'Ambient';
      forcedGaze = 6; forcedGazeY = -6;
      hideRight = true;
      if (idea && it < 6.5) dy = pixel ? -10 : -6;
    } else if (idle === 'Plant') { eyeMood = it > 14 ? 'Done' : 'Ambient'; forcedGaze = 7; hideRight = true; }
    else if (idle === 'Juggle') {
      eyeMood = 'Ambient';
      forcedGaze = sin(it * 5.6) * 6; forcedGazeY = -6;
      const toss = sin(it * 5.6) > 0;
      upLeft = toss; upRight = !toss;
    } else if (idle === 'Caught') {
      // Frozen, wide-eyed, hands behind the back.
      eyeMood = 'Attention'; hideLeft = true; hideRight = true;
      dy = it < 0.18 ? (pixel ? -10 : -8) : 0;
    } else if (idle === 'Yoyo') { eyeMood = 'Ambient'; forcedGaze = 6; forcedGazeY = 5; }
    else if (idle === 'Bubbles') {
      // The wand at his mouth, eyes following the bubbles up, pleased when one pops.
      eyeMood = it % 3.5 > 2.9 ? 'Done' : 'Ambient';
      forcedGaze = 6; forcedGazeY = -6;
      hideRight = true;
    } else if (idle === 'Balloon') {
      eyeMood = 'Ambient'; upRight = true;
      const up = it % 6 > 4;
      forcedGaze = up ? 6 : 0; forcedGazeY = up ? -6 : 0;
      lean = sin(it * 1.3) * 2;
    } else if (idle === 'Skip') {
      // A skipping rope, once round a second, with a hop as it passes under.
      eyeMood = 'Done';
      const p = it % 1.0;
      if (p > 0.42 && p < 0.7) dy = pixel ? -10 : -9;
    } else if (idle === 'Snack') {
      // A biscuit: a look, a bite, a happy chew, three times over.
      const c = it % 3.0;
      eyeMood = (c > 1.7 || it > 7.7) ? 'Done' : 'Ambient';
      if (it < 7.7 && c <= 1.2) { forcedGaze = 6; forcedGazeY = 0; }
      hideRight = it < 7.7;
    } else if (idle === 'Butterfly') {
      // It flutters in, rests on his head while he holds very still, and goes on its way.
      const landed = it > 4.5 && it < 10.5;
      const b = ButterflyAt(it);
      eyeMood = it >= 10.5 && it < 12.5 ? 'Done' : 'Ambient';
      forcedGaze = landed ? 0 : (b[0] > 140 ? 7 : (b[0] < 100 ? -7 : 0));
      forcedGazeY = -6;
      if (landed) dy = 0;
    } else if (idle === 'Plane') {
      // A paper plane: thrown, twice round overhead, and caught again.
      const flying = it >= 1.0 && it <= 8.6;
      eyeMood = it > 8.6 ? 'Done' : 'Ambient';
      upRight = !flying;
      if (flying) { const pl = PlaneAt(it); forcedGaze = pl[0] > 150 ? 7 : (pl[0] < 90 ? -7 : 0); forcedGazeY = -6; }
    } else if (idle === 'Knit') {
      eyeMood = it % 9 > 8 ? 'Done' : 'Ambient';
      forcedGaze = 5; forcedGazeY = 5;
      hideLeft = true; hideRight = true;
    } else if (idle === 'Tap') {
      // Waiting on nothing in particular: a foot going, eyes off to one side.
      eyeMood = 'Ambient'; forcedGaze = it < 1.7 ? -6 : 0;
    } else if (idle === 'Claw') {
      // His inky claw, held up and looked over.
      const part = it < 0.12 || it > 2.46;                // on its way up, and on its way down
      eyeMood = 'Ambient'; upLeft = !part; halfLeft = part; forcedGaze = -6; forcedGazeY = it > 0.5 && it < 2.0 ? -6 : 0;
    } else if (idle === 'Tilt') {
      // Head to one side, eyes up at nothing much; then the other side.
      const to = it < 0.12 || it > 2.08 ? 0 : (it < 1.04 ? 1 : (it < 1.18 ? 0 : -1));        // upright for a frame at each end and in the middle
      eyeMood = 'Ambient'; forcedGaze = it < 1.1 ? 6 : -6; forcedGazeY = -6;
      if (pixel) tilt = to * P; else lean = to * 3;
    } else if (idle === 'Sneeze') {
      // It builds (eyes wide, claws coming up), goes off (a pixel down, eyes shut), and he looks to see who noticed.
      if (it < 0.7) {
        eyeMood = 'Attention';
        if (it > 0.47) { upLeft = upRight = true; dy = pixel ? -10 : -5; }
        else if (it > 0.35) halfLeft = halfRight = true;
      }
      else if (it < 1.0) { eyeMood = 'Sleepy'; dip = P; }
      else if (it < 1.14) eyeMood = 'Sleepy';            // up again, eyes still shut
      else { eyeMood = 'Ambient'; forcedGaze = it < 1.6 ? -6 : 6; }
    } else if (idle === 'Nod') {
      // Nearly asleep on his feet: lids half down, sinking a pixel; then a start, and a look to see if anyone saw.
      eyeMood = 'Ambient';
      if (it < 1.6) { if (pixel) drowsy = true; else eyeMood = 'Sleepy'; if (it > 0.8) dip = P; }
      else if (it < 1.9) { eyeMood = 'Attention'; dy = pixel ? -10 : -6; }
      else forcedGaze = it < 2.4 ? -6 : 6;
    } else if (idle === 'Hourglass') {
      // A long command: he has stopped pacing and watches the sand, with a look up at you now and then.
      const up = it % 9 > 7.6;
      eyeMood = 'Ambient'; forcedGaze = up ? 0 : 6; forcedGazeY = up ? 0 : 5;
    } else if (idle === 'Search') {
      // A magnifying glass at one eye; the other looks about.
      eyeMood = 'Ambient'; forcedGaze = it % 2.6 < 1.3 ? -8 : 0; hideRight = true;
    } else if (idle === 'Duck') {
      // Explaining it to a rubber duck: a look at the duck, a look away to think, a claw going as he talks, until it comes to him.
      const got = it > 11;
      eyeMood = got ? 'Done' : 'Ambient';
      if (!got) {
        forcedGaze = 6; forcedGazeY = it % 3.4 > 2.4 ? -6 : 5;
        if (it > 1) { const w = sin(it * 5); upLeft = w > 0.3; halfLeft = !upLeft && w > -0.1; }
      }
      else if (it < 12.2) { upLeft = upRight = true; if (it < 11.3) dy = pixel ? -10 : -6; }
    } else if (idle === 'Fish') {
      // A line over the edge. A long wait, a bite, and something on the end of it.
      const bite = it > 15 && it < 16.6, landed = it >= 16.6;          // the last fifth of a second of the bite is the pull
      eyeMood = landed ? 'Done' : (bite ? 'Attention' : 'Ambient');
      if (!bite && !landed) { forcedGaze = 6; forcedGazeY = 5; }
      upRight = landed; halfRight = it >= 16.4 && !landed;
    } else if (idle === 'Telescope') {
      // Night only. One eye at the glass, the other shut, until something crosses the sky.
      const seen = it > 12;
      eyeMood = seen ? (it < 13.2 ? 'Attention' : 'Done') : 'Ambient';
      forcedGaze = 6; forcedGazeY = -6; hideRight = true;
      if (seen && it < 12.3) dy = pixel ? -10 : -6;
    } else if (idle === 'Easel') {
      // Painting, turned to the easel: a look at the canvas, a look up at what he is painting, and a step back at the end.
      const back = it > 18;
      eyeMood = back ? 'Done' : 'Ambient'; hideLeft = true; hideRight = true;
      if (!back) { forcedGaze = -6; forcedGazeY = it % 4 > 3.2 ? -6 : 0; }
    } else if (idle === 'Cube') {
      const solved = it > 11;
      eyeMood = solved ? 'Done' : 'Ambient'; hideLeft = true; hideRight = true;
      if (!solved) { forcedGaze = 5; forcedGazeY = 5; } else if (it > 11.12 && it < 11.3) dy = pixel ? -10 : -6;
    } else if (idle === 'Sweep') { eyeMood = 'Working'; hideLeft = true; hideRight = true; }
    else if (idle === 'Boat') {
      // A sheet of paper, folded twice, and it is a boat.
      const made = it > 9.5;
      eyeMood = made ? 'Done' : 'Ambient'; hideLeft = true; hideRight = true;
      if (!made) { forcedGaze = 5; forcedGazeY = 5; }
    } else if (idle === 'Write') {
      // An entry for the Inkwell: eyes along the line as it is written, a look up for the next word, and at the end his
      // claw held up, to see what the ink has done to it this time.
      const done = it > 11.4;
      eyeMood = done && it > 12.4 ? 'Done' : 'Ambient'; hideLeft = !done; hideRight = true;
      if (done) { upLeft = it > 11.52; halfLeft = !upLeft; forcedGaze = -6; forcedGazeY = -6; }
      else { const p = it % 2.2 / 1.9; forcedGaze = p > 1 ? 6 : -5 + 10 * p; forcedGazeY = p > 1 ? -6 : 5; }
    } else if (idle === 'Globe') {
      // A snow globe: a good shake, and then watching it all come down on somebody very like him.
      const shake = it > 1 && it < 3;
      eyeMood = it > 13 ? 'Done' : 'Ambient'; hideLeft = true; hideRight = true;
      if (!shake && it <= 13) { forcedGaze = 0; forcedGazeY = it % 5 > 4.4 ? 0 : 6; }
    } else if (idle === 'Gift') {
      // Not his to open yet. A look at it, a listen, a shake; then it is put down, and he was never near it.
      const shake = it > 2.4 && it < 6.4, away = it > 8.4;
      hideLeft = !away; hideRight = !away;
      eyeMood = shake ? (it % 2 > 1.4 ? 'Attention' : 'Ambient') : (away && it > 10.4 ? 'Done' : 'Ambient');
      forcedGaze = away ? (it < 9.6 ? 8 : -8) : 0; forcedGazeY = away ? -6 : (shake ? 0 : 6);
    } else if (idle === 'Hold') { eyeMood = 'Working'; hideLeft = true; hideRight = true; }      // busy at a bench: eyes down on it, and the scene draws his hands over what he works on
    else if (idle === 'Gaze') { eyeMood = 'Ambient'; forcedGaze = 0; forcedGazeY = -6; }          // looking up and out at something
    else if (idle === 'Ponder') {
      // Someone is waiting on him and he is thinking it over: quite still, his head a little to one side, eyes up
      // and away, a pencil at his cheek. The glow and the mark over his head still say that he is needed.
      eyeMood = 'Ambient'; armMood = 'Ambient';
      forcedGaze = 6; forcedGazeY = -6;
      hideLeft = true;
      dy = 0;
      if (pixel) tilt = P; else lean = 3;
    }

    // Music on and nothing else to do: every so often he sways to it for a few bars, eyes smiling.
    // Putting them on or taking them off: both claws up at the cups while they move.
    if (wearNow > 0 && wearNow < 1 && idle === 'None') { upLeft = true; upRight = true; }
    if (wearNow >= 1 && !opts.cover && idle === 'None' && mood === 'Ambient' && t % 24 < 7) {
      const sway = sin(t * 5.2);
      eyeMood = 'Done';
      if (pixel) tilt = sway > 0.3 ? P : (sway < -0.3 ? -P : 0); else lean = sway * 3.5;
    }

    // Reaching for the cup or the book, or putting it down: the arm on that side a pixel out and a pixel down, eyes
    // on it. The reading glasses go on before the book is up, and come off after it.
    // Thinking: that arm is drawn half-way to his chin instead. The laptop: the other claw goes behind his back, eyes that way.
    const put = FetchRight(fetch) ? P : 0;
    const down = fetch === 'Book' || FetchBoth(fetch);
    if (fetch) { eyeMood = 'Ambient'; forcedGaze = down ? 5 : (fetch === 'Laptop' ? -6 : 6); forcedGazeY = down ? 5 : 0; }
    if (FetchBoth(fetch)) { hideLeft = true; hideRight = true; }
    if (fetch === 'Think') hideRight = true;
    if (fetch === 'Laptop' && step === 0) hideLeft = true;
    if (halfNow) { tilt = 0; hideRight = true; }        // the far arm is behind him
    if (plainSide) { tilt = 0; hideLeft = true; hideRight = true; }
    dy += dip;
    if (halfNow && turnMirror) { g.translate(270, 0); g.scale(-1, 1); mirrored = true; }     // turning back from a walk to the right

    // A wink: just before getting the laptop out, and now and then while standing about.
    closedEye = -1;
    hiddenEye = -1;
    if (idle === 'Laptop' && it > 0.15 && it < 0.55) closedEye = 1;
    if ((mood === 'Ambient' || relaxed) && idle === 'None' && t % 23.0 > 10 && t % 23.0 < 10.35) closedEye = 1;
    if (idle === 'Search') hiddenEye = 1;                                 // behind the glass, where DrawIdle draws it large
    if (idle === 'Telescope') { hiddenEye = 1; if (it <= 12) closedEye = 0; }

    if (!pixel && (lean !== 0 || stretch !== 1)) {
      g.translate(120, 188);
      g.rotate(lean * RAD);
      g.scale(2 - stretch, stretch);
      g.translate(-120, -188);
    }

    const side = SideView(idle, it) || idle === 'March' || plainSide;
    sideNow = side;
    eyeL = pixel ? (side ? 100 : (halfNow ? 80 : 70)) : (side ? 98 : 89);
    eyeR = pixel ? (side ? 150 : (halfNow ? 160 : 170)) : (side ? 148 : 151);
    if (opts.live && pixel) tr.mirror = mirrored;

    // Legs. While working they tap like fingers on a keyboard.
    const legX = side ? [84, 110, 144, 172] : [58, 92, 128, 162];
    for (let i = 0; i < 4; i++) {
      let lift = 0;
      if (idle === 'Celebrate' && opts.celebrateKind === 2) lift = ((i % 2 === 0) === (sin(it * 9) > 0)) ? 8 : 0;   // kicking, upside down
      else if (idle === 'March') lift = ((i % 2 === 0) === (swing > 0)) ? 8 : 0;            // alternate pairs: a walk
      else if (idle === 'Sweep') lift = ((i % 2 === 0) === (sin(it * 4) > 0)) ? 8 : 0;      // a slow shuffle behind the broom
      else if (idle === 'Tap') lift = (i === 3 && it < 1.7 && sin(it * 15) > 0) ? 8 : 0;    // one foot, tapping
      else if (idle === 'Hourglass') lift = (i === 0 && it % 3 < 1.2 && sin(it * 15) > 0) ? 8 : 0;
      else if (mood === 'Working' && idle === 'None') lift = Math.max(0, sin(t * 12 + i * 1.7)) * 5;
      if (pixel) {
        // Four thick stubs in two pairs, the same fabric as the body. A tapping leg gets shorter.
        // (Settling, he is a pixel lower and his legs a pixel shorter: the feet stay where they were.)
        if (side) Block(g, body, 90 + i * 30, 160 + dy, 20, (lift > 2.5 ? 20 : 30) - dip);
        else if (halfNow) Block(g, body, 60 + i * 40, 160 + dy, 20, (lift > 2.5 ? 20 : 30) - dip);
        else Block(g, body, PixelLegX[i], 160 + dy, 30, (lift > 2.5 ? 20 : 30) - dip);
        if (shade) {
          // The far legs are darker down their inside edge.
          if (side) { if (i % 2 === 1) Block(g, dark, 100 + i * 30, 160 + dy, 10, lift > 2.5 ? 20 : 30); }
          else if (i === 1 || i === 2) Block(g, dark, i === 1 ? 100 : 130, 160 + dy, 10, lift > 2.5 ? 20 : 30);
        }
        continue;
      }
      Part(g, dark, legX[i], 150 - lift, 20, 38, 7);
    }

    // Arms.
    if (pixel) {
      let la = 80 + dy, ra = 80 + dy;
      if (armMood === 'Attention') ra -= sin(t * 10) > 0 ? 30 : 20;
      if (armMood === 'Happy') { la -= 20; ra -= 20; }
      if (swing > 0.3) la -= 10; else if (swing < -0.3) ra -= 10;
      if (upLeft) la -= 20; else if (halfLeft) la -= 10;
      if (upRight) ra -= 20; else if (halfRight) ra -= 10;
      if (reach) { la -= P; ra -= P; }                // a stretch: a pixel higher, and a pixel further out each side
      const lx = (halfNow ? 30 : 10) - reach;         // half-turned, the near arm comes in with the narrower body
      ra += put;
      if (!hideLeft) Block(g, body, lx, la, 30 + reach, 40);
      if (!hideRight) Block(g, body, 200, ra, 30 + reach + put, 40);
      if (shade) {
        if (!hideLeft) { Block(g, hi, lx, la, 30 + reach, 10); Block(g, hi, lx, la + 10, 10, 20); }
        if (!hideRight) { Block(g, dark, 200, ra, 10, 40); Block(g, dark, 210, ra + 30, 20 + reach + put, 10); }      // the far arm: its inside edge and underside
      }
      if (!hideLeft && !(halfNow && mirrored)) Stain(g, lx, la + 20);      // turned over, it is his other claw that leads
    } else {
      let leftTilt = 0, rightTilt = 0;
      if (armMood === 'Attention') rightTilt = -145 + sin(t * 10) * 22;
      if (armMood === 'Happy') { leftTilt = 135; rightTilt = -135; }
      if (idle === 'March') { leftTilt = swing * 30; rightTilt = swing * 30; }
      if (upLeft) leftTilt = 135;
      if (upRight) rightTilt = -135;
      if (!hideLeft) DrawArm(g, dark, 31, 96 + dy, leftTilt, true);
      if (!hideRight) DrawArm(g, dark, 209, 96 + dy, rightTilt);
    }

    // Body.
    if (side) {
      // A narrower face with a darker panel behind it, which reads as the body's depth.
      if (pixel) {
        Block(g, dark, 190, 50 + dy, 30, 110);
        Block(g, body, 90, 50 + dy, 100, 110);
        if (shade) {
          Block(g, hi, 90, 50 + dy, 100, 10); Block(g, mirrored ? dark : hi, 90, 60 + dy, 10, 90);
          Block(g, dark, 90, 150 + dy, 100, 10); Block(g, deep, 190, 150 + dy, 30, 10);
        }
      } else {
        Part(g, dark, 98, 34 + dy, 120, 130, 26);
        Part(g, body, 74, 34 + dy, 120, 130, 26);
      }
    } else if (pixel && halfNow) {
      // Half-way round: the face a little narrower, and a first sliver of his side showing.
      Block(g, dark, 190, 50 + dy, 20, 110);
      Block(g, body, 60, 50 + dy, 130, 110);
    } else if (pixel && tilt !== 0) {
      // The same body with its top four rows a pixel across, and the eyes with them.
      Block(g, body, 40 + tilt, 50 + dy, 160, 40); Block(g, body, 40, 90 + dy, 160, 70);
      if (shade) {
        Block(g, hi, 40 + tilt, 50 + dy, 150, 10); Block(g, hi, 40 + tilt, 60 + dy, 10, 30); Block(g, hi, 40, 90 + dy, 10, 60);
        Block(g, dark, 190 + tilt, 50 + dy, 10, 40); Block(g, dark, 190, 90 + dy, 10, 70); Block(g, dark, 40, 150 + dy, 150, 10);
      }
      eyeL += tilt; eyeR += tilt;
    } else if (pixel) {
      Block(g, body, 40, 50 + dy, 160, 110);      // wide and square-cornered, like the plush
      if (shade) {
        // A lighter band along the top and the left, a darker one down the right and underneath.
        Block(g, hi, 40, 50 + dy, 150, 10); Block(g, hi, 40, 60 + dy, 10, 90);
        Block(g, dark, 190, 50 + dy, 10, 110); Block(g, dark, 40, 150 + dy, 150, 10);
      }
    } else Part(g, body, 36, 34 + dy, 168, 130, 26);

    if (style === 'Stitched') {
      if (side) roundedPath(g, 83, 43 + dy, 102, 112, 19); else roundedPath(g, 45, 43 + dy, 150, 112, 19);
      g.strokeStyle = 'rgba(255,228,208,' + (150 / 255) + ')';
      g.lineWidth = 2.2;
      // GDI+ dash lengths are in pen widths (3 on, 2.4 off) and its round caps sit inside the dash.
      g.setLineDash([3 * 2.2 - 2.2, 2.4 * 2.2 + 2.2]);
      g.lineCap = 'round';
      g.stroke();
      g.setLineDash([]);
    }

    if (mood === 'Happy' && style !== 'Outline') {
      const blush = [255, 110, 120, 95];
      if (pixel) {
        Block(g, blush, 50, 100 + dy, 20, 10);
        Block(g, blush, 170, 100 + dy, 20, 10);
      } else {
        Ellipse(g, blush, 58, 112 + dy, 24, 13);
        Ellipse(g, blush, 158, 112 + dy, 24, 13);
      }
    }

    if (idle === 'Book' || fetch === 'Book') DrawGlasses(g, pixel, dy, body);
    if (pixel) DrawPixelEyes(g, eyeMood, t, dy); else DrawEyes(g, eyeMood, t, dy);
    DrawIdle(g, idle, it, dy, pixel, body, dark);
    if (fetch === 'Think') Block(g, dark, 180, 90 + dy, 30, 40);                         // the arm on its way to his chin, or back
    if (FetchBoth(fetch)) { Block(g, dark, 70, 110 + dy, 30, 30); Block(g, dark, 140, 110 + dy, 30, 30); }      // both claws in front, empty
    if (fetch === 'Laptop' && step === 1) Block(g, [158, 163, 174], 0, 70 + dy, 10, 50); // the laptop, still shut, out from behind him
    g.translate(tilt, 0);   // a hat goes with the head it is on
    if (!(idle === 'Celebrate' && opts.celebrateKind === 4)) DrawOutfit(g, pixel, (pixel ? 50 : 34) + dy);
    g.restore();            // upright again
    if (wearNow >= 1 && !opts.cover) DrawBoombox(g, pixel, t);
    if (idle === 'Celebrate') CelebrateExtras(g, it, pixel, (pixel ? 50 : 34) + dy);
    Marks(g, mood, t, dy, pixel, heart, sincePat);
    g.restore();
  }

  // Marks above the head.
  function Marks(g, mood, t, dy, pixel, heart, sincePat) {
    // With a hat on, what would be over his head goes beside the hat, so that it can still be read. (Never above
    // it: the desktop's window ends there.)
    const hat = HatOn() && wearNow <= 0;
    if (mood === 'Attention') {
      const yellow = [255, 210, 61];
      if (pixel) {
        const x = hat ? 20 : 115, y = hat ? 10 : -10;
        Block(g, yellow, x, y + dy, 10, 30);
        Block(g, yellow, x, y + 40 + dy, 10, 10);
      } else {
        const by = sin(t * 6) * 3;
        Text(g, '!', F_UI, 40, true, yellow, hat ? 22 : 120, (hat ? 30 : 6) + dy + by);
      }
    } else if (mood === 'Working') {
      for (let i = 0; i < 3; i++) {
        const a = Math.trunc(70 + 185 * Math.max(0, sin(t * 4 - i * 0.9)));
        const c = [255, 190, 140, a];
        if (pixel) Block(g, c, (hat ? 10 : 95) + i * 20, hat ? 30 : 20, 10, 10);
        else Ellipse(g, c, (hat ? 14 : 101) + i * 16, hat ? 18 : 10, 8, 8);
      }
    } else if (mood === 'Sleepy') {
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.35 + i / 3.0) % 1.0;
        const a = Math.trunc(sin(PI * ph) * 210);
        Text(g, 'z', pixel ? F_MONO : F_UI, 14 + ph * 14, true, [200, 190, 230, a], (hat ? 196 : 176) + ph * 30, 34 - ph * 50);
      }
    } else if (mood === 'Done' && opts.aura) {
      const sx = [30, 214, 196], sy = [40, 60, 12];
      for (let i = 0; i < 3; i++) {
        const k = abs(sin(t * 1.8 + i * 1.3));
        Sparkle(g, sx[i], sy[i], 4 + 7 * k, Math.trunc(80 + 175 * k));
      }
    }
    if (heart && sincePat < 2.6) {
      const ph = sincePat / 2.6;
      const hc = [255, 105, 130, Math.trunc(255 * (1 - ph))];
      if (pixel) {
        const hy = Snap(-ph * 38) + 12;
        for (let r = 0; r < HeartRows.length; r++)
          for (let c = 0; c < 7; c++)
            if (HeartRows[r][c] === 'X') Block(g, hc, 102.5 + c * 5, hy + r * 5, 5, 5);
      } else {
        Text(g, '♥︎', F_SYMBOL, 34, false, hc, 120 + sin(ph * 6) * 6, 14 - ph * 38);
      }
    }
  }

  // Reading glasses: two square lenses, a bridge between them and a stub of an arm at each side.
  // Drawn before the eyes so the eyes sit inside the frames.
  function DrawGlasses(g, pixel, dy, body) {
    const frame = [104, 30, 44];
    if (pixel) {
      const top = 70 + dy;
      for (const c of [eyeL, eyeR]) {
        Block(g, frame, c - 20, top - 10, 40, 40);
        Block(g, body, c - 15, top - 5, 30, 30);
      }
      Block(g, frame, eyeL + 20, top + 6, eyeR - eyeL - 40, 6);
      Block(g, frame, eyeL - 30, top + 4, 10, 10);
      Block(g, frame, eyeR + 20, top + 4, 10, 10);
      return;
    }
    const cy = 91 + dy;
    for (const c of [eyeL, eyeR]) {
      roundedPath(g, c - 18, cy - 21, 36, 42, 9);
      g.strokeStyle = css(frame);
      g.lineWidth = 4;
      g.lineJoin = 'miter';
      g.setLineDash([]);
      g.stroke();
    }
    Line(g, frame, 4, eyeL + 18, cy - 3, eyeR - 18, cy - 3, 'round');
    Line(g, frame, 4, eyeL - 18, cy - 3, eyeL - 30, cy - 5, 'round');
    Line(g, frame, 4, eyeR + 18, cy - 3, eyeR + 30, cy - 5, 'round');
  }

  // The props for each activity, drawn over the body with the hands that hold them.
  function DrawIdle(g, idle, it, dy, pixel, body, dark) {
    if (idle === 'Laptop') {
      const metal = [158, 163, 174], lit = [150, 205, 255];
      if (!SideView(idle, it)) {
        if (it > 1.0) return;
        // Before sitting down to type: the laptop held up overhead in one raised arm.
        if (pixel) {
          Block(g, body, 10, 50 + dy, 30, 40);
          Block(g, metal, 0, 0 + dy, 10, 50);
          Block(g, metal, 0, 40 + dy, 70, 10);
        } else {
          Part(g, dark, 18, 58 + dy, 26, 36, 8);
          Line(g, metal, 7, 8, 54 + dy, 72, 54 + dy, 'round');
          Line(g, metal, 7, 8, 54 + dy, 8, 6 + dy, 'round');
        }
        return;
      }

      // The laptop in profile: a flat base and a tall lid leaning away, its screen lit.
      // Two hands work the keys in turn. The near one is the usual arm; the far one, on the
      // other side of the body, is smaller and a shade darker, and shows above or below it.
      const tap = sin(it * (TypingFast(it) ? 26 : 13)) > 0;
      const near = pixel ? body : dark, far = Darker(near);
      if (pixel) {
        Block(g, metal, 30, 150, 60, 10);                // keyboard
        for (let i = 0; i < 3; i++) {                    // lid, a little shorter than the keyboard
          Block(g, metal, 20 - i * 10, 134 - i * 16, 10, 16);
          Block(g, lit, 30 - i * 10, 134 - i * 16, 4, 16);
        }
        if (TypingPause(it)) {
          Block(g, far, 60, 90 + dy, 20, 20);            // both hands off the keys while he thinks
          if (opts.ink) Block(g, InkColor, 60, 90 + dy, 10, 10);
          Block(g, near, 60, 100 + dy, 30, 30);
        } else if (tap) {
          Block(g, far, 50, 130 + dy, 30, 20);           // far hand down on the keys
          if (opts.ink) Block(g, InkColor, 50, 140 + dy, 10, 10);         // facing left, the far hand is his right: the inky one
          Block(g, near, 60, 100 + dy, 30, 30);          // near hand lifted
        } else {
          Block(g, far, 60, 90 + dy, 20, 20);            // far hand lifted, peeking over
          if (opts.ink) Block(g, InkColor, 60, 90 + dy, 10, 10);
          Block(g, near, 60, 110 + dy, 30, 40);          // near hand down on the keys
        }
      } else {
        Line(g, metal, 7, 22, 157, 84, 157, 'round');    // keyboard
        Line(g, metal, 7, 22, 157, 6, 108, 'round');     // lid, a little shorter than the keyboard
        Line(g, lit, 3, 27, 150, 14, 112);
        if (tap) {
          Part(g, far, 40, 130 + dy, 30, 22, 8);
          Part(g, near, 48, 100 + dy, 34, 28, 9);
        } else {
          Part(g, far, 52, 84 + dy, 28, 22, 8);
          Part(g, near, 46, 116 + dy, 34, 36, 9);
        }
      }
    } else if (idle === 'Game') {
      // A handheld console held in both hands, its screen flickering.
      const shell = [64, 68, 80];
      const screen = (Math.trunc(it * 6) % 3 === 0) ? [150, 235, 180] : [110, 205, 150];
      if (pixel) {
        Block(g, shell, 70, 110 + dy, 100, 40);
        Block(g, screen, 90, 120 + dy, 60, 20);
        Block(g, dark, 60, 120 + dy, 20, 20);
        Block(g, dark, 160, 120 + dy, 20, 20);
        if (opts.ink) Block(g, InkColor, 60, 130 + dy, 10, 10);
      } else {
        Fill(g, shell, 76, 116 + dy, 88, 38, 11);
        Fill(g, screen, 98, 122 + dy, 44, 26, 4);
        Part(g, dark, 62, 124 + dy, 22, 22, 9);
        Part(g, dark, 156, 124 + dy, 22, 22, 9);
      }
    } else if (idle === 'Caught') {
      // A drop of sweat sliding down.
      const drop = [150, 205, 255];
      const sy = 46 + it * 22;
      if (pixel) Block(g, drop, 180, Snap(sy), 10, 20);
      else Ellipse(g, drop, 180, sy, 9, 14);
    } else if (idle === 'Yoyo') {
      // Down the string, a moment spinning at the bottom, and back up to the hand.
      const c = it % 2.4;
      const drop = c < 0.9 ? sin(c / 0.9 * PI / 2) : (c < 1.5 ? 1 : Math.cos((c - 1.5) / 0.9 * PI / 2));
      const red = [232, 74, 84], cream = [246, 240, 228], cord = [230, 226, 214];
      const top = 120 + dy;
      let y = top + 4 + drop * 44;
      if (pixel) {
        y = Snap(y);
        Block(g, cord, 213, top, 4, y - top);
        Block(g, red, 205, y, 20, 20);
        Block(g, cream, c >= 0.9 && c < 1.5 && sin(it * 30) > 0 ? 205 : 210, y + 5, 10, 10);
      } else {
        Line(g, cord, 2, 215, top - 4, 215, y + 4);
        Ellipse(g, red, 204, y, 22, 22);
        Ellipse(g, cream, 211, y + 7, 8, 8);
      }
    } else if (idle === 'Bubbles') {
      const wand = [120, 160, 205], film = [190, 235, 255];
      if (pixel) {
        Block(g, dark, 150, 100 + dy, 30, 40);                           // the arm, at his mouth
        Block(g, wand, 180, 108 + dy, 20, 4);
        Ring(g, wand, 198, 98 + dy, 20, 4);
      } else {
        Part(g, dark, 150, 104 + dy, 26, 34, 8);
        Line(g, wand, 3, 174, 118 + dy, 196, 110 + dy);
        Arc(g, wand, 3, 196, 98 + dy, 17, 17, 0, 360);
      }
      for (let i = 0; i < 4; i++) {
        const ph = (it * 0.22 + i / 4.0) % 1.0;
        const size = 10 + (i % 3) * 5;
        const bx = 208 + sin(ph * 7 + i * 2) * 12 - ph * (i % 2 === 0 ? 26 : 8), by = 96 + dy - ph * 120;
        if (ph > 0.9) {
          // Popped: four specks flying apart.
          const r = size / 2 + (ph - 0.9) * 90;
          for (let k = 0; k < 4; k++) {
            const px = bx + (k % 2 === 0 ? -r : r), py = by + (k < 2 ? -r : r);
            if (pixel) Block(g, film, Snap(px), Snap(py), 5, 5);
            else Ellipse(g, film, px, py, 3, 3);
          }
          continue;
        }
        if (pixel) {
          const sz = size > 12 ? 20 : 10;
          Ring(g, withAlpha(film, 230), Snap(bx) - sz / 2, Snap(by) - sz / 2, sz, sz > 12 ? 4 : 3);
          if (sz > 12) Block(g, [255, 255, 255], Snap(bx) - 4, Snap(by) - 4, 4, 4);
        } else {
          Arc(g, withAlpha(film, 220), 1.8, bx - size / 2, by - size / 2, size, size, 0, 360);
          Ellipse(g, [255, 255, 255, 200], bx - size / 4, by - size / 4, 3, 3);
        }
      }
    } else if (idle === 'Balloon') {
      const hue = [110, 170, 255], shine = [255, 255, 255, 200], cord = [230, 226, 214];
      const sway = sin(it * 1.3) * 6, bob = sin(it * 2.1) * 3;
      if (pixel) {
        const bx = 214 + Snap(sway), by = -25 + (bob > 0 ? 0 : -5);
        Block(g, cord, bx - 1, by + 40, 3, 60 + dy - (by + 40));
        Block(g, hue, bx - 15, by + 5, 30, 25); Block(g, hue, bx - 10, by, 20, 35);
        Block(g, hue, bx - 3, by + 35, 6, 5);
        Block(g, shine, bx - 8, by + 6, 6, 8);
      } else {
        const bx = 222 + sway, by = -26 + bob;
        Bezier(g, cord, 1.6, bx, by + 42, bx - 4, by + 60, 228, 60 + dy, 226, 76 + dy);
        Ellipse(g, hue, bx - 16, by, 32, 38);
        Polygon(g, hue, [[bx, by + 36], [bx - 4, by + 43], [bx + 4, by + 43]]);
        Ellipse(g, shine, bx - 9, by + 6, 7, 10);
      }
    } else if (idle === 'Skip') {
      // The rope: over the head, down in front, under the feet, up behind.
      const rope = [240, 210, 120], grip = [232, 74, 84];
      const p = it % 1.0;
      if (pixel) {
        const beat = Math.trunc(p * 4);
        const hy = 100 + dy;
        if (beat === 0) { Block(g, rope, 20, -14 + dy, 4, 114); Block(g, rope, 214, -14 + dy, 4, 114); Block(g, rope, 20, -14 + dy, 198, 4); }
        else if (beat === 1) { Block(g, rope, 20, hy, 4, 44); Block(g, rope, 214, hy, 4, 44); Block(g, rope, 20, 140 + dy, 198, 4); }
        else if (beat === 2) { Block(g, rope, 20, hy, 4, 192 - hy); Block(g, rope, 214, hy, 4, 192 - hy); Block(g, rope, 20, 192, 198, 4); }
        else { Block(g, rope, 20, 56 + dy, 4, 44); Block(g, rope, 214, 56 + dy, 4, 44); Block(g, rope, 20, 56 + dy, 20, 4); Block(g, rope, 200, 56 + dy, 18, 4); }
        Block(g, grip, 17, hy - 5, 10, 10); Block(g, grip, 211, hy - 5, 10, 10);
      } else {
        const a = p * PI * 2;
        const c = 90 + dy - 130 * Math.cos(a);
        Bezier(g, withAlpha(rope, p < 0.5 ? 255 : 80), 3, 24, 104 + dy, 24, c, 216, c, 216, 104 + dy);
        Ellipse(g, grip, 19, 99 + dy, 10, 10); Ellipse(g, grip, 211, 99 + dy, 10, 10);
      }
    } else if (idle === 'Snack') {
      const biscuit = [214, 170, 110], chip = [110, 70, 44];
      const c = it % 3.0;
      const bites = Math.min(3, Math.trunc((it + 1.3) / 3.0));
      const atMouth = it < 7.7 && c > 1.2 && c <= 1.7;
      if (it < 7.7) {
        let mx, my;
        if (pixel) {
          mx = atMouth ? 110 : 170; my = (atMouth ? 100 : 90) + dy;
          // Nine squares, eaten from the top corner.
          for (let cell = 0; cell < 9; cell++) {
            const cx = cell % 3, cy = Math.trunc(cell / 3);
            if ((bites >= 1 && cx + cy === 0) || (bites >= 2 && cx + cy === 1) || (bites >= 3 && cx + cy === 2)) continue;
            Block(g, biscuit, mx + cx * 10, my + cy * 10, 10, 10);
            if (cell === 4 || cell === 2 || cell === 6 || cell === 8) Block(g, chip, mx + cx * 10 + 3, my + cy * 10 + 3, 4, 4);
          }
          Block(g, atMouth ? dark : body, mx + 30, my - 10, 30, 40);
        } else {
          mx = atMouth ? 103 : 172; my = (atMouth ? 106 : 92) + dy;
          // The biscuit with each bite cut out of it: one clip per bite, each keeping everything but that bite.
          g.save();
          for (let k = 0; k < bites; k++) {
            g.beginPath();
            g.rect(mx - 40, my - 40, 120, 120);
            g.ellipse(mx - 9 + k * 9 + 8.5, my - 9 + (k === 1 ? 3 : 0) + (k === 2 ? -2 : 0) + 8.5, 8.5, 8.5, 0, 0, 2 * PI);
            g.clip('evenodd');
          }
          Ellipse(g, biscuit, mx, my, 32, 32);
          g.restore();
          Ellipse(g, chip, mx + 18, my + 12, 5, 5); Ellipse(g, chip, mx + 9, my + 21, 5, 5); Ellipse(g, chip, mx + 21, my + 22, 4, 4);
          Part(g, dark, mx + 24, my + 2, 26, 34, 8);
        }
      }
      if (c > 1.7 || it > 7.7)
        for (let i = 0; i < 2; i++) {         // crumbs
          const ph = (it * 1.3 + i * 0.5) % 1.0;
          const crumb = withAlpha(biscuit, 220 * (1 - ph));
          const x = 108 + i * 22 + sin(ph * 5 + i) * 3, y = 122 + dy + ph * 34;
          if (pixel) Block(g, crumb, Snap(x), Snap(y), 5, 5);
          else Ellipse(g, crumb, x, y, 4, 4);
        }
    } else if (idle === 'Butterfly') {
      const landed = it > 4.5 && it < 10.5;
      const at = ButterflyAt(it);
      if (landed) at[1] += dy;
      const open = landed ? sin(it * 3) > -0.3 : sin(it * 18) > 0;
      const upper = [120, 170, 255], lower = [255, 190, 90], ink = [46, 34, 44];
      if (pixel) {
        const x = Snap(at[0]), y = Snap(at[1]);
        if (open) {
          Block(g, upper, x - 18, y - 10, 15, 12); Block(g, upper, x + 3, y - 10, 15, 12);
          Block(g, lower, x - 13, y + 2, 10, 8); Block(g, lower, x + 3, y + 2, 10, 8);
        } else { Block(g, upper, x - 8, y - 12, 5, 14); Block(g, upper, x + 3, y - 12, 5, 14); Block(g, lower, x - 7, y + 2, 4, 6); Block(g, lower, x + 3, y + 2, 4, 6); }
        Block(g, ink, x - 3, y - 6, 6, 16);
      } else {
        const w = open ? 16 : 6;
        Ellipse(g, upper, at[0] - w - 1, at[1] - 12, w, 15); Ellipse(g, upper, at[0] + 1, at[1] - 12, w, 15);
        Ellipse(g, lower, at[0] - w * 0.7 - 1, at[1], w * 0.7, 9); Ellipse(g, lower, at[0] + 1, at[1], w * 0.7, 9);
        Fill(g, ink, at[0] - 2, at[1] - 8, 4, 17, 2);
      }
    } else if (idle === 'Plane') {
      const flying = it >= 1.0 && it <= 8.6;
      const at = PlaneAt(it);
      if (!flying) at[1] += dy;
      const faceLeft = !flying || sin((it - 1.0) / 7.6 * PI * 4) > 0;
      const paper = [246, 244, 238], fold = [190, 196, 208];
      if (pixel) {
        const x = Snap(at[0]), y = Snap(at[1]);
        Block(g, paper, x - 12, y - 3, 24, 6);
        Block(g, paper, faceLeft ? x - 17 : x + 12, y - 1, 5, 3);
        Block(g, fold, x - 6, y + 3, 12, 4);
        Block(g, paper, faceLeft ? x + 8 : x - 12, y - 8, 4, 5);
      } else {
        const d = faceLeft ? -1 : 1;
        Polygon(g, paper, [[at[0] + d * 16, at[1]], [at[0] - d * 14, at[1] - 9], [at[0] - d * 8, at[1]], [at[0] - d * 14, at[1] + 3]]);
        Polygon(g, fold, [[at[0] + d * 16, at[1]], [at[0] - d * 8, at[1]], [at[0] - d * 10, at[1] + 8]]);
      }
    } else if (idle === 'Knit') {
      // Two needles clicking and a striped scarf growing from them.
      const needle = [206, 210, 220], blue = [120, 170, 255], cream = [246, 240, 228];
      const tick = sin(it * 7) > 0;
      const rows = 1 + Math.min(5, Math.trunc(it / 3.0));
      if (pixel) {
        for (let r = 0; r < rows; r++) Block(g, r % 2 === 0 ? blue : cream, 100, 128 + r * 10 + dy, 40, 10);
        for (let k = 0; k < 6; k++) {
          Block(g, needle, 90 + k * 10, 122 - k * 6 + (tick ? 0 : 4) + dy, 10, 4);
          Block(g, needle, 140 - k * 10, 122 - k * 6 + (tick ? 4 : 0) + dy, 10, 4);
        }
        Block(g, dark, 70, (tick ? 100 : 110) + dy, 30, 30);
        Block(g, dark, 140, (tick ? 110 : 100) + dy, 30, 30);
        if (opts.ink) Block(g, InkColor, 70, (tick ? 120 : 130) + dy, 10, 10);
      } else {
        for (let r = 0; r < rows; r++) Fill(g, r % 2 === 0 ? blue : cream, 102, 130 + r * 9 + dy, 36, 10, 3);
        Line(g, needle, 3, 92, 132 + (tick ? 0 : 4) + dy, 152, 96 + (tick ? 0 : 4) + dy, 'round');
        Line(g, needle, 3, 148, 132 + (tick ? 4 : 0) + dy, 88, 96 + (tick ? 4 : 0) + dy, 'round');
        Part(g, dark, 74, (tick ? 104 : 112) + dy, 28, 28, 9);
        Part(g, dark, 138, (tick ? 112 : 104) + dy, 28, 28, 9);
      }
    } else if (idle === 'Think') {
      const idea = it > 6.2;
      const cloud = [246, 242, 236];
      const ink = idea ? [214, 150, 20] : [96, 88, 82];
      if (pixel) {
        Block(g, dark, 150, 100 + dy, 30, 40);                           // the arm, full size, at the chin
        Block(g, cloud, 180, 20, 10, 10);
        Block(g, cloud, 190, -30, 40, 40);
      } else {
        Part(g, dark, 150, 104 + dy, 26, 34, 8);                         // the arm, full size, at the chin
        Ellipse(g, cloud, 184, 26, 8, 8);
        Ellipse(g, cloud, 192, 12, 12, 12);
        Ellipse(g, cloud, 190, -30, 46, 40);
      }
      Text(g, idea ? '!' : '?', pixel ? F_MONO : F_UI, 28, true, ink, pixel ? 210 : 213, -9);
    } else if (idle === 'Plant') {
      // A potted plant on the ground, watered until it has grown a little.
      const pot = [150, 92, 62], leaf = [96, 190, 110], can = [120, 160, 205], water = [150, 205, 255];
      const pouring = it > 1.5 && it < 12;
      const grown = Math.min(1.0, Math.max(0, (it - 2) / 10.0));
      if (pixel) {
        const h = 10 + Snap(grown * 30);
        Block(g, leaf, 220, 160 - h, 10, h);
        Block(g, leaf, 210, 160 - h, 10, 10);
        if (grown > 0.5) Block(g, leaf, 230, 170 - h, 10, 10);
        Block(g, pot, 210, 160, 30, 30);
        Block(g, body, 200, 80 + dy, 30, 40);                            // the arm, in its usual place
        Block(g, can, 210, 70 + dy, 30, 20);
        if (pouring) { Block(g, can, 230, 90 + dy, 10, 10); Block(g, water, 230, 100 + Snap(it * 60 % 40), 5, 10); }
      } else {
        const h = 12 + grown * 34;
        Line(g, leaf, 4, 226, 164, 226, 164 - h, 'round');
        Ellipse(g, leaf, 212, 158 - h, 16, 10);
        if (grown > 0.5) Ellipse(g, leaf, 224, 168 - h, 16, 10);
        Fill(g, pot, 210, 162, 32, 26, 5);
        Part(g, dark, 196, 90 + dy, 26, 30, 8);
        g.save();
        g.translate(222, 88 + dy);
        g.rotate((pouring ? 28 : 0) * RAD);
        Fill(g, can, -14, -12, 28, 22, 5);
        Line(g, can, 4, 12, 0, 26, -8);
        g.restore();
        if (pouring)
          for (let i = 0; i < 3; i++) {
            const ph = (it * 1.6 + i / 3.0) % 1.0;
            Ellipse(g, withAlpha(water, 220 * (1 - ph)), 238 - ph * 8, 96 + ph * 52, 5, 7);
          }
      }
    } else if (idle === 'March') {
      // The near arm, swinging against the body. In Pixel it is the body's own color,
      // so it gets a darker edge to stand out.
      const forward = sin(it * 8) > 0;
      if (pixel) {
        // Set back on his side, behind the eyes, so it cannot be read as a mouth.
        const ax = forward ? 140 : 150;
        Block(g, dark, ax, 110 + dy, 40, 30);
        Block(g, body, ax + 5, 115 + dy, 30, 20);
        // Walking to the right it is his right arm that shows, and that is the inky one; to the left it is the other.
        if (mirrored) Stain(g, ax, 120 + dy);
      } else {
        Part(g, dark, 154 + sin(it * 8) * 9, 112 + dy, 34, 26, 9);
        if (mirrored) Smudge(g, 156 + sin(it * 8) * 9, 119 + dy, 11, 14);
      }
    } else if (idle === 'Juggle') {
      // Two balls looping overhead, big enough to follow.
      const balls = [[255, 120, 110], [110, 170, 255]];
      for (let i = 0; i < 2; i++) {
        const ph = (it * 0.8 + i / 2.0) % 1.0;
        const bx = 40 + ph * 160, by = 34 - sin(PI * ph) * 56;
        if (pixel) Block(g, balls[i], Snap(bx) - 10, Snap(by) - 10, 20, 20);
        else Ellipse(g, balls[i], bx - 10, by - 10, 20, 20);
      }
    } else if (idle === 'Dance') {
      for (let i = 0; i < 3; i++) {
        const ph = (it * 0.45 + i / 3.0) % 1.0;
        const a = Math.trunc(sin(PI * ph) * 230);
        Text(g, i % 2 === 0 ? '♪︎' : '♫︎', F_SYMBOL, 22, false, [255, 224, 150, a],
          200 + ph * 22 + sin(ph * 9) * 5, 30 - ph * 50);
      }
    } else if (idle === 'Guitar') {
      const wood = [214, 160, 84], woodDark = [122, 80, 44], hole = [56, 34, 22];
      const light = [240, 230, 205], guard = [92, 58, 38];
      const strum = sin(it * 9);
      if (pixel) {
        // Bigger than before and waisted like a guitar: a small upper bout, a narrow waist, a wide lower bout.
        // Held low, so the whole face shows above it.
        const gy = dy + 30;
        Block(g, woodDark, 0, 100 + gy, 24, 30);                         // headstock
        for (let i = 0; i < 4; i++) Block(g, light, 4 + (i % 2) * 10, 104 + Math.floor(i / 2) * 16 + gy, 5, 5);   // tuning pegs
        Block(g, woodDark, 24, 108 + gy, 76, 14);                        // neck
        for (let i = 0; i < 5; i++) Block(g, light, 34 + i * 13, 108 + gy, 2, 14);                               // frets
        Block(g, wood, 100, 90 + gy, 10, 50); Block(g, wood, 90, 100 + gy, 40, 30);                              // upper bout
        Block(g, wood, 110, 85 + gy, 20, 60);
        Block(g, wood, 130, 100 + gy, 10, 30);                           // waist
        Block(g, wood, 140, 80 + gy, 60, 70); Block(g, wood, 150, 70 + gy, 40, 90);                              // lower bout
        Block(g, wood, 200, 90 + gy, 10, 50);
        Block(g, guard, 160, 132 + gy, 24, 16);                          // pickguard
        Block(g, light, 150, 98 + gy, 30, 34); Block(g, hole, 153, 101 + gy, 24, 28);                            // rosette and sound hole
        Block(g, woodDark, 188, 100 + gy, 6, 30);                        // bridge
        for (let i = 0; i < 4; i++) Block(g, light, 8, 109.5 + i * 3.5 + gy, 182, 1.5);                          // four strings
        Block(g, dark, 46, 98 + gy, 30, 30);                             // fretting hand, arm-sized
        if (opts.ink) Block(g, InkColor, 46, 118 + gy, 10, 10);
        Block(g, dark, 162, (strum > 0 ? 84 : 108) + gy, 30, 30);        // strumming hand, arm-sized
      } else {
        g.save();
        g.translate(138, 126 + dy);
        g.rotate(18 * RAD);
        Fill(g, woodDark, -136, -11, 24, 22, 5);                         // headstock
        for (let i = 0; i < 4; i++) Ellipse(g, light, -132 + (i % 2) * 11, -9 + Math.trunc(i / 2) * 12, 5, 5);    // tuning pegs
        Fill(g, woodDark, -118, -6, 96, 12, 3);                          // neck
        for (let i = 0; i < 6; i++) Line(g, withAlpha(light, 190), 1.4, -106 + i * 13, -6, -106 + i * 13, 6);     // frets
        Ellipse(g, wood, -40, -26, 52, 52);
        Ellipse(g, wood, -8, -34, 68, 68);
        Arc(g, woodDark, 2, -40, -26, 52, 52, 60, 240);
        Arc(g, woodDark, 2, -8, -34, 68, 68, 250, 220);
        g.beginPath();                                                   // pickguard: a pie slice
        g.moveTo(15, 11);
        g.arc(15, 11, 17, 20 * RAD, 170 * RAD);
        g.closePath();
        g.fillStyle = css(guard);
        g.fill();
        Ellipse(g, hole, 0, -11, 22, 22);
        Arc(g, light, 1.4, -2, -13, 26, 26, 0, 360);                     // rosette
        Fill(g, woodDark, 36, -9, 8, 18, 2);                             // bridge
        for (let i = 0; i < 4; i++) Line(g, withAlpha(light, 210), 1, -116, -4.5 + i * 3, 40, -4.5 + i * 3);      // strings
        Part(g, dark, -98, -16, 26, 32, 9);                              // fretting hand, arm-sized
        Part(g, dark, 8, -16 + strum * 8, 26, 32, 9);                    // strumming hand, arm-sized
        g.restore();
      }
      for (let i = 0; i < 3; i++) {
        const ph = (it * 0.45 + i / 3.0) % 1.0;
        const a = Math.trunc(sin(PI * ph) * 230);
        Text(g, i % 2 === 0 ? '♪︎' : '♫︎', F_SYMBOL, 22, false, [255, 224, 150, a],
          196 + ph * 26 + sin(ph * 9) * 5, 44 - ph * 56);
      }
    } else if (idle === 'Book') {
      // An open book held at his side, seen edge-on: a cover, a raised back board, and the pages between.
      const cover = [70, 66, 160], page = [236, 236, 250];
      const turning = it % 7.0 > 6.6;                 // a page lifting as it turns
      if (pixel) {
        Block(g, cover, 180, 130 + dy, 40, 40);
        Block(g, cover, 210, 100 + dy, 10, 70);
        Block(g, page, 180, 124 + dy, 30, 6);
        Block(g, page, 204, 104 + dy, 6, 26);
        if (turning) Block(g, page, 190, 110 + dy, 10, 14);
      } else {
        Fill(g, cover, 176, 128 + dy, 46, 40, 5);
        Fill(g, cover, 208, 100 + dy, 14, 68, 4);
        Fill(g, page, 179, 121 + dy, 31, 8, 2);
        Fill(g, page, 202, 104 + dy, 8, 25, 2);
        if (turning) Fill(g, page, 190, 108 + dy, 8, 16, 2);
      }
    } else if (idle === 'Ponder') {
      // The arm up at his cheek with a pencil in it, point upward. Now and then he taps it twice against his face.
      const shaft = [250, 204, 60], lead = [50, 44, 48];
      const tap = it % 3.6 < 0.7 && sin(it * 18) > 0;
      if (pixel) {
        const px = tap ? 70 : 60;
        Block(g, dark, 60, 100 + dy, 30, 40);
        Block(g, shaft, px, 70 + dy, 10, 40); Block(g, lead, px, 60 + dy, 10, 10);
        Block(g, dark, 60, 110 + dy, 30, 10);                            // the claw closed over it
        Stain(g, 60, 120 + dy);
      } else {
        const px = tap ? 66 : 60;
        Line(g, shaft, 6, 76, 112 + dy, px, 66 + dy, 'round'); Line(g, lead, 6, px, 66 + dy, px - 2, 59 + dy, 'round');
        Part(g, dark, 64, 104 + dy, 26, 34, 8);
        Smudge(g, 67, 124 + dy, 20, 13);
      }
    } else if (pixel && DrawMore(g, idle, it, dy, body, dark)) {
      // one of the Pixel-only ones, drawn below
    } else if (idle === 'Coffee') {
      const sip = Sipping(it);
      const tea = TeaTime();
      const mug = tea ? [186, 214, 190] : [244, 238, 230], coffee = tea ? [190, 130, 56] : [92, 58, 38];
      let mx, my;
      if (pixel) {
        mx = sip ? 110 : 170; my = (sip ? 100 : 90) + dy;      // sipping: below the eyes, at the middle
        Block(g, mug, mx - 10, my + 10, 10, 10);                         // handle
        Block(g, mug, mx, my, 30, 30);
        Block(g, coffee, mx + 5, my, 20, 5);
        if (tea) { Block(g, [246, 244, 238], mx + 8, my + 5, 2, 9); Block(g, [232, 74, 84], mx + 5, my + 14, 8, 8); }      // the string and its tag
        // The arm is the usual full-size one. Raised across the body it is drawn darker so it still shows.
        Block(g, sip ? dark : body, mx + 30, my - 10, 30, 40);
      } else {
        mx = sip ? 103 : 172; my = (sip ? 106 : 92) + dy;
        Arc(g, mug, 5, mx - 10, my + 9, 16, 18, 0, 360);
        Fill(g, mug, mx, my, 34, 36, 6);
        Ellipse(g, coffee, mx + 4, my + 3, 26, 8);
        Part(g, dark, mx + 24, my + 2, 26, 34, 8);                       // the same size as the resting arm
      }
      if (!sip) {
        for (let i = 0; i < 2; i++) {
          const ph = (it * 0.5 + i * 0.5) % 1.0;
          const steam = [255, 255, 255, Math.trunc(sin(PI * ph) * 150)];
          const sx = mx + 7 + i * 10 + sin(ph * 7) * 3, sy = my - 8 - ph * 22;
          if (pixel) Block(g, steam, sx, sy, 5, 5);
          else Ellipse(g, steam, sx, sy, 6, 6);
        }
      }
    }
  }

  // The newer things, Pixel style only. Everything here is whole blocks; what moves, moves by a block or not at all.
  // Returns false for an activity that is not one of these.
  function DrawMore(g, idle, it, dy, body, dark) {
    const wood = [150, 100, 60], paper = [246, 244, 238], fold = [190, 196, 208], red = [232, 74, 84];
    const blue = [110, 170, 255], yellow = [250, 208, 60], green = [96, 190, 110], orange = [240, 140, 50];
    if (idle === 'Sneeze') {
      if (it >= 0.7 && it < 1.3) {
        const ph = (it - 0.7) / 0.6;
        for (let k = 0; k < 3; k++) Block(g, [255, 255, 255, Math.trunc(200 * (1 - ph))], 100 + k * 15, Snap(110 + ph * 30) + (k % 2) * 10 + dy, 5, 5);
      }
    } else if (idle === 'Hourglass') {
      // On the ground beside him. The sand runs for nine seconds; then it is turned over, and runs again.
      const glass = [190, 225, 255, 110], sand = [240, 210, 120];
      const ph = (it % 9) / 9, up = Snap(12 * (1 - ph)), down = Snap(14 * ph);
      Block(g, wood, 206, 138, 34, 6); Block(g, wood, 206, 184, 34, 6);
      Block(g, glass, 210, 144, 26, 16); Block(g, glass, 220, 160, 6, 6); Block(g, glass, 210, 166, 26, 18);
      if (up > 0) Block(g, sand, 213, 160 - up, 20, up);
      if (ph < 0.96) Block(g, sand, 222, 160, 2, 24);
      if (down > 0) Block(g, sand, 213, 184 - down, 20, down);
    } else if (idle === 'Search') {
      // The lens over his right eye, the eye large in it and moving across what he reads.
      const brass = [214, 170, 80], s = sin(it * 2.4), gx = s > 0.3 ? 5 : (s < -0.3 ? -5 : 0);
      Block(g, [190, 225, 255, 90], 150, 60 + dy, 40, 40);
      Block(g, EyeColor, 155 + gx, 65 + dy, 30, 30);
      Ring(g, brass, 145, 55 + dy, 50, 5);
      Block(g, brass, 190, 102 + dy, 10, 8); Block(g, brass, 198, 108 + dy, 8, 8);
      Block(g, body, 200, 110 + dy, 30, 40);                             // the arm that holds it
    } else if (idle === 'Duck') {
      // A rubber duck on the ground, facing him. It gives a squeak when he gets there.
      const sq = it > 11 && it < 11.4 ? 5 : 0;
      Block(g, yellow, 210, 170 + sq, 30, 20 - sq);
      Block(g, yellow, 210, 150 + sq, 20, 20);
      Block(g, orange, 203, 158 + sq, 7, 6);
      Block(g, EyeColor, 214, 155 + sq, 4, 4);
      Block(g, [226, 180, 40], 222, 176 + sq, 12, 8 - sq);
      if (it > 11 && it < 12.4) Sparkle(g, 120, 16 + dy, 9, 255);        // the answer
    } else if (idle === 'Fish') {
      // The rod in his right claw, the line straight down past his feet to a float.
      const bite = it > 15 && it < 16.4, pull = it >= 16.4 && it < 16.6, landed = it >= 16.6;
      const ra = (landed ? 60 : (pull ? 70 : 80)) + dy, tipX = 229, tipY = ra - 46;
      for (let k = 0; k < 4; k++) Block(g, wood, 210 + k * 5, ra - 12 - k * 12, 8, 14);
      const jig = bite && sin(it * 30) > 0 ? 3 : 0;
      if (pull) {
        // The pull: the rod half-way up, the line tight, and the fish just out.
        Block(g, paper, tipX, tipY, 3, 150 - tipY);
        Block(g, blue, tipX - 11 + 4, 150, 16, 8);
        Block(g, blue, tipX - 11, 150 + 8, 24, 18);
        Block(g, blue, tipX - 11 + 6, 150 + 26, 12, 6);
        Block(g, blue, tipX - 11 - 3, 150 + 32, 11, 8);
        Block(g, blue, tipX - 11 + 16, 150 + 32, 11, 8);
        Block(g, [200, 225, 255], tipX - 11, 150 + 16, 24, 5);
        Block(g, EyeColor, tipX - 11 + 7, 150 + 2, 5, 5);
      } else if (!landed) {
        const fy = bite ? 190 : (sin(it * 2) > 0 ? 178 : 181);
        Block(g, paper, tipX + jig, tipY, 3, fy - tipY);
        Block(g, paper, tipX - 4 + jig, fy, 11, 5); Block(g, red, tipX - 4 + jig, fy + 5, 11, 7);
      } else {
        // The rod up, the line swung in, and a small fish held in front of him, still wriggling for a moment.
        const w = it < 18.5 && sin(it * 12) > 0 ? 3 : 0, fx = 160 + w, fy = 98 + dy;
        // The line is one unbroken stair from the rod's tip to the fish's mouth: loose dashes read as bubbles.
        const sx = (tipX - (fx + 10)) / 6, sy = (fy - tipY) / 6;
        for (let k = 0; k < 6; k++) {
          Block(g, paper, tipX - k * sx, tipY + k * sy, 4, sy + 4);
          Block(g, paper, tipX - (k + 1) * sx, tipY + (k + 1) * sy, sx + 4, 4);
        }
        Block(g, blue, fx + 4, fy, 16, 8);
        Block(g, blue, fx, fy + 8, 24, 18);
        Block(g, blue, fx + 6, fy + 26, 12, 6);
        Block(g, blue, fx - 3, fy + 32, 11, 8);
        Block(g, blue, fx + 16, fy + 32, 11, 8);
        Block(g, [200, 225, 255], fx, fy + 16, 24, 5);
        Block(g, EyeColor, fx + 7, fy + 2, 5, 5);
      }
    } else if (idle === 'Telescope') {
      // A brass spyglass from his right eye up and away, the claw under it. Stars; and at twelve seconds, a falling one.
      const brass = [214, 170, 80], deep = [150, 110, 50];
      Block(g, body, 195, 84 + dy, 30, 36);
      Block(g, deep, 160, 68 + dy, 26, 24);
      Block(g, brass, 184, 56 + dy, 24, 24);
      Block(g, deep, 206, 44 + dy, 22, 24);
      Block(g, [150, 205, 255], 228, 42 + dy, 5, 22);
      Sparkle(g, 226, 4, abs(sin(it * 2)) > 0.5 ? 9 : 4, 230);
      Sparkle(g, 26, -8, abs(sin(it * 1.3 + 1)) > 0.6 ? 9 : 4, 190);
      Sparkle(g, 150, -18, 4, 170);
      if (it > 12 && it < 12.9) {
        const ph = (it - 12) / 0.9, x = Snap(50 + ph * 150), y = Snap(-24 + ph * 30);
        Block(g, [255, 244, 200], x, y, 10, 6);
        Block(g, [255, 244, 200, 150], x - 14, y - 3, 14, 4); Block(g, [255, 244, 200, 70], x - 30, y - 6, 16, 3);
      }
    } else if (idle === 'Easel') {
      // He is turned to it. The picture arrives a stroke at a time, and it is of himself.
      const back = it > 18, n = Math.min(7, Math.trunc(it / 2.3));
      Block(g, wood, 12, 130, 5, 60); Block(g, wood, 58, 130, 5, 60); Block(g, wood, 34, 50, 6, 10);
      Block(g, paper, 10, 60, 55, 70);
      Block(g, wood, 5, 130, 65, 6);
      const strokes = [[BodyColor, 24, 84, 26, 20], [BodyColor, 18, 90, 6, 10], [BodyColor, 50, 90, 6, 10],
        [BodyColor, 27, 104, 6, 8], [BodyColor, 41, 104, 6, 8], [EyeColor, 29, 89, 4, 6], [EyeColor, 41, 89, 4, 6]];
      for (let k = 0; k < n; k++) Block(g, strokes[k][0], strokes[k][1], strokes[k][2], strokes[k][3], strokes[k][4]);
      const hy = (back ? 110 : (sin(it * 3) > 0 ? 80 : 90)) + dy;
      if (!back) { Block(g, wood, 50, hy + 12, 14, 4); Block(g, n >= 5 ? EyeColor : BodyColor, 44, hy + 9, 6, 9); }
      Block(g, dark, 60, hy, 30, 30); Block(g, body, 65, hy + 5, 25, 20);
    } else if (idle === 'Cube') {
      // Turned this way and that, the colours changing, until every square is the same.
      const solved = it > 11, tick = sin(it * 5) > 0, lift = !solved ? 0 : (it <= 11.12 ? 10 : 20), cy = 105 - lift + dy;       // held up in two steps
      const hues = [red, blue, yellow, green, paper, orange], turn = Math.trunc(it * 2.2);
      Block(g, [40, 40, 46], 98, cy - 2, 44, 44);
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++)
          Block(g, solved ? green : hues[(c * 7 + r * 13 + turn * (c + 2 * r + 1)) % 6], 100 + c * 14, cy + r * 14, 12, 12);
      Block(g, dark, 70, (solved ? 110 - lift : (tick ? 100 : 110)) + dy, 30, 30);
      Block(g, dark, 140, (solved ? 110 - lift : (tick ? 110 : 100)) + dy, 30, 30);
      if (opts.ink) Block(g, InkColor, 70, (solved ? 130 - lift : (tick ? 120 : 130)) + dy, 10, 10);
    } else if (idle === 'Sweep') {
      // A broom, pushed out and drawn back along the floor in front of him, and a little dust.
      const out = sin(it * 4) > 0, bx = out ? 10 : 30;
      for (let k = 0; k < 6; k++) Block(g, wood, bx + 13 + k * (52 - bx) / 6, 156 - k * 9, 6, 12);
      Block(g, red, bx, 166, 30, 5); Block(g, [226, 190, 100], bx, 171, 30, 19);
      Block(g, dark, 60, 96 + dy, 30, 30); Block(g, body, 65, 101 + dy, 25, 20);
      if (out)
        for (let k = 0; k < 3; k++) {
          const ph = (it * 1.3 + k / 3) % 1.0;
          Block(g, [210, 200, 190, Math.trunc(170 * (1 - ph))], Snap(bx - ph * 10), Snap(178 - ph * 16 - k * 5), 5, 5);
        }
    } else if (idle === 'Boat') {
      const made = it > 9.5, stage = it < 3 ? 0 : (it < 6 ? 1 : 2), tick = sin(it * 6) > 0;
      const by = (made ? -10 : 0) + dy, bx = made && sin(it * 3) > 0 ? 4 : 0;
      if (stage === 0) {
        Block(g, paper, 100, 112 + dy, 40, 30);
        if (it > 2.86) { Block(g, fold, 100, 112 + dy, 10, 10); Block(g, fold, 130, 112 + dy, 10, 10); }      // the corners coming over
      }
      else if (stage === 1) {
        Block(g, paper, 115, 108 + dy, 10, 10); Block(g, paper, 105, 118 + dy, 30, 10); Block(g, paper, 95, 128 + dy, 50, 10);
        Block(g, fold, 119, 108 + dy, 2, 30);
        if (it > 5.86) Block(g, paper, 90, 138 + dy, 60, 5);                                          // opening out into the hull
      } else {
        Block(g, paper, 116 + bx, 104 + by, 8, 26); Block(g, paper, 124 + bx, 112 + by, 14, 10); Block(g, fold, 124 + bx, 122 + by, 8, 6);
        Block(g, paper, 90 + bx, 130 + by, 60, 10); Block(g, fold, 100 + bx, 140 + by, 40, 8);
        if (made) for (let k = 0; k < 3; k++) Block(g, blue, 84 + k * 26 + (bx ? 0 : 6), 150 + by, 14, 4);      // and it sails
      }
      Block(g, dark, 70, (made ? 110 : (tick ? 100 : 110)) + dy, 30, 30);
      Block(g, dark, 140, (made ? 110 : (tick ? 110 : 100)) + dy, 30, 30);
      if (opts.ink) Block(g, InkColor, 70, (made ? 130 : (tick ? 120 : 130)) + dy, 10, 10);
    } else if (idle === 'Write') {
      // He writes with the claw that has the ink on it, which is his left, so it follows the words across the wet page.
      // That is how the ink got there.
      const line = Math.min(4, Math.trunc(it / 2.2)), part = Math.min(1, it % 2.2 / 1.9), done = it > 11, long = [68, 60, 68, 54, 32];
      Block(g, paper, 78, 100 + dy, 84, 62); Block(g, fold, 152, 152 + dy, 10, 10);
      for (let k = 0; k <= line; k++) {
        const w = done || k < line ? long[k] : Math.trunc(long[k] * part / 4) * 4;
        // Words, not a rule: a gap every so often.
        for (let x = 0; x < w; x += 4) if ((x / 4 + k * 3) % 5 !== 4) Block(g, InkColor, 86 + x, 108 + k * 10 + dy, 4, 4);
      }
      Block(g, dark, 150, 118 + dy, 30, 30);
      if (it <= 11.4) {
        const x = 86 + (done ? 32 : Math.trunc(long[line] * part / 4) * 4), y = 108 + line * 10 + (!done && sin(it * 14) > 0 ? 0 : 2) + dy;
        Block(g, dark, x - 24, y + 4, 30, 30); Block(g, InkColor, x - 4, y + 4, 10, 10);
      }
    } else if (idle === 'Globe') {
      const shaking = it > 1 && it < 3, jolt = shaking ? (sin(it * 22) > 0 ? 10 : -10) : 0, x = 90 + jolt, y = 92 + dy;
      const glass = [84, 118, 172], shine = [214, 230, 250], snow = [240, 244, 252], stand = [150, 100, 60];
      Block(g, glass, x + 10, y, 40, 5); Block(g, glass, x + 5, y + 5, 50, 5); Block(g, glass, x, y + 10, 60, 30); Block(g, glass, x + 5, y + 40, 50, 5);
      Block(g, snow, x + 5, y + 37, 50, 8);
      // Somebody very like him lives in there.
      Block(g, BodyColor, x + 22, y + 22, 18, 12); Block(g, BodyColor, x + 18, y + 26, 26, 4);
      Block(g, BodyColor, x + 23, y + 34, 4, 5); Block(g, BodyColor, x + 35, y + 34, 4, 5);
      Block(g, EyeColor, x + 25, y + 25, 3, 4); Block(g, EyeColor, x + 34, y + 25, 3, 4);
      if (it > 1)
        for (let k = 0; k < 18; k++) {
          const at = (k * 37 % 18) / 18, wide = 6 + (k * 23) % 46;
          let fx, fy;
          if (shaking) { const j = Math.trunc(it * 11) + k; fx = 6 + (j * 29) % 46; fy = 8 + (j * 17) % 28; }                // everywhere at once
          else { fy = 6 + at * 24 + (it - 3) * (3 + k % 4); fx = wide + sin(it * 1.6 + k) * 3; if (fy > 34) continue; }      // and down it comes
          Block(g, snow, x + Math.trunc(fx), y + Math.trunc(fy), 3, 3);
        }
      Block(g, shine, x + 8, y + 10, 4, 14); Block(g, shine, x + 12, y + 7, 6, 3);
      Block(g, stand, x + 5, y + 45, 50, 10); Block(g, [112, 72, 44], x + 5, y + 51, 50, 4);
      Block(g, dark, x - 20, y + 25, 30, 30); Block(g, dark, x + 50, y + 25, 30, 30);
      if (opts.ink) Block(g, InkColor, x - 20, y + 45, 10, 10);
    } else if (idle === 'Gift') {
      const shake = it > 2.4 && it < 6.4, away = it > 8.4, up = shake ? 20 : (it > 2.2 && it <= 2.4) || (it >= 6.4 && it < 6.6) ? 10 : 0;
      const jolt = shake && it % 2 < 1.4 ? (sin(it * 18) > 0 ? 6 : -6) : 0;          // a shake, then listening, then another
      const x = (away ? 190 : 90) + jolt, y = away ? 150 : 106 - up + dy, ribbon = [250, 208, 60];
      Block(g, red, x, y, 60, 40); Block(g, [190, 52, 64], x, y + 32, 60, 8);
      Block(g, ribbon, x + 25, y, 10, 40); Block(g, ribbon, x, y + 14, 60, 8);
      Block(g, ribbon, x + 14, y - 10, 12, 10); Block(g, ribbon, x + 34, y - 10, 12, 10); Block(g, [214, 168, 40], x + 26, y - 6, 8, 6);
      if (!away) {
        Block(g, dark, x - 20, y + 10, 30, 30); Block(g, dark, x + 50, y + 10, 30, 30);
        if (opts.ink) Block(g, InkColor, x - 20, y + 30, 10, 10);
      }
    } else return false;
    return true;
  }

  function DrawArm(g, c, px, py, degrees, inked) {
    g.save();
    g.translate(px, py);
    g.rotate(degrees * RAD);
    Part(g, c, -13, -10, 26, 34, 8);
    if (inked) Smudge(g, -8, 9, 16, 12);            // at the tip, whichever way the arm is turned
    g.restore();
  }

  function DrawEyes(g, mood, t, dy) {
    const ec = style === 'Outline' ? accent : EyeColor;
    const ex = [eyeL, eyeR];
    const cy = 91 + dy;
    if (mood === 'Happy' || mood === 'Done' || mood === 'Sleepy' || mood === 'Offline') {
      for (const x of ex) {
        if (mood === 'Offline') Line(g, ec, 7, x - 9, cy + 2, x + 9, cy + 2, 'round');
        else if (mood === 'Sleepy') Arc(g, ec, 7, x - 11, cy - 12, 22, 20, 20, 140, 'round');     // closed, curving down
        else Arc(g, ec, 7, x - 11, cy - 4, 22, 22, 200, 140, 'round');                            // smiling, curving up
      }
      return;
    }

    let w = 14, h = 30, gx = 0, gy = 0;
    if (mood === 'Attention') { w = 17; h = 35; }
    else {
      if (t % 4.2 < 0.13) h = 4;                                    // blink
      if (mood === 'Working') { gy = 5; gx = sin(t * 2.5) * 5; }
      else {
        const look = t % 11.0;                                      // glance sideways now and then
        if (look > 8.5) gx = sin((look - 8.5) / 2.5 * PI) * ((Math.trunc(t / 11.0) % 2 === 0) ? 7 : -7);
      }
      if (!isNaN(forcedGaze)) { gx = forcedGaze; gy = forcedGazeY; }
    }
    for (let i = 0; i < 2; i++) {
      const x = ex[i];
      if (i === hiddenEye) continue;
      if (i === closedEye) { Line(g, ec, 6, x - 8, cy + 2, x + 8, cy + 2, 'round'); continue; }
      Fill(g, ec, x - w / 2 + gx, cy - h / 2 + gy, w, h, 5);
      if (style === 'Stitched' && h > 8)                            // a button-eye glint
        Ellipse(g, [255, 255, 255, 215], x - w / 2 + gx + 2.5, cy - h / 2 + gy + 3.5, 5, 6);
    }
  }

  function DrawPixelEyes(g, mood, t, dy) {
    // Square eyes set wide apart and high on the face, as on the real plush.
    const centers = [eyeL, eyeR];
    const top = 70 + dy;
    for (let i = 0; i < 2; i++) {
      const c = centers[i];
      if (i === hiddenEye) continue;
      if (i === closedEye) { Block(g, EyeColor, c - 10, top + 10, 20, 10); continue; }
      if (drowsy) { Block(g, EyeColor, c - 10, top + 10, 20, 10); continue; }       // the lids half-way down
      if (mood === 'Offline') Block(g, EyeColor, c - 20, top + 10, 40, 10);
      else if (mood === 'Sleepy') {                                 // a shallow cup: closed
        Block(g, EyeColor, c - 20, top, 10, 10);
        Block(g, EyeColor, c + 10, top, 10, 10);
        Block(g, EyeColor, c - 10, top + 10, 20, 10);
      } else if (mood === 'Happy' || mood === 'Done') {             // a little arch: smiling
        Block(g, EyeColor, c - 10, top, 20, 10);
        Block(g, EyeColor, c - 20, top + 10, 10, 10);
        Block(g, EyeColor, c + 10, top + 10, 10, 10);
      } else if (mood === 'Attention') { Block(g, EyeColor, c - 10, top - 10, 20, 30); if (opts.shade) Block(g, Glint, mirrored ? c + 5 : c - 10, top - 10, 5, 5); }
      else {
        let h = 20, gx = 0, gy = 0;
        if (t % 4.2 < 0.13) { h = 10; gy = 10; }
        else if (mood === 'Working') {
          gy = 10;
          const s = sin(t * 2.5);
          gx = s > 0.4 ? 10 : (s < -0.4 ? -10 : 0);
        } else {
          const look = t % 11.0;
          if (look > 9.0 && look < 10.5) gx = (Math.trunc(t / 11.0) % 2 === 0) ? 10 : -10;
        }
        if (!isNaN(forcedGaze)) {
          gx = forcedGaze > 3 ? 10 : (forcedGaze < -3 ? -10 : 0);
          if (h > 10) gy = forcedGazeY < -3 ? -10 : 0;
          if (forcedGazeY > 3) { gx = 5; gy = h > 10 ? 5 : 15; }
        }
        Block(g, EyeColor, c - 10 + gx, top + gy, 20, h);
        if (opts.shade && h > 10) Block(g, Glint, (mirrored ? c + 5 : c - 10) + gx, top + gy, 5, 5);      // a small highlight
      }
    }
  }

  return { W, H, Draw, Fill, css, round, opts, CelebrateLength };
})();

// How long each activity runs before it loops (the app's DEMO_LOOP).
const LOOP = { Stretch: 3.5, Yawn: 3.5, Dance: 14, Juggle: 14, Plant: 18, Coffee: 20, Game: 26, Laptop: 15.5,
  March: 9, Think: 9, Caught: 1.4, Celebrate: 2.2, Wave: 2.4,
  Yoyo: 12, Bubbles: 14, Balloon: 16, Skip: 10, Snack: 12, Butterfly: 14, Plane: 10, Knit: 18,
  Duck: 16, Fish: 22, Telescope: 18, Easel: 22, Cube: 14, Sweep: 12, Boat: 14, Write: 14, Globe: 16, Gift: 12.5,
  Tap: 2.4, Claw: 2.6, Tilt: 2.2, Sneeze: 2.0, Nod: 3.0, Hourglass: 9, Search: 6.5, Ponder: 9 };

window.ClawdMascot = { Mascot, MOODS, IDLES, LOOP };
})();
