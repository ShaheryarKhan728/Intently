// Nook: every product is drawn in code from its catalogue row (kind, colour, material and size),
// so the demo needs no photos. Units are metres; each piece stands on y = 0 and is centred on x and z.
import * as T from "three";
import { RoundedBoxGeometry } from "three";

const WOOD = { oak: "#c9a06a", walnut: "#6e4a33", teak: "#8d6844" };
const COLOR = {
  grey: "#9c9b97", cream: "#ebe3d3", green: "#4c6b55", blue: "#41597d", brown: "#7a5238", beige: "#cdb89b",
  natural: "#c9a06a", orange: "#c4653f", black: "#262626", white: "#f0eee9", pink: "#d6a3a0", gold: "#c9a24f",
};
const ACCENT = { grey: "#c96f4a", cream: "#4c6b55", green: "#e8dcc6", blue: "#e5d2b0", brown: "#e8dcc6", beige: "#41597d", natural: "#e8dcc6", orange: "#e8dcc6", black: "#c9a24f", white: "#9b8a72", pink: "#f3ece3" };
const SOFT = new Set(["linen", "boucle", "velvet", "cotton", "wool", "performance fabric", "leather", "mesh"]);

import { normal, grain, marble, rugTex } from "./tex.js";

// ------------------------------------------------------------------ materials that behave like the real thing
// Each surface gets physically based settings: fabrics have sheen and a weave, wood has grain, metal reflects
// the room, leather has a soft clear coat. Normal maps are real CC0 scans, so light catches the texture.
const mats = new Map();
const SURF = {
  linen: { n: "n0004", rep: 5, ns: 0.55, rough: 0.92, sheen: 0.55, sr: 0.8 },
  cotton: { n: "n0021", rep: 6, ns: 0.5, rough: 0.9, sheen: 0.5, sr: 0.8 },
  wool: { n: "n0018", rep: 5, ns: 0.7, rough: 0.95, sheen: 0.6, sr: 0.85 },
  "performance fabric": { n: "n0018", rep: 7, ns: 0.45, rough: 0.9, sheen: 0.45, sr: 0.75 },
  boucle: { n: "n0027", rep: 7, ns: 1.3, rough: 0.98, sheen: 0.7, sr: 0.9 },
  velvet: { n: "n0021", rep: 4, ns: 0.18, rough: 0.62, sheen: 1, sr: 0.32 },
  mesh: { n: "n0018", rep: 9, ns: 0.6, rough: 0.85, sheen: 0.2, sr: 0.7 },
  leather: { n: "n0015", rep: 3, ns: 0.45, rough: 0.48, clear: 0.25 },
  rattan: { n: "n0016", rep: 5, ns: 1.1, rough: 0.9 },
};
function mat(color, { rough = 0.8, metal = 0, emissive = null, ei = 0, side, kind = "" } = {}) {
  const key = [color, rough, metal, emissive, ei, side, kind].join();
  if (mats.has(key)) return mats.get(key);
  const sf = SURF[kind];
  let m;
  if (sf) {
    const c = new T.Color(color);
    m = new T.MeshPhysicalMaterial({ color: c, roughness: sf.rough, normalMap: normal(sf.n, sf.rep), normalScale: new T.Vector2(sf.ns, sf.ns) });
    if (sf.sheen) { m.sheen = sf.sheen; m.sheenRoughness = sf.sr; m.sheenColor = c.clone().offsetHSL(0, -0.05, 0.18); }
    if (sf.clear) { m.clearcoat = sf.clear; m.clearcoatRoughness = 0.55; }
  } else if (kind === "wood" || kind === "lacquer") {
    m = new T.MeshPhysicalMaterial({ map: grain(color), roughness: kind === "lacquer" ? 0.32 : 0.58, normalMap: normal("n0019", 2), normalScale: new T.Vector2(0.25, 0.25), clearcoat: kind === "lacquer" ? 0.6 : 0.08, clearcoatRoughness: 0.4 });
  } else if (kind === "marble") {
    m = new T.MeshPhysicalMaterial({ map: marble(), roughness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.15 });
  } else if (kind === "ceramic") {
    m = new T.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2, normalMap: normal("n0006", 2), normalScale: new T.Vector2(0.15, 0.15) });
  } else {
    m = new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  }
  if (emissive) { m.emissive = new T.Color(emissive); m.emissiveIntensity = ei; }
  if (side) m.side = side;
  mats.set(key, m);
  return m;
}

export function size(p) {
  const n = String(p.attributes?.size || "").match(/\d+(\.\d+)?/g)?.map(Number) || [];
  return { w: (n[0] || 60) / 100, d: (n[1] || 60) / 100, h: (n[2] || 60) / 100 };
}

// the look of a product: its main surface, its frame (legs, top) and how it feels
export function look(p) {
  const material = p.attributes?.material || "", color = p.attributes?.color || p.colors?.[0] || "grey";
  const wood = WOOD[material];
  const main = wood || COLOR[color] || "#999";
  const soft = SOFT.has(material);
  const metal = material === "steel" || material === "brass";
  const kind = SURF[material] ? material : wood ? "wood" : material === "lacquered wood" ? "lacquer" : material === "marble" ? "marble" : material === "ceramic" ? "ceramic" : "";
  const dark = color === "black" || material === "steel", brass = material === "brass" || color === "gold";
  const frameHex = dark ? "#1e1e1e" : brass ? "#b8913f" : wood || (soft ? "#9a7650" : main);
  const mainM = metal ? mat(material === "brass" ? "#b8913f" : main, { rough: 0.28, metal: 1 }) : mat(main, { rough: 0.8, kind });
  const frame = dark || brass ? mat(frameHex, { rough: brass ? 0.26 : 0.4, metal: 1 }) : mat(frameHex, { kind: "wood" });
  return { main: mainM, frame, hex: main, soft, material, color, kind };
}

const rbox = (w, h, d, r, m) => { const g = new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); return new T.Mesh(g, m); };
// an upholstered cushion: rounded, then filled so the top domes, the sides bulge and the middle sags a touch,
// the way a stuffed cushion does. `face` says which way is up for the dome: "y" for seats, "z" for backs.
const geoCache = new Map();
function cushion(w, h, d, r, m, { puff = 0.35, face = "y", seed = 0 } = {}) {
  const key = [w, h, d, r, puff, face, seed].map((v) => (typeof v === "number" ? v.toFixed(3) : v)).join();
  let g = geoCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 7, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
    const pos = g.attributes.position, hw = w / 2, hh = h / 2, hd = d / 2;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const u = x / hw, v = y / hh, q = z / hd;
      if (face === "y") {
        const dome = (1 - u * u * u * u) * (1 - q * q * q * q);
        if (y > 0) y += puff * h * 0.45 * dome * Math.min(1, v * 1.4);
        const bulge = (1 - v * v) * 0.06 * h;
        x += Math.sign(x) * bulge * (1 - q * q); z += Math.sign(z) * bulge * (1 - u * u);
        y -= 0.012 * h * Math.sin((u + seed) * 3.1) * (y > 0 ? 1 : 0);
      } else {
        const dome = (1 - u * u * u * u) * (1 - v * v * v * v);
        if (z > 0) z += puff * d * 0.5 * dome * Math.min(1, q * 1.4);
        const bulge = (1 - q * q) * 0.05 * d;
        x += Math.sign(x) * bulge * (1 - v * v); y += Math.sign(y) * bulge * (1 - u * u);
      }
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    geoCache.set(key, g);
  }
  return new T.Mesh(g, m);
}
// a scatter cushion: a square pillow with full corners pulled in
function pillow(s, m, depth = 0.14) {
  const g = new T.SphereGeometry(1, 40, 24), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const sq = (t) => Math.sign(t) * Math.pow(Math.abs(t), 0.42); // squarish in x and y, flat in z
    x = sq(x) * s / 2; y = sq(y) * s / 2; z = z * depth / 2 * (1 - 0.55 * Math.max(Math.abs(pos.getX(i)), Math.abs(pos.getY(i))) ** 3);
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return new T.Mesh(g, m);
}
const box = (w, h, d, m) => new T.Mesh(new T.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, seg = 28) => new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
// a round top with a softly rounded edge, centred like a cylinder
const disc = (r, t, m) => { const e = Math.min(0.008, t / 3), pts = [[0, -t / 2], [r - e, -t / 2], [r - e * 0.3, -t / 2 + e * 0.3], [r, -t / 2 + e], [r, t / 2 - e], [r - e * 0.3, t / 2 - e * 0.3], [r - e, t / 2], [0, t / 2]]; return new T.Mesh(new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), 64), m); };
function legs(g, w, d, h, m, { inset = 0.06, r = 0.018, taper = 0.7 } = {}) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(cyl(r * taper, r, h, m, 12), sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset)));
}

// ------------------------------------------------------------------ builders, one per kind of product
function sofa(p, L, { corner = false } = {}) {
  const g = new T.Group(); let { w, d, h } = size(p);
  if (corner) { d = 0.95; w = Math.min(w, 2.5); }
  const leg = 0.1, seatH = 0.44, arm = 0.16, back = 0.2;
  g.add(at(rbox(w, seatH - leg, d, 0.06, L.main), 0, leg + (seatH - leg) / 2, 0));
  g.add(at(cushion(w, h - seatH + 0.06, back, 0.08, L.main, { face: "z", puff: 0.15 }), 0, seatH + (h - seatH) / 2 - 0.03, -d / 2 + back / 2));
  for (const s of [-1, 1]) g.add(at(cushion(arm, 0.62 - leg, d, 0.07, L.main, { puff: 0.25 }), s * (w / 2 - arm / 2), leg + (0.62 - leg) / 2, 0));
  const n = w > 1.8 ? 3 : 2, cw = (w - arm * 2) / n;
  for (let i = 0; i < n; i++) g.add(at(cushion(cw - 0.012, 0.14, d - back - 0.03, 0.05, L.main, { puff: 0.4, seed: i }), -w / 2 + arm + cw * (i + 0.5), seatH + 0.05, back / 2));
  for (let i = 0; i < n; i++) { const c = at(cushion(cw - 0.04, 0.4, 0.16, 0.07, L.main, { face: "z", puff: 0.45 }), -w / 2 + arm + cw * (i + 0.5), seatH + 0.3, -d / 2 + back + 0.075); c.rotation.x = -0.2; g.add(c); }
  // two scatter cushions in a contrasting cloth
  const accent = mat(ACCENT[L.color] || "#d9cbb4", { kind: "linen" });
  for (const s of [-1, 1]) { const pl = at(pillow(0.44, accent), s * (w / 2 - arm - 0.26), seatH + 0.32, -d / 2 + back + 0.2); pl.rotation.set(-0.3, s * 0.25, s * 0.12); g.add(pl); }
  if (corner) {
    const cd = 0.85;
    g.add(at(rbox(0.85, seatH - leg + 0.14, cd, 0.06, L.main), w / 2 - 0.43, leg + (seatH - leg + 0.14) / 2, d / 2 + cd / 2 - 0.02));
  }
  legs(g, w, d, leg, L.frame, { inset: 0.08 });
  return g;
}
function armchair(p, L) {
  const g = new T.Group(); const { w, d, h } = size(p); const leg = 0.14, seat = 0.44;
  if (L.material === "rattan") {
    const shell = new T.Mesh(new T.SphereGeometry(w / 2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(L.hex, { rough: 0.95, side: T.DoubleSide }));
    shell.scale.set(1, (h - leg) / (w / 2) * 0.9, d / w); shell.rotation.x = Math.PI; shell.position.y = h * 0.92;
    const rim = at(cyl(w / 2, w / 2.4, 0.18, mat(L.hex, { rough: 0.95 })), 0, seat - 0.04, 0);
    g.add(rim, at(cyl(w / 2.3, w / 2.3, 0.1, mat(COLOR.cream)), 0, seat + 0.06, 0));
    const back = new T.Mesh(new T.CylinderGeometry(w / 2, w / 2.2, h - seat, 32, 1, true, Math.PI * 0.6, Math.PI * 0.8), mat(L.hex, { rough: 0.95, side: T.DoubleSide }));
    back.position.y = seat + (h - seat) / 2; g.add(back);
    legs(g, w * 0.7, d * 0.7, seat - 0.1, mat(WOOD.oak, { rough: 0.7 }), { inset: 0.02 });
    return g;
  }
  const swivel = /swivel/i.test(p.title);
  const base = swivel ? 0.12 : leg;
  g.add(at(rbox(w, seat - base, d, 0.07, L.main), 0, base + (seat - base) / 2, 0));
  g.add(at(cushion(w, h - seat + 0.08, 0.18, 0.08, L.main, { face: "z", puff: 0.3 }), 0, seat + (h - seat) / 2 - 0.04, -d / 2 + 0.09));
  for (const s of [-1, 1]) g.add(at(cushion(0.13, 0.26, d - 0.1, 0.06, L.main, { puff: 0.3 }), s * (w / 2 - 0.065), seat + 0.1, 0.03));
  g.add(at(cushion(w - 0.26, 0.13, d - 0.2, 0.05, L.main, { puff: 0.45 }), 0, seat + 0.045, 0.06));
  if (L.soft) { const pl = at(pillow(0.38, mat(ACCENT[L.color] || "#d9cbb4", { kind: "linen" })), 0.02, seat + 0.27, -d / 2 + 0.26); pl.rotation.set(-0.28, 0.1, 0.08); g.add(pl); }
  if (swivel) { g.add(at(cyl(0.05, 0.05, base, L.frame), 0, base / 2, 0), at(cyl(w * 0.36, w * 0.38, 0.03, L.frame), 0, 0.015, 0)); }
  else legs(g, w, d, leg, L.frame);
  return g;
}
function table(p, L, { coffee = false, side = false } = {}) {
  const g = new T.Group(); const { w, d, h } = size(p);
  const round = w === d || /round/i.test(p.title);
  const top = L.material === "marble" ? L.main : L.material === "steel" ? L.main : L.main;
  const t = 0.035;
  if (side) {
    for (const [s, k] of [[1, 1], [0.78, -1]]) {
      const r = w / 2 * s, hh = h * (s === 1 ? 1 : 0.86);
      g.add(at(disc(r, t, top), k * 0.16, hh - t / 2, k * 0.05));
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; g.add(at(cyl(0.012, 0.014, hh - t, L.frame, 10), k * 0.16 + Math.cos(a) * r * 0.75, (hh - t) / 2, k * 0.05 + Math.sin(a) * r * 0.75)); }
    }
    return g;
  }
  if (round) {
    g.add(at(disc(w / 2, t, top), 0, h - t / 2, 0));
    if (coffee) g.add(at(disc(w / 2 - 0.06, 0.02, top), 0, 0.12, 0));
    if (coffee || w < 1) for (let i = 0; i < (coffee ? 4 : 1); i++) {
      if (!coffee) { g.add(at(cyl(0.05, 0.06, h - t, L.frame), 0, (h - t) / 2, 0), at(cyl(w * 0.28, w * 0.3, 0.03, L.frame), 0, 0.015, 0)); break; }
      const a = i * Math.PI / 2 + Math.PI / 4; g.add(at(cyl(0.02, 0.022, h - t, L.frame, 12), Math.cos(a) * (w / 2 - 0.08), (h - t) / 2, Math.sin(a) * (w / 2 - 0.08)));
    } else legs(g, w * 0.7, w * 0.7, h - t, L.frame);
    return g;
  }
  if (L.material === "marble") {
    g.add(at(rbox(w, t + 0.01, d, 0.01, top), 0, h - t / 2, 0));
    const m = L.frame; const s = 0.018;
    for (const sx of [-1, 1]) { g.add(at(box(s, h - t, s, m), sx * (w / 2 - 0.05), (h - t) / 2, -d / 2 + 0.05), at(box(s, h - t, s, m), sx * (w / 2 - 0.05), (h - t) / 2, d / 2 - 0.05), at(box(s, s, d - 0.1, m), sx * (w / 2 - 0.05), 0.08, 0)); }
    return g;
  }
  g.add(at(rbox(w, t, d, 0.012, top), 0, h - t / 2, 0));
  g.add(at(box(w - 0.12, 0.07, d - 0.12, L.frame), 0, h - t - 0.035, 0));
  legs(g, w, d, h - t, L.frame, { inset: 0.05, r: 0.026, taper: 0.75 });
  return g;
}
function chair(p, L) {
  const g = new T.Group(); const { w, d, h } = size(p); const seat = 0.46;
  const metal = L.material === "steel";
  const fr = metal ? L.main : L.frame;
  if (metal) {
    g.add(at(cyl(w / 2, w / 2, 0.02, L.main), 0, seat, 0));
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.add(at(cyl(0.01, 0.012, seat, fr, 8), Math.cos(a) * w * 0.38, seat / 2, Math.sin(a) * w * 0.38)); }
    const back = new T.Mesh(new T.TorusGeometry(w * 0.4, 0.012, 8, 32, Math.PI), fr); back.position.set(0, h - w * 0.4 - 0.02, -d * 0.4); g.add(back);
    for (const s of [-1, 1]) g.add(at(cyl(0.01, 0.01, h - seat - w * 0.4, fr, 8), s * w * 0.4, seat + (h - seat - w * 0.4) / 2, -d * 0.4));
    return g;
  }
  g.add(at(rbox(w, L.soft ? 0.09 : 0.035, d - 0.02, L.soft ? 0.04 : 0.01, L.main), 0, seat, 0));
  const bk = at(rbox(w - 0.02, L.soft ? 0.36 : 0.12, L.soft ? 0.07 : 0.025, L.soft ? 0.03 : 0.01, L.main), 0, L.soft ? h - 0.2 : h - 0.08, -d / 2 + 0.04);
  bk.rotation.x = -0.1; g.add(bk);
  legs(g, w, d, seat - 0.02, fr, { inset: 0.035, r: 0.016 });
  for (const s of [-1, 1]) g.add(at(box(0.025, h - seat, 0.025, fr), s * (w / 2 - 0.035), seat + (h - seat) / 2 - 0.02, -d / 2 + 0.035));
  return g;
}
function stool(p, L) {
  const g = new T.Group(); const { w, h } = size(p);
  if (L.soft) { // a round pouf: a drum that bulges at the middle, piped at top and bottom, with a button at the centre
    const r = w / 2, pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24, y = t * h; const bul = Math.sin(Math.PI * t) * 0.045 * w; const edge = Math.min(1, t * 9, (1 - t) * 9); pts.push(new T.Vector2((r - 0.02) * (0.9 + 0.1 * edge) + bul, y)); }
    const top = []; for (let i = 0; i <= 16; i++) { const t = i / 16; top.push(new T.Vector2((r - 0.02) * (1 - t), h + Math.sin(Math.PI * Math.min(1, t * 1.6) / 2) * 0.03 - t * t * 0.012)); }
    g.add(new T.Mesh(new T.LatheGeometry([new T.Vector2(0, 0), ...pts, ...top.slice(1)], 64), L.main));
    for (const y of [0.012, h - 0.004]) { const pipe = new T.Mesh(new T.TorusGeometry(r - 0.02 + (y < 0.1 ? -0.002 : 0), 0.009, 8, 80), L.main); pipe.rotation.x = Math.PI / 2; pipe.position.y = y; g.add(pipe); }
    g.add(at(new T.Mesh(new T.SphereGeometry(0.014, 12, 8), L.main), 0, h + 0.012, 0));
    return g;
  }
  g.add(at(cyl(w / 2, w / 2, 0.04, L.main), 0, h - 0.02, 0));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const l = at(cyl(0.014, 0.018, h, L.frame, 10), Math.cos(a) * w * 0.36, h / 2, Math.sin(a) * w * 0.36); l.rotation.z = -Math.cos(a) * 0.06; l.rotation.x = Math.sin(a) * 0.06; g.add(l); }
  g.add(at(new T.Mesh(new T.TorusGeometry(w * 0.37, 0.01, 6, 32), L.frame), 0, h * 0.35, 0)); g.children.at(-1).rotation.x = Math.PI / 2;
  return g;
}
function bench(p, L) {
  const g = new T.Group(); const { w, d, h } = size(p);
  const teak = L.material === "teak";
  const sh = teak ? 0.45 : h;
  for (let i = 0; i < (teak ? 5 : 1); i++) g.add(at(rbox(w, 0.035, teak ? d / 5 - 0.01 : d, 0.008, L.main), 0, sh - 0.018, teak ? -d / 2 + d / 10 + i * d / 5 : 0));
  if (teak) { for (let i = 0; i < 4; i++) g.add(at(rbox(w, 0.06, 0.025, 0.008, L.main), 0, sh + 0.12 + i * 0.09, -d / 2)); }
  else g.add(at(rbox(w - 0.06, 0.025, d - 0.04, 0.005, L.main), 0, 0.14, 0));
  legs(g, w, d, sh - 0.035, L.frame, { inset: 0.05, r: 0.022, taper: 0.9 });
  return g;
}
function bookshelf(p, L) {
  const g = new T.Group(); const { w, d, h } = size(p); const t = 0.022;
  for (const s of [-1, 1]) g.add(at(box(t, h, d, L.main), s * (w / 2 - t / 2), h / 2, 0));
  const n = Math.max(3, Math.round(h / 0.38));
  const books = ["#b9553d", "#3f5b4d", "#d9c7a5", "#24374f", "#e8e1d4", "#8a6a3b", "#5e5e63"];
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const y = 0.04 + i * (h - 0.06) / n;
    g.add(at(box(w - t * 2, t, d, L.main), 0, y, 0));
    if (i < n) {
      let x = -w / 2 + t + 0.02; const lim = w / 2 - t - 0.04; const gap = (h - 0.06) / n - t;
      while (x < lim * (0.35 + ((i * 37) % 5) / 10)) {
        const bw = 0.022 + ((k * 13) % 7) / 300, bh = gap * (0.62 + ((k * 29) % 9) / 40);
        g.add(at(box(bw, bh, d * 0.72, mat(books[k % books.length])), x + bw / 2, y + t / 2 + bh / 2, 0)); x += bw + 0.003; k++;
      }
    }
  }
  if (h < 1.4) g.position.y = 0.35; // a wall unit hangs at desk height
  return g;
}
function sideboard(p, L) {
  const g = new T.Group(); const { w, d, h } = size(p); const leg = 0.16;
  g.add(at(rbox(w, h - leg, d, 0.015, L.main), 0, leg + (h - leg) / 2, 0));
  const n = Math.max(2, Math.round(w / 0.45));
  const line = mat("#2a1d14", { rough: 0.9 });
  for (let i = 1; i < n; i++) g.add(at(box(0.006, h - leg - 0.06, 0.004, line), -w / 2 + (w * i) / n, leg + (h - leg) / 2, d / 2 + 0.001));
  for (let i = 0; i < n; i++) g.add(at(box(0.04, 0.012, 0.012, L.frame === L.main ? mat("#2a1d14") : L.frame), -w / 2 + w * (i + 0.5) / n, leg + (h - leg) * 0.62, d / 2 + 0.006));
  legs(g, w, d, leg, L.frame, { inset: 0.08, r: 0.022 });
  return g;
}
function nightstand(p, L) {
  const g = sideboard({ ...p, attributes: { ...p.attributes, size: p.attributes.size } }, L);
  return g;
}
function bed(p, L) {
  const g = new T.Group(); const { w, d, h } = size(p);
  const kids = /kid/i.test(p.title), frameH = kids ? 0.28 : 0.3;
  const body = L.soft ? L.main : L.main;
  g.add(at(rbox(w, frameH, d, 0.03, body), 0, frameH / 2 + 0.06, 0));
  legs(g, w, d, 0.07, L.soft ? mat(WOOD.oak, { rough: 0.7 }) : L.frame, { inset: 0.1, r: 0.03, taper: 1 });
  const hb = L.material === "velvet" ? rbox(w + 0.1, h, 0.14, 0.06, L.main) : rbox(w, h, 0.06, 0.02, body);
  g.add(at(hb, 0, h / 2, -d / 2 + 0.04));
  if (L.material === "velvet") for (let i = 0; i < 5; i++) g.add(at(rbox((w + 0.1) / 5 - 0.02, h - 0.12, 0.05, 0.02, L.main), -w / 2 - 0.05 + (w + 0.1) * (i + 0.5) / 5, h / 2 + 0.03, -d / 2 + 0.12));
  const linen = mat("#f4f1ea", { kind: "cotton" }), duvet = mat(L.color === "white" ? "#b8c7d6" : L.color === "pink" ? "#efe2dc" : L.color === "grey" ? "#e6e1d6" : "#efe9dd", { kind: "linen" });
  g.add(at(cushion(w - 0.06, 0.2, d - 0.12, 0.08, linen, { puff: 0.2 }), 0, frameH + 0.16, 0.03));
  g.add(at(cushion(w - 0.02, 0.08, d * 0.62, 0.04, duvet, { puff: 0.6 }), 0, frameH + 0.27, d * 0.17));
  const np = w > 1.2 ? 2 : 1;
  for (let i = 0; i < np; i++) { const pl = at(pillow(0.5, linen, 0.16), -((w - 0.2) / 2) + ((w - 0.2) / np) * (i + 0.5), frameH + 0.36, -d / 2 + 0.3); pl.scale.set(1.25, 0.75, 1); pl.rotation.x = -1.2; g.add(pl); }
  if (kids) { g.add(at(rbox(0.04, 0.24, d * 0.5, 0.02, body), w / 2 - 0.03, frameH + 0.3, -d * 0.12)); }
  if (/storage/i.test(p.title)) for (const s of [-1, 1]) g.add(at(box(0.004, frameH * 0.5, 0.5, mat("#3a3a3a")), s * (w / 2 + 0.001), frameH / 2 + 0.06, 0.4));
  return g;
}
function desk(p, L) {
  const g = new T.Group(); const { w, d } = size(p); let h = 0.75;
  if (/fold/i.test(p.title)) {
    g.add(at(rbox(w, 1.1, 0.04, 0.01, L.main), 0, 0.55 + 0.4, -d / 2));
    g.add(at(rbox(w, 0.025, d, 0.008, L.main), 0, h, 0));
    for (const s of [-1, 1]) { const b = at(box(0.02, 0.02, d * 0.9, mat("#cfcfcf", { metal: 0.6, rough: 0.4 })), s * (w / 2 - 0.05), h - 0.12, 0); b.rotation.x = -0.6; g.add(b); }
    for (let i = 0; i < 3; i++) g.add(at(box(0.2, 0.012, 0.18, mat(["#b9553d", "#24374f", "#d9c7a5"][i])), -w / 2 + 0.18 + i * 0.22, h + 0.2 + i * 0.002, -d / 2 + 0.11));
    return g;
  }
  const stand = /standing/i.test(p.title);
  if (stand) {
    h = 0.98;
    g.add(at(rbox(w, 0.03, d, 0.01, L.main), 0, h, 0));
    const steel = mat("#2c2c2c", { metal: 0.7, rough: 0.4 });
    for (const s of [-1, 1]) g.add(at(box(0.07, h - 0.015, 0.07, steel), s * (w / 2 - 0.12), (h - 0.015) / 2, 0), at(box(0.07, 0.04, d * 0.9, steel), s * (w / 2 - 0.12), 0.02, 0));
    g.add(at(box(w - 0.3, 0.05, 0.05, steel), 0, h - 0.06, 0));
    return g;
  }
  g.add(at(rbox(w, 0.03, d, 0.01, L.main), 0, h, 0));
  g.add(at(rbox(w * 0.36, 0.1, d - 0.04, 0.008, L.main), w * 0.28, h - 0.065, 0));
  g.add(at(box(0.05, 0.01, 0.01, mat("#2a1d14")), w * 0.28, h - 0.065, d / 2 - 0.01));
  legs(g, w, d, h - 0.015, L.frame, { inset: 0.04, r: 0.02, taper: 0.8 });
  return g;
}
function officeChair(p, L) {
  const g = new T.Group(); const { w } = size(p); const seat = 0.5;
  const dark = mat("#222", { rough: 0.6 }), steel = mat("#3a3a3a", { metal: 0.7, rough: 0.35 });
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; const arm = at(box(0.3, 0.025, 0.04, steel), Math.cos(a) * 0.15, 0.07, Math.sin(a) * 0.15); arm.rotation.y = -a; g.add(arm); g.add(at(new T.Mesh(new T.SphereGeometry(0.03, 12, 8), dark), Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3)); }
  g.add(at(cyl(0.025, 0.03, seat - 0.08, steel), 0, (seat - 0.08) / 2 + 0.07, 0));
  g.add(at(rbox(w * 0.78, 0.08, w * 0.74, 0.035, L.main), 0, seat, 0));
  const back = at(rbox(w * 0.72, 0.56, 0.05, 0.04, mat("#2f2f2f", { rough: 0.9 })), 0, seat + 0.38, -w * 0.36); back.rotation.x = -0.12; g.add(back);
  for (const s of [-1, 1]) g.add(at(box(0.035, 0.2, 0.035, steel), s * w * 0.36, seat + 0.12, 0), at(rbox(0.06, 0.03, 0.24, 0.012, dark), s * w * 0.36, seat + 0.23, 0.02));
  return g;
}
function lampShade(r1, r2, h, m) { const s = new T.Mesh(new T.CylinderGeometry(r1, r2, h, 40, 1, true), m); return s; }
function floorLamp(p, L, lights) {
  const g = new T.Group(); const { h } = size(p);
  const glow = mat(L.material === "linen" ? "#f2e8d5" : "#fff6e6", { rough: 0.9, emissive: "#ffcf8a", ei: 0, side: T.DoubleSide });
  if (/arc/i.test(p.title)) {
    g.add(at(cyl(0.16, 0.17, 0.05, mat("#efeae2", { rough: 0.3 })), 0, 0.025, 0));
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(0, 0.05, 0), new T.Vector3(0, h + 0.25, 0.2), new T.Vector3(0, h - 0.25, 1.05));
    g.add(new T.Mesh(new T.TubeGeometry(curve, 48, 0.012, 8), L.frame));
    const dome = new T.Mesh(new T.SphereGeometry(0.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat("#c9a24f", { metal: 0.85, rough: 0.3, side: T.DoubleSide }));
    dome.position.set(0, h - 0.27, 1.05); g.add(dome);
    const bulb = at(new T.Mesh(new T.SphereGeometry(0.05, 16, 8), glow), 0, h - 0.27, 1.05); g.add(bulb);
    lights.push({ obj: bulb, mat: glow, pos: new T.Vector3(0, h - 0.4, 1.05) });
    g.position.z = -0.5;
    return g;
  }
  g.add(at(cyl(0.14, 0.15, 0.03, L.frame), 0, 0.015, 0), at(cyl(0.012, 0.012, h - 0.3, L.frame, 10), 0, (h - 0.3) / 2, 0));
  const shade = at(lampShade(0.16, 0.2, 0.3, glow), 0, h - 0.15, 0); g.add(shade);
  lights.push({ obj: shade, mat: glow, pos: new T.Vector3(0, h - 0.2, 0) });
  return g;
}
function tableLamp(p, L, lights) {
  const g = new T.Group(); const { w, h } = size(p);
  const glow = mat("#fff4e2", { rough: 0.4, emissive: "#ffcf8a", ei: 0, side: T.DoubleSide });
  if (/desk lamp/i.test(p.title)) {
    g.add(at(cyl(0.08, 0.09, 0.025, L.frame), 0, 0.012, 0));
    const a1 = at(cyl(0.008, 0.008, 0.26, L.frame, 8), 0.04, 0.14, 0); a1.rotation.z = -0.3; g.add(a1);
    const a2 = at(cyl(0.008, 0.008, 0.26, L.frame, 8), 0.14, 0.32, 0); a2.rotation.z = 1.1; g.add(a2);
    const head = at(new T.Mesh(new T.ConeGeometry(0.07, 0.12, 24, 1, true), L.frame), 0.25, 0.36, 0); head.rotation.z = 0.5; g.add(head);
    const b = at(new T.Mesh(new T.SphereGeometry(0.025, 12, 8), glow), 0.27, 0.32, 0); g.add(b);
    lights.push({ obj: b, mat: glow, pos: new T.Vector3(0.28, 0.28, 0) });
    return g;
  }
  g.add(at(cyl(w * 0.18, w * 0.26, h * 0.5, mat("#f3efe8", { rough: 0.2 })), 0, h * 0.25, 0));
  const dome = new T.Mesh(new T.SphereGeometry(w / 2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glow);
  dome.position.y = h * 0.45; dome.scale.y = 1.1; g.add(dome);
  lights.push({ obj: dome, mat: glow, pos: new T.Vector3(0, h * 0.5, 0) });
  return g;
}
function pendant(p, L, lights) {
  const g = new T.Group(); const { w } = size(p); const y = 1.55;
  g.add(at(cyl(0.004, 0.004, 0.9, mat("#222"), 6), 0, y + 0.45 + w * 0.3, 0));
  const glow = mat(L.material === "rattan" ? "#c9a06a" : "#fbf6ec", { rough: 0.95, emissive: "#ffcf8a", ei: 0, side: T.DoubleSide });
  let shade;
  if (L.material === "rattan") { shade = new T.Mesh(new T.SphereGeometry(w / 2, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), glow); shade.material = mat("#c9a06a", { rough: 1, emissive: "#ffb066", ei: 0, side: T.DoubleSide, }); shade.material.wireframe = false; }
  else shade = new T.Mesh(new T.SphereGeometry(w / 2, 32, 20), glow);
  shade.position.y = y; g.add(shade);
  lights.push({ obj: shade, mat: shade.material, pos: new T.Vector3(0, y - 0.1, 0) });
  return g;
}
function rug(p, L) {
  const g = new T.Group(); const { w, d } = size(p);
  const jute = L.material === "jute";
  const m = new T.MeshPhysicalMaterial({ map: rugTex(L.hex, jute), roughness: 1, sheen: jute ? 0.2 : 0.6, sheenRoughness: 0.9, sheenColor: new T.Color(L.hex).offsetHSL(0, 0, 0.15), normalMap: normal(jute ? "n0016" : "n0018", jute ? 6 : 8), normalScale: new T.Vector2(0.8, 0.8) });
  const r = at(rbox(w, 0.014, d, 0.006, m), 0, 0.007, 0); g.add(r);
  if (!jute) { // a short fringe at both ends
    const fm = mat(new T.Color(L.hex).offsetHSL(0, -0.05, 0.12).getStyle(), { rough: 1 });
    for (const s of [-1, 1]) for (let i = 0; i < 60; i++) { const t = at(box(0.006, 0.003, 0.05, fm), -w / 2 + 0.04 + (w - 0.08) * (i / 59), 0.002, s * (d / 2 + 0.022)); t.rotation.y = (i % 5 - 2) * 0.06; g.add(t); }
  }
  g.userData.flat = true;
  return g;
}

// a leaf blade: a narrow, slightly folded and curved strip, shared by every plant
const leafGeo = (() => {
  const g = new T.PlaneGeometry(1, 1, 1, 6), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i) + 0.5; // y 0..1 along the leaf
    const wd = Math.sin(Math.PI * Math.min(1, y * 1.05)) * (1 - y * 0.35);
    pos.setXYZ(i, x * wd, y, -Math.abs(x) * 0.25 * wd - y * y * 0.18);
  }
  g.computeVertexNormals();
  return g;
})();
function leaves(g, n, { at: where, len, wid, mats: ms, seed = 1, spread = 1, droop = 0.6, up = 0.4 }) {
  const r = (() => { let s = seed * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const parts = ms.map((m) => new T.InstancedMesh(leafGeo, m, n));
  const counts = ms.map(() => 0);
  const o = new T.Object3D();
  for (let i = 0; i < n; i++) {
    const [x, y, z] = where(r, i);
    o.position.set(x, y, z);
    o.rotation.set(-Math.PI / 2 + up + (r() - 0.5) * droop, r() * Math.PI * 2, (r() - 0.5) * spread);
    const L = len * (0.7 + r() * 0.5); o.scale.set(wid * (0.8 + r() * 0.4), L, L);
    o.updateMatrix();
    const k = Math.floor(r() * ms.length); parts[k].setMatrixAt(counts[k]++, o.matrix);
  }
  parts.forEach((m, k) => { m.count = counts[k]; m.instanceMatrix.needsUpdate = true; g.add(m); });
}
function plant(p, L) {
  const g = new T.Group(); const { w, h } = size(p);
  const white = L.color === "white";
  const pot = mat(white ? "#ebe6de" : "#b4613f", { kind: white ? "ceramic" : "" , rough: 0.85 });
  const ph = Math.min(0.42, h * 0.32);
  // a tapered pot with a rolled lip, turned on a lathe, and soil
  const prof = [[0, 0], [w * 0.27, 0], [w * 0.31, ph * 0.2], [w * 0.36, ph * 0.92], [w * 0.385, ph * 0.94], [w * 0.385, ph], [w * 0.35, ph], [w * 0.33, ph * 0.9], [0, ph * 0.9]].map(([a, b]) => new T.Vector2(a, b));
  g.add(new T.Mesh(new T.LatheGeometry(prof, 48), pot));
  const soil = mat("#3b2b20", { rough: 1 });
  g.add(at(cyl(w * 0.33, w * 0.33, 0.01, soil, 32), 0, ph * 0.9, 0));
  const leafA = new T.MeshPhysicalMaterial({ color: "#56704a", roughness: 0.55, side: T.DoubleSide, sheen: 0.3, sheenColor: new T.Color("#b8c9a4") });
  const leafB = new T.MeshPhysicalMaterial({ color: "#7d8f68", roughness: 0.6, side: T.DoubleSide, sheen: 0.4, sheenColor: new T.Color("#d4dcc2") });
  const leafC = new T.MeshPhysicalMaterial({ color: "#3f5a3b", roughness: 0.5, side: T.DoubleSide });
  if (/snake/i.test(p.title)) {
    const blade = new T.MeshPhysicalMaterial({ color: "#3d5a3a", roughness: 0.45, side: T.DoubleSide, clearcoat: 0.3 });
    const blade2 = new T.MeshPhysicalMaterial({ color: "#6b7f3e", roughness: 0.45, side: T.DoubleSide, clearcoat: 0.3 });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, r = 0.012 + (i % 3) * 0.018, lh = (h - ph) * (0.6 + ((i * 7) % 5) / 11);
      const b = new T.Mesh(leafGeo, i % 3 ? blade : blade2); b.scale.set(0.07, lh, lh * 0.4);
      b.position.set(Math.cos(a) * r, ph * 0.9, Math.sin(a) * r); b.rotation.set(Math.sin(a) * 0.12, a, Math.cos(a) * 0.14); g.add(b);
    }
    return g;
  }
  // an olive tree: a twisting trunk that splits into branches, each carrying narrow silvery leaves
  const bark = mat("#6a5a48", { kind: "", rough: 1 });
  const trunk = new T.CatmullRomCurve3([[0, ph * 0.9, 0], [0.03, ph + h * 0.15, 0.01], [-0.02, ph + h * 0.32, -0.02], [0.01, ph + h * 0.45, 0.02]].map((v) => new T.Vector3(...v)));
  g.add(new T.Mesh(new T.TubeGeometry(trunk, 24, 0.028, 8), bark));
  const tips = [];
  const branches = 7;
  for (let b = 0; b < branches; b++) {
    const a = b * 2.3 + 0.4, reach = 0.14 + (b % 3) * 0.06, y0 = ph + h * (0.38 + (b % 4) * 0.025), y1 = y0 + h * (0.14 + (b % 3) * 0.06);
    const start = trunk.getPoint(0.75 + (b % 3) * 0.08);
    const end = new T.Vector3(Math.cos(a) * reach, y1, Math.sin(a) * reach);
    const mid = start.clone().lerp(end, 0.5).add(new T.Vector3(0, 0.04, 0));
    const c = new T.CatmullRomCurve3([start, mid, end]);
    g.add(new T.Mesh(new T.TubeGeometry(c, 10, 0.012, 6), bark));
    tips.push(c);
  }
  leaves(g, 900, {
    at: (r) => { const c = tips[Math.floor(r() * tips.length)], t = 0.35 + r() * 0.65, q = c.getPoint(t); return [q.x + (r() - 0.5) * 0.16, q.y + (r() - 0.4) * 0.14, q.z + (r() - 0.5) * 0.16]; },
    len: 0.085, wid: 0.16, mats: [leafA, leafB, leafC], seed: 3, spread: 1.6, droop: 1.8, up: 0.9,
  });
  return g;
}
const icosa = T.IcosahedronGeometry;
function mirror(p, L) {
  const g = new T.Group(); const { w, h } = size(p);
  const glass = new T.MeshStandardMaterial({ color: "#dfe6ea", metalness: 1, roughness: 0.04 });
  if (/round/i.test(p.title)) {
    const ring = new T.Mesh(new T.TorusGeometry(w / 2, 0.018, 12, 64), L.frame);
    const face = new T.Mesh(new T.CircleGeometry(w / 2, 64), glass);
    ring.position.y = face.position.y = 1.35; face.position.z = -0.005; g.add(ring, face);
    return g;
  }
  const f = 0.02, lean = -0.14;
  const fr = new T.Group();
  fr.add(at(box(w, f, f, L.frame), 0, h - f / 2, 0), at(box(w, f, f, L.frame), 0, f / 2, 0), at(box(f, h, f, L.frame), -w / 2 + f / 2, h / 2, 0), at(box(f, h, f, L.frame), w / 2 - f / 2, h / 2, 0));
  fr.add(at(box(w - f * 2, h - f * 2, 0.004, glass), 0, h / 2, 0));
  fr.rotation.x = lean; fr.position.z = 0.1; g.add(fr);
  return g;
}
function outdoorChair(p, L) { return chair({ ...p, attributes: { ...p.attributes, material: "steel" } }, look({ ...p, attributes: { ...p.attributes, material: "steel" } })); }
void icosa;

const BUILD = {
  Sofas: (p, L) => sofa(p, L, { corner: /corner/i.test(p.title) }), "Sofa beds": (p, L) => sofa(p, L), Armchairs: armchair,
  "Coffee tables": (p, L) => table(p, L, { coffee: true }), "Side tables": (p, L) => table(p, L, { side: true }), "Dining tables": (p, L) => table(p, L),
  "Dining chairs": chair, Stools: stool, Benches: bench, Bookshelves: bookshelf, Sideboards: sideboard, Nightstands: nightstand,
  Beds: bed, Desks: desk, "Office chairs": officeChair, "Floor lamps": floorLamp, "Table lamps": tableLamp, "Pendant lamps": pendant,
  Rugs: rug, Plants: plant, Mirrors: mirror, "Outdoor chairs": outdoorChair,
};

// Build a product. lights collects the glowing parts of lamps, so the room can switch them on in the evening.
export function build(p, lights = []) {
  const L = look(p);
  const f = BUILD[p.product_class] || ((q) => { const s = size(q); return at(rbox(s.w, s.h, s.d, 0.03, L.main), 0, s.h / 2, 0); });
  const g = f(p, L, lights);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = !g.userData.flat; o.receiveShadow = true; } });
  g.userData.id = p.id;
  return g;
}
