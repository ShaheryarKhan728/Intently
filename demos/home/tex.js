// Nook's surfaces: real normal maps (CC0, from @pmndrs/assets) for the feel of fabric, wood, leather and plaster,
// and colour maps drawn in code for wood grain, marble and the oak floor, so every piece reads as a material.
import * as T from "three";

const loader = new T.TextureLoader();
const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const rand = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647); // seeded, so pieces look the same on every visit

// a normal map, tiled `rep` times across a face
export function normal(name, rep = 2) {
  return once(`n:${name}:${rep}`, () => {
    const t = loader.load(new URL(`./tex/${name}.webp`, import.meta.url).href);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = T.NoColorSpace; t.anisotropy = 4;
    return t;
  });
}

function canvasTex(w, h, draw, { srgb = true, rep = 1 } = {}) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const t = new T.CanvasTexture(cv);
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8;
  return t;
}
const shade = (hex, f) => { const c = new T.Color(hex); c.offsetHSL(0, 0, f); return `#${c.getHexString()}`; };

// long wood grain in the piece's own tone: fine lines that wander, a few darker bands and pores
export function grain(hex) {
  return once(`g:${hex}`, () => canvasTex(512, 512, (x, w, h) => {
    const r = rand(hex.length * 977 + parseInt(hex.slice(1), 16) % 9973);
    x.fillStyle = hex; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { x.fillStyle = shade(hex, (r() - 0.5) * 0.08) + "55"; x.fillRect(r() * w, 0, 20 + r() * 60, h); }
    for (let i = 0; i < 230; i++) {
      const y0 = r() * h, amp = 2 + r() * 7, f = 0.004 + r() * 0.01, ph = r() * 6;
      x.strokeStyle = r() < 0.6 ? `rgba(40,22,10,${0.05 + r() * 0.12})` : `rgba(255,240,215,${0.04 + r() * 0.07})`;
      x.lineWidth = 0.6 + r() * 1.6; x.beginPath();
      for (let px = 0; px <= w; px += 8) x.lineTo(px, y0 + Math.sin(px * f + ph) * amp + Math.sin(px * f * 3.1) * amp * 0.3);
      x.stroke();
    }
    for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(30,15,5,${r() * 0.12})`; x.fillRect(r() * w, r() * h, 2 + r() * 3, 0.8); }
  }));
}

export function marble() {
  return once("marble", () => canvasTex(1024, 1024, (x, w, h) => {
    const r = rand(42);
    x.fillStyle = "#ebe8e2"; x.fillRect(0, 0, w, h);
    x.filter = "blur(10px)";
    for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(190,185,178,${0.15 + r() * 0.2})`; x.beginPath(); x.ellipse(r() * w, r() * h, 60 + r() * 200, 30 + r() * 90, r() * 3, 0, 7); x.fill(); }
    x.filter = "none";
    for (let v = 0; v < 14; v++) {
      let px = r() * w, py = r() * h; x.strokeStyle = `rgba(110,104,98,${0.25 + r() * 0.45})`; x.lineWidth = 0.6 + r() * 2.4; x.beginPath(); x.moveTo(px, py);
      for (let s = 0; s < 40; s++) { px += 14 + r() * 26; py += (r() - 0.45) * 32; x.lineTo(px % (w + 40), py); }
      x.stroke();
    }
  }));
}

// the oak floor: long planks of slightly different tone, each with its own grain, and fine joints
export function floorMaps() {
  return once("floor", () => {
    const r = rand(7);
    const plan = [];
    const n = 10, bw = 2048 / n;
    for (let i = 0; i < n; i++) { let y = -r() * 900; while (y < 2048) { const len = 700 + r() * 900; plan.push({ x: i * bw, y, w: bw, h: len, t: (r() - 0.5) * 0.07, s: r() }); y += len; } }
    const map = canvasTex(2048, 2048, (x) => {
      x.fillStyle = "#c29a6b"; x.fillRect(0, 0, 2048, 2048);
      for (const p of plan) {
        x.save(); x.beginPath(); x.rect(p.x, p.y, p.w, p.h); x.clip();
        x.fillStyle = shade("#c49b69", p.t); x.fillRect(p.x, p.y, p.w, p.h);
        const q = rand(Math.floor(p.s * 1e6) + 1);
        for (let i = 0; i < 70; i++) {
          const x0 = p.x + q() * p.w, amp = 2 + q() * 6, f = 0.002 + q() * 0.006, ph = q() * 6;
          x.strokeStyle = q() < 0.65 ? `rgba(70,40,15,${0.05 + q() * 0.12})` : `rgba(255,235,200,${0.05 + q() * 0.08})`;
          x.lineWidth = 0.7 + q() * 2; x.beginPath();
          for (let py = p.y; py <= p.y + p.h; py += 10) x.lineTo(x0 + Math.sin(py * f + ph) * amp, py);
          x.stroke();
        }
        if (q() < 0.25) { x.fillStyle = "rgba(80,45,20,.25)"; x.beginPath(); x.ellipse(p.x + q() * p.w, p.y + q() * p.h, 6 + q() * 8, 14 + q() * 20, 0, 0, 7); x.fill(); }
        x.restore();
        x.fillStyle = "rgba(60,35,15,.55)"; x.fillRect(p.x, p.y + p.h - 2, p.w, 2); x.fillRect(p.x, p.y, 2, p.h);
      }
    }, { rep: 1 });
    // satin finish: the planks differ a little in sheen, joints are matt
    const rough = canvasTex(1024, 1024, (x) => {
      x.fillStyle = "#6b6b6b"; x.fillRect(0, 0, 1024, 1024);
      for (const p of plan) { const g = 96 + Math.round(p.t * 600 + p.s * 30); x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(p.x / 2, p.y / 2, p.w / 2, p.h / 2); x.fillStyle = "#d8d8d8"; x.fillRect(p.x / 2, p.y / 2 + p.h / 2 - 1, p.w / 2, 1); x.fillRect(p.x / 2, p.y / 2, 1, p.h / 2); }
    }, { srgb: false });
    return { map, rough };
  });
}

// lime-washed plaster: soft clouds of tone
export function plaster(hex) {
  return once(`p:${hex}`, () => canvasTex(1024, 1024, (x, w, h) => {
    const r = rand(11);
    x.fillStyle = hex; x.fillRect(0, 0, w, h);
    x.filter = "blur(30px)";
    for (let i = 0; i < 40; i++) { x.fillStyle = shade(hex, (r() - 0.5) * 0.03) + "66"; x.beginPath(); x.arc(r() * w, r() * h, 40 + r() * 160, 0, 7); x.fill(); }
    x.filter = "none";
  }, { rep: 2 }));
}

// a woven rug: border, field and a little fibre noise
export function rugTex(hex, jute) {
  return once(`r:${hex}:${jute}`, () => canvasTex(512, 768, (x, w, h) => {
    const r = rand(5);
    if (jute) {
      x.fillStyle = "#c2a170"; x.fillRect(0, 0, w, h);
      for (let yy = 0; yy < h; yy += 6) for (let xx = 0; xx < w; xx += 6) { x.fillStyle = `rgba(${r() < 0.5 ? "90,60,25" : "240,220,180"},${0.12 + r() * 0.18})`; x.fillRect(xx + ((yy / 6) % 2) * 3, yy, 4, 5); }
      x.fillStyle = "rgba(35,30,25,.85)"; for (let i = 0; i < 3; i++) { x.fillRect(0, 60 + i * 12, w, 5); x.fillRect(0, h - 70 - i * 12, w, 5); }
      return;
    }
    x.fillStyle = hex; x.fillRect(0, 0, w, h);
    x.strokeStyle = shade(hex, 0.12); x.lineWidth = 16; x.strokeRect(26, 26, w - 52, h - 52);
    x.strokeStyle = shade(hex, -0.1); x.lineWidth = 4; x.strokeRect(50, 50, w - 100, h - 100);
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${r() * 0.07})`; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  }));
}
