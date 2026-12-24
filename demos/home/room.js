// Nook's room: a cut-away living room drawn with Three.js. At rest it is furnished with pieces from the shop.
// When someone searches, the furniture lifts away and a round turntable rises with the results on it; dragging
// turns it, and the piece facing you is the one being shown. A morning/evening switch dips the room into haze and
// brings it back in the other light, after Solar Fog on MotionSites, made into a room.
import * as T from "three";
import { RoomEnvironment, RoundedBoxGeometry } from "three";
import { build, size } from "./pieces.js";

const ease = (t) => 1 - Math.pow(1 - t, 3);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;

const IDLE = [ // [id, x, z, turn] laid out for the room at rest
  ["nk-039", -0.2, 0.1, 0], ["nk-003", -0.3, -1.85, 0], ["nk-010", -0.25, -0.25, 0], ["nk-033", -2.0, -1.55, 0.6],
  ["nk-042", -2.25, -2.3, 0], ["nk-013", -2.62, 0.1, Math.PI / 2], ["nk-006", 1.45, -0.2, -1.05], ["nk-047", 0.85, 0.75, 0],
  ["nk-035", 1.95, -1.9, 0],
];

export function room(canvas, { reduced = false, onFront = () => {}, onOpen = () => {}, onTime = () => {} } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;

  const scene = new T.Scene();
  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new T.PerspectiveCamera(30, 1, 0.1, 60);
  const world = new T.Group(); scene.add(world);

  // ---------------------------------------------------------------- the room shell
  const plaster = paperTex("#e8ddcf", 0.05), floorTex = planks();
  const wallM = new T.MeshStandardMaterial({ map: plaster, roughness: 0.95 });
  const floor = new T.Mesh(new T.BoxGeometry(6, 0.12, 6), new T.MeshStandardMaterial({ map: floorTex, roughness: 0.6 }));
  floor.position.y = -0.06; floor.receiveShadow = true; world.add(floor);
  const H = 3.1, WIN = { x: 1.15, y: 1.0, w: 1.5, h: 1.55 };
  const back = new T.Group(); world.add(back);
  // back wall with a window hole: four blocks around it
  const wb = (w, h, x, y) => { const m = new T.Mesh(new T.BoxGeometry(w + 0.03, h + 0.03, 0.16), wallM); m.position.set(x, y, -3.08); m.castShadow = m.receiveShadow = true; back.add(m); };
  const L0 = -3.16, R0 = 3;
  wb(WIN.x - WIN.w / 2 - L0, H, (L0 + WIN.x - WIN.w / 2) / 2, H / 2);
  wb(R0 - (WIN.x + WIN.w / 2), H, (WIN.x + WIN.w / 2 + R0) / 2, H / 2);
  wb(WIN.w, WIN.y, WIN.x, WIN.y / 2);
  wb(WIN.w, H - WIN.y - WIN.h, WIN.x, WIN.y + WIN.h + (H - WIN.y - WIN.h) / 2);
  const left = new T.Mesh(new T.BoxGeometry(0.16, H, 6.16), wallM); left.position.set(-3.08, H / 2, -0.08); left.castShadow = left.receiveShadow = true; world.add(left);
  // skirting and the window frame
  const trimM = new T.MeshStandardMaterial({ color: "#f4efe7", roughness: 0.5 });
  const sk1 = new T.Mesh(new T.BoxGeometry(6, 0.09, 0.03), trimM); sk1.position.set(0, 0.045, -2.99); world.add(sk1);
  const sk2 = new T.Mesh(new T.BoxGeometry(0.03, 0.09, 6), trimM); sk2.position.set(-2.99, 0.045, 0); world.add(sk2);
  const winFrame = new T.Group(); winFrame.position.set(WIN.x, WIN.y + WIN.h / 2, -3.0); world.add(winFrame);
  const fb = (w, h, x, y) => { const m = new T.Mesh(new T.BoxGeometry(w, h, 0.07), trimM); m.position.set(x, y, 0); m.castShadow = true; winFrame.add(m); };
  fb(WIN.w + 0.1, 0.06, 0, WIN.h / 2); fb(WIN.w + 0.1, 0.09, 0, -WIN.h / 2); fb(0.06, WIN.h, -WIN.w / 2, 0); fb(0.06, WIN.h, WIN.w / 2, 0); fb(0.04, WIN.h, 0, 0); fb(WIN.w, 0.04, 0, WIN.h * 0.1);
  const sill = new T.Mesh(new T.BoxGeometry(WIN.w + 0.24, 0.04, 0.22), trimM); sill.position.set(WIN.x, WIN.y - 0.02, -2.92); sill.castShadow = true; world.add(sill);
  // the view out of the window: a morning sky and an evening sky, faded by k
  const skyDay = skyTex(["#cfe0ea", "#f3e6d4"], false), skyNight = skyTex(["#16223d", "#46406a"], true);
  const skyM1 = new T.MeshBasicMaterial({ map: skyDay, toneMapped: false }), skyM2 = new T.MeshBasicMaterial({ map: skyNight, transparent: true, opacity: 0, toneMapped: false });
  const sky1 = new T.Mesh(new T.PlaneGeometry(WIN.w * 1.12, WIN.h * 1.12), skyM1), sky2 = new T.Mesh(sky1.geometry, skyM2);
  sky1.position.set(WIN.x, WIN.y + WIN.h / 2, -3.12); sky2.position.copy(sky1.position).z += 0.01; world.add(sky1, sky2);
  // a framed print on the left wall
  const art = new T.Mesh(new T.BoxGeometry(0.03, 0.82, 0.62), new T.MeshStandardMaterial({ map: printTex(), roughness: 0.7 }));
  art.position.set(-2.98, 1.85, -1.55); art.castShadow = true; world.add(art);

  // ---------------------------------------------------------------- light
  const hemi = new T.HemisphereLight("#fff6ea", "#b89c80", 0.9); scene.add(hemi);
  const sun = new T.DirectionalLight("#ffe9c9", 3.2);
  sun.position.set(3.4, 5.2, -9); sun.target.position.set(0.2, 0, -0.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 22 });
  scene.add(sun, sun.target);
  const fill = new T.DirectionalLight("#dfe8ff", 0.5); fill.position.set(6, 6, 6); scene.add(fill);
  const lampA = new T.PointLight("#ffbf75", 0, 6, 1.6); lampA.castShadow = false; scene.add(lampA);
  const lampB = new T.PointLight("#ffbf75", 0, 4, 1.8); scene.add(lampB);
  const spot = new T.SpotLight("#fff1dc", 0, 9, 0.42, 0.7, 1.4); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0005;
  scene.add(spot, spot.target);

  // ---------------------------------------------------------------- the furniture at rest
  const idle = new T.Group(); world.add(idle);
  let idleLights = [];
  function furnish(byId) {
    idle.clear(); idleLights = [];
    for (const [id, x, z, turn] of IDLE) {
      const p = byId.get(id); if (!p) continue;
      const lights = [];
      const g = build(p, lights); g.position.x += x; g.position.z += z; g.rotation.y = turn;
      const holder = new T.Group(); holder.add(g); idle.add(holder);
      for (const l of lights) { idleLights.push({ ...l, holder: g }); }
    }
  }

  // ---------------------------------------------------------------- the turntable for results
  const table = new T.Group(); table.visible = false; world.add(table);
  const deck = new T.Mesh(new T.CylinderGeometry(2.6, 2.68, 0.1, 96), new T.MeshStandardMaterial({ color: "#d8c3a5", roughness: 0.6 }));
  deck.position.y = 0.05; deck.receiveShadow = true; deck.castShadow = true; table.add(deck);
  const ringM = new T.MeshStandardMaterial({ color: "#c4653f", roughness: 0.5 });
  const ring = new T.Mesh(new T.TorusGeometry(2.65, 0.014, 8, 128), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; table.add(ring);
  const spin = new T.Group(); spin.position.y = 0.1; table.add(spin);
  const R = 1.85;
  let items = [], slots = [], slotLights = [];

  // ---------------------------------------------------------------- camera poses
  const camAz = Math.atan2(5.4, 6.4); // where the camera stands, seen from above
  const poses = {
    idle: { pos: new T.Vector3(6.4, 4.0, 7.5), look: new T.Vector3(-0.35, 0.8, -0.6) },
    show: { pos: new T.Vector3(5.6, 2.9, 6.5), look: new T.Vector3(0.75, 0.55, 0.95) },
  };
  let W = 1, Hh = 1, phone = false, offset = 0;
  function resize() {
    const r = canvas.getBoundingClientRect(); W = Math.max(1, r.width); Hh = Math.max(1, r.height);
    phone = W < 760;
    renderer.setSize(W, Hh, false);
    camera.aspect = W / Hh;
    camera.fov = phone ? (W / Hh < 0.7 ? 46 : 38) : 30;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();

  // ---------------------------------------------------------------- state, all driven by one clock
  let mode = "idle", modeT = 1, modeFrom = 1; // modeT: 0 = at rest, 1 = showing results
  let p = 0, target = 0, k = 0, kFrom = 0, kTo = 0, flipAt = -1, front = -1, shiftX = 0;
  const step = () => (Math.PI * 2) / Math.max(items.length, 7);
  let px = 0, py = 0, mx = 0, my = 0;

  function place() {
    spin.clear(); slots = []; slotLights = [];
    items.forEach((it, i) => {
      const lights = [];
      const g = build(it, lights);
      const s = size(it);
      const span = Math.max(s.w, s.d);
      const sc = Math.min(1, 1.05 / span, 1.7 / Math.max(s.h, 0.01));
      const holder = new T.Group(); holder.add(g); g.scale.setScalar(sc);
      if (it.product_class === "Pendant lamps") g.position.y -= 1.0 * sc;
      if (it.product_class === "Floor lamps" && /arc/i.test(it.title)) g.position.z += 0.5 * sc;
      const a = i * step();
      holder.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
      holder.rotation.y = a; // each piece faces out from the middle, so it faces you when it comes round
      holder.userData.i = i; holder.userData.pop = 0;
      spin.add(holder); slots.push(holder);
      for (const l of lights) slotLights.push({ ...l, i });
    });
  }

  // a piece's world spot when it is at the front
  const frontSpot = () => new T.Vector3(Math.sin(camAz) * R, 0, Math.cos(camAz) * R);

  let last = performance.now(), t0 = performance.now(), wantsFrame = true;
  function frame(now) {
    const dt = Math.min(100, now - last) || 16; last = now;
    const tt = (now - t0) / 1000;
    // mode change
    const want = mode === "show" ? 1 : 0;
    modeT += (want - modeT) * (reduced ? 1 : 1 - Math.exp(-dt * 0.0045));
    if (Math.abs(want - modeT) < 0.001) modeT = want;
    const m = ease(modeT);
    idle.position.y = m * 1.4; idle.scale.setScalar(1 - m * 0.25);
    idle.visible = modeT < 0.98;
    idle.children.forEach((h, i) => { h.position.y = smooth(i * 0.05, 0.5 + i * 0.05, modeT) * (0.6 + i * 0.12); });
    table.visible = modeT > 0.02;
    table.position.y = (1 - m) * -0.9; table.scale.setScalar(0.7 + m * 0.3);
    // the turntable
    p += (target - p) * (reduced ? 1 : 1 - Math.exp(-dt * 0.0072));
    if (Math.abs(target - p) < 0.0005) p = target;
    spin.rotation.y = camAz - p * step();
    const near = items.length ? clamp(Math.round(p), 0, items.length - 1) : -1;
    if (near !== front) { front = near; if (front >= 0) onFront(items[front], front, items.length); }
    slots.forEach((h, i) => {
      const d = Math.abs(i - p);
      const up = Math.max(0, 1 - d);
      h.userData.pop += (up - h.userData.pop) * 0.15;
      const c = h.children[0], base = c.userData.base ?? (c.userData.base = c.scale.x);
      c.scale.setScalar(base * (0.78 + 0.22 * h.userData.pop));
      c.position.y = (h.userData.pop * 0.06) + (items[i]?.product_class === "Pendant lamps" ? -1.0 * c.scale.x : 0);
      h.children[0].rotation.y = (i === front ? Math.sin(tt * 0.6) * 0.0 : 0);
    });
    // day and night
    if (flipAt >= 0) {
      const d = now - flipAt, SINK = reduced ? 0 : 260, RISE = reduced ? 0 : 820;
      const y = d < SINK ? Math.pow(d / SINK, 2) * (3 - 2 * d / SINK) : Math.pow(1 - Math.min(1, (d - SINK) / RISE), 3.4);
      world.position.y = -y * 0.55;
      const surge = reduced ? 0 : smooth(0, SINK * 0.92, d) * (1 - smooth(SINK + 70, SINK + RISE * 0.92, d));
      k = mix(kFrom, kTo, reduced ? 1 : smooth(120, 520, d));
      onTime(k, surge);
      if (d >= SINK + RISE) { flipAt = -1; world.position.y = 0; k = kTo; onTime(k, 0); }
    }
    light(k, m);
    // camera: a gentle drift with the pointer, and a move closer when showing results
    mx += (px - mx) * 0.05; my += (py - my) * 0.05;
    const pos = poses.idle.pos.clone().lerp(poses.show.pos, m), look = poses.idle.look.clone().lerp(poses.show.look, m);
    if (phone) { pos.multiplyScalar(mix(1.18, 1.0, m)); pos.y += mix(0.4, 0.9, m); look.x -= 0.2 * (1 - m); look.y += 0.1; }
    const orbit = (mx * 0.06) + Math.sin(tt * 0.15) * 0.015 * (1 - m);
    const r = Math.hypot(pos.x, pos.z), a0 = Math.atan2(pos.x, pos.z) + orbit;
    camera.position.set(Math.sin(a0) * r, pos.y + my * 0.18, Math.cos(a0) * r);
    camera.lookAt(look);
    // at rest the room sits right of the headline; with results it sits left of the panel
    const want2 = phone ? 0 : mix(-W * 0.17, offset, m);
    shiftX += (want2 - shiftX) * (reduced ? 1 : 0.08);
    const shiftY = phone ? Hh * 0.2 * m : 0; // the sheet covers the lower part of a phone
    if (Math.abs(shiftX) > 0.5 || shiftY > 0.5) camera.setViewOffset(W, Hh, shiftX, shiftY, W, Hh); else camera.clearViewOffset();
    renderer.render(scene, camera);
    wantsFrame = !document.hidden;
    if (wantsFrame) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !wantsFrame) { wantsFrame = true; last = performance.now(); requestAnimationFrame(frame); } });

  const day = new T.Color("#ffe9c9"), dusk = new T.Color("#ff9a5a");
  function light(k, m) {
    sun.intensity = mix(3.2, 0.12, k);
    sun.color.copy(day).lerp(dusk, k);
    hemi.intensity = mix(0.95, 0.22, k);
    hemi.color.set(k > 0.5 ? "#8a90b8" : "#fff6ea");
    fill.intensity = mix(0.5, 0.08, k);
    scene.environmentIntensity = mix(0.55, 0.16, k);
    skyM2.opacity = k;
    renderer.toneMappingExposure = mix(1.05, 1.2, k);
    // lamps glow in the evening
    const glow = smooth(0.15, 0.85, k);
    for (const l of idleLights) l.mat.emissiveIntensity = glow * 2.4;
    for (const l of slotLights) l.mat.emissiveIntensity = glow * 2.4;
    const a = idleLights[0], b = idleLights.find((x) => x !== a && x.holder !== a?.holder);
    if (a) { lampA.position.copy(a.pos).applyMatrix4(a.holder.matrixWorld); }
    if (b) { lampB.position.copy(b.pos).applyMatrix4(b.holder.matrixWorld); }
    lampA.intensity = glow * 9 * (1 - m); lampB.intensity = glow * 4 * (1 - m);
    // the spotlight on the piece at the front
    const fs = frontSpot();
    spot.position.set(fs.x * 0.6 + 0.8, 3.6, fs.z * 0.6 + 1.2); spot.target.position.set(fs.x, 0.4, fs.z);
    spot.intensity = m * mix(14, 30, k);
  }

  // ---------------------------------------------------------------- input: drag turns the table, a tap picks a piece
  const ray = new T.Raycaster(), v2 = new T.Vector2();
  let down = null, dragging = false, st = 0;
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    px = ((e.clientX - r.left) / r.width) * 2 - 1; py = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (!down || mode !== "show") return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!dragging && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) { dragging = true; canvas.setPointerCapture(e.pointerId); canvas.classList.add("dragging"); }
    if (dragging) target = clamp(st - dx / Math.max(140, W * (phone ? 0.42 : 0.2)), -0.35, items.length - 0.65);
  });
  canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; st = target; dragging = false; });
  const up = (e) => {
    if (!down) return;
    if (dragging) { target = clamp(Math.round(target), 0, items.length - 1); canvas.classList.remove("dragging"); }
    else if (mode === "show" && e.type === "pointerup") {
      const r = canvas.getBoundingClientRect();
      v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v2, camera);
      const hit = ray.intersectObjects(slots, true)[0];
      if (hit) { let o = hit.object; while (o && o.userData.i == null) o = o.parent; if (o) { if (o.userData.i === front) onOpen(items[front]); else go(o.userData.i); } }
    }
    down = null; dragging = false;
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", (e) => {
    if (mode !== "show" || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return;
    e.preventDefault(); target = clamp(target + e.deltaX / 260, 0, items.length - 1);
    clearTimeout(canvas._snap); canvas._snap = setTimeout(() => { target = Math.round(target); }, 140);
  }, { passive: false });

  function go(i) { target = clamp(i, 0, items.length - 1); }

  return {
    furnish,
    show(list) {
      items = list.slice(0, 8); place();
      front = -1; p = reduced ? 0 : -1.2; target = 0;
      mode = items.length ? "show" : "idle";
      if (!items.length) onFront(null, -1, 0);
    },
    rest() { mode = "idle"; },
    go, next: () => go(Math.round(target) + 1), prev: () => go(Math.round(target) - 1),
    get index() { return front; },
    get mode() { return mode; },
    // 0 = morning, 1 = evening
    time(to) { if (to === kTo && flipAt < 0) return; kFrom = k; kTo = to; flipAt = performance.now(); },
    setOffset(px) { offset = px; },
  };
}

// ------------------------------------------------------------------ textures drawn in code
function noise(x, w, h, a) { for (let i = 0; i < (w * h) / 18; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * a})`; x.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } }
function paperTex(c, a) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 512; const x = cv.getContext("2d");
  x.fillStyle = c; x.fillRect(0, 0, 512, 512); noise(x, 512, 512, a);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(3, 2); return t;
}
function planks() {
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 1024; const x = cv.getContext("2d");
  const tones = ["#c99f6b", "#c39663", "#cfa673", "#bf915e", "#d1aa78"];
  const n = 12, bw = 1024 / n;
  for (let i = 0; i < n; i++) {
    let y = -Math.random() * 400;
    while (y < 1024) {
      const len = 300 + Math.random() * 380;
      x.fillStyle = tones[(Math.random() * tones.length) | 0]; x.fillRect(i * bw, y, bw, len);
      x.strokeStyle = "rgba(90,60,30,.10)"; x.lineWidth = 1;
      for (let g = 0; g < 7; g++) { x.beginPath(); const gx = i * bw + 6 + Math.random() * (bw - 12); x.moveTo(gx, y); x.bezierCurveTo(gx + 6, y + len * 0.3, gx - 6, y + len * 0.6, gx + 2, y + len); x.stroke(); }
      x.fillStyle = "rgba(60,38,20,.35)"; x.fillRect(i * bw, y + len - 2, bw, 2);
      y += len;
    }
    x.fillStyle = "rgba(60,38,20,.28)"; x.fillRect(i * bw, 0, 2, 1024);
  }
  noise(x, 1024, 1024, 0.05);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1.4, 1.4);
  return t;
}
function skyTex([a, b], night) {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256; const x = cv.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  if (night) { for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,255,240,${0.3 + Math.random() * 0.6})`; x.fillRect(Math.random() * 256, Math.random() * 150, 1.4, 1.4); } x.fillStyle = "#f5e9c8"; x.beginPath(); x.arc(190, 60, 12, 0, 7); x.fill(); }
  // rooftops across the street
  x.fillStyle = night ? "#0d1426" : "#b9c4c6";
  let px = 0; while (px < 256) { const w = 30 + Math.random() * 40, h = 40 + Math.random() * 60; x.fillRect(px, 256 - h, w - 3, h); if (night) { x.fillStyle = "#f3c77a"; for (let j = 0; j < 4; j++) if (Math.random() < 0.5) x.fillRect(px + 6 + j * 7, 256 - h + 10 + (j % 2) * 14, 4, 6); x.fillStyle = "#0d1426"; } px += w; }
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t;
}
function printTex() {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 340; const x = cv.getContext("2d");
  x.fillStyle = "#2b2b2b"; x.fillRect(0, 0, 256, 340); x.fillStyle = "#f4efe6"; x.fillRect(14, 14, 228, 312);
  x.fillStyle = "#c4653f"; x.beginPath(); x.arc(128, 150, 62, 0, 7); x.fill();
  x.fillStyle = "#4c6b55"; x.fillRect(40, 210, 176, 70);
  x.fillStyle = "#e2c28e"; x.beginPath(); x.ellipse(128, 210, 88, 14, 0, 0, 7); x.fill();
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t;
}
void RoundedBoxGeometry;
