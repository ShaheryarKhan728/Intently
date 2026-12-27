// Nook's room: a sunlit living room drawn with Three.js, seen at eye level as if you were standing in it.
// It is lit the way a photographer would light it: daylight through a tall steel window casts the frame's shadow
// across an oak floor, the sky fills the room softly, a scanned interior gives the reflections, and ambient
// occlusion darkens the corners and the places where things touch. When someone searches, the furniture lowers
// into the floor and an oak dais rises with the results on it; dragging turns it, and the piece facing you is the
// one being shown. A morning/evening switch dips the room into haze and brings it back at dusk, lamps on.
import * as T from "three";
import { RoomEnvironment, RoundedBoxGeometry } from "three";
import { EXRLoader, RectAreaLightUniformsLib, EffectComposer, OutputPass, N8AOPass } from "three-extra";
import { governor, warm } from "../../lib/frame.js";
import { build, size } from "./pieces.js";
import { floorMaps, plaster, normal, grain } from "./tex.js";

const ease = (t) => 1 - Math.pow(1 - t, 3);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;

// the room at rest: [id, x, z, turn, y]
const IDLE = [
  ["nk-039", -0.75, -0.55, Math.PI / 2], ["nk-003", -2.55, -0.55, Math.PI / 2], ["nk-010", -1.0, -0.5, 0],
  ["nk-033", -2.72, -1.95, Math.PI], ["nk-013", -1.6, -2.93, 0], ["nk-043", -0.85, -2.8, 0],
  ["nk-006", 0.75, -1.3, -0.7], ["nk-012", 1.65, -1.95, -0.3], ["nk-035", 1.65, -1.95, 0.4, 0.5],
  ["nk-047", -1.15, 0.6, 0], ["nk-042", 0.25, -2.6, 0.6],
];

const WALL = -3.1, SIDE = -3.1, H = 2.9, THICK = 0.24; // inner face of the back wall, of the left wall, ceiling height
const WIN = { x: 1.3, w: 2.1, y: 0.42, h: 2.18 }; // the window, in the back wall
const DAIS = new T.Vector3(0.2, 0, -0.55), R = 1.7; // where the results stand

export function room(canvas, { reduced = false, start = 0, onFront = () => {}, onOpen = () => {}, onTime = () => {} } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  const small = () => Math.min(innerWidth, innerHeight) < 700;
  const lite = small(); // phones: no ambient-occlusion pass, cheaper shadows, and frames drawn only while something moves
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = lite ? T.PCFShadowMap : T.VSMShadowMap;
  let dirty = 4; // frames still to draw although nothing moves (a texture arrived, the size changed)
  let drawn = 0; // when a frame was last drawn: at rest a phone still draws twice a second, to pick up pictures as they arrive
  RectAreaLightUniformsLib.init();

  const scene = new T.Scene();
  scene.background = new T.Color("#e9e0d3");
  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; // until the scanned interior arrives
  scene.environmentIntensity = 0.35;
  new EXRLoader().load(new URL("./tex/apartment.exr", import.meta.url).href, (hdr) => {
    hdr.mapping = T.EquirectangularReflectionMapping;
    const env = pm.fromEquirectangular(hdr).texture; hdr.dispose();
    scene.environment = env; scene.environmentRotation = new T.Euler(0, 1.2, 0); dirty = 4;
  }, undefined, () => {});

  const camera = new T.PerspectiveCamera(40, 1, 0.05, 60);
  const world = new T.Group(); scene.add(world);

  // ---------------------------------------------------------------- the room shell
  const plasterM = new T.MeshStandardMaterial({ map: plaster("#e7ddd0"), roughness: 0.93, normalMap: normal("n0006", 5), normalScale: new T.Vector2(0.18, 0.18) });
  const ceilM = new T.MeshStandardMaterial({ map: plaster("#f1ebe2"), roughness: 0.95 });
  const trimM = new T.MeshStandardMaterial({ color: "#efe8dd", roughness: 0.55 });
  const steelM = new T.MeshStandardMaterial({ color: "#1c1c1c", roughness: 0.38, metalness: 0.85 });
  const fm = floorMaps(); fm.map.repeat.set(8, 6); fm.rough.repeat.set(8, 6);
  const floorM = new T.MeshPhysicalMaterial({ map: fm.map, roughnessMap: fm.rough, roughness: 1, clearcoat: 0.25, clearcoatRoughness: 0.42, normalMap: normal("n0019", 10), normalScale: new T.Vector2(0.05, 0.05) });
  const add = (m, x, y, z, { cast = true, recv = true } = {}) => { m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; world.add(m); return m; };
  const FL = { x0: SIDE, x1: 9, z0: WALL, z1: 9 };
  add(new T.Mesh(new T.BoxGeometry(FL.x1 - FL.x0, 0.1, FL.z1 - FL.z0), floorM), (FL.x0 + FL.x1) / 2, -0.05, (FL.z0 + FL.z1) / 2, { cast: false });
  add(new T.Mesh(new T.BoxGeometry(FL.x1 - FL.x0 + 1, 0.1, FL.z1 - FL.z0 + 1), ceilM), (FL.x0 + FL.x1) / 2, H + 0.05, (FL.z0 + FL.z1) / 2, { cast: true });
  // back wall in four blocks around the window, thick enough for a deep reveal
  const wz = WALL - THICK / 2, L0 = SIDE - THICK, R0 = FL.x1, wx0 = WIN.x - WIN.w / 2, wx1 = WIN.x + WIN.w / 2;
  const wb = (x0, x1, y0, y1) => add(new T.Mesh(new T.BoxGeometry(x1 - x0, y1 - y0, THICK), plasterM), (x0 + x1) / 2, (y0 + y1) / 2, wz);
  wb(L0, wx0, 0, H); wb(wx1, R0, 0, H); wb(wx0, wx1, 0, WIN.y); wb(wx0, wx1, WIN.y + WIN.h, H);
  add(new T.Mesh(new T.BoxGeometry(THICK, H, FL.z1 - FL.z0 + THICK), plasterM), SIDE - THICK / 2, H / 2, (FL.z0 + FL.z1) / 2 - THICK / 2);
  // skirting and a shadow-gap cornice
  add(new T.Mesh(new T.BoxGeometry(R0 - SIDE, 0.1, 0.018), trimM), (SIDE + R0) / 2, 0.05, WALL + 0.009);
  add(new T.Mesh(new T.BoxGeometry(0.018, 0.1, FL.z1 - FL.z0), trimM), SIDE + 0.009, 0.05, (FL.z0 + FL.z1) / 2);
  add(new T.Mesh(new T.BoxGeometry(R0 - SIDE, 0.06, 0.05), trimM), (SIDE + R0) / 2, H - 0.03, WALL + 0.025);
  add(new T.Mesh(new T.BoxGeometry(0.05, 0.06, FL.z1 - FL.z0), trimM), SIDE + 0.025, H - 0.03, (FL.z0 + FL.z1) / 2);
  // the window: a slim black steel frame, three tall panes and a transom, with a stone sill
  const win = new T.Group(); win.position.set(WIN.x, WIN.y, WALL - THICK * 0.62); world.add(win);
  const bar = (w, h, x, y, d = 0.045) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), steelM); m.position.set(x, y, 0); m.castShadow = true; win.add(m); };
  bar(WIN.w, 0.05, 0, WIN.h - 0.025); bar(WIN.w, 0.06, 0, 0.03); bar(0.05, WIN.h, -WIN.w / 2 + 0.025, WIN.h / 2); bar(0.05, WIN.h, WIN.w / 2 - 0.025, WIN.h / 2);
  for (const f of [-1 / 6, 1 / 6]) bar(0.03, WIN.h, f * WIN.w, WIN.h / 2);
  bar(WIN.w, 0.03, 0, WIN.h * 0.8);
  for (const f of [-1 / 3, 0, 1 / 3]) bar(0.012, WIN.h * 0.2, f * WIN.w, WIN.h * 0.9, 0.02); // small panes in the transom
  const glassM = new T.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, transparent: true, opacity: 0.08, clearcoat: 1, depthWrite: false });
  const glass = new T.Mesh(new T.PlaneGeometry(WIN.w, WIN.h), glassM); glass.position.set(0, WIN.h / 2, 0.005); win.add(glass);
  const stone = new T.MeshPhysicalMaterial({ color: "#d9d3c9", roughness: 0.35, clearcoat: 0.3, normalMap: normal("n0002", 2), normalScale: new T.Vector2(0.15, 0.15) });
  add(new T.Mesh(new T.BoxGeometry(WIN.w + 0.06, 0.035, THICK * 0.62 + 0.05), stone), WIN.x, WIN.y - 0.0175, WALL - THICK * 0.31 + 0.025);
  // outside: a bright morning of soft trees and sky, and the same street at dusk with blurred lights
  const outM1 = new T.MeshBasicMaterial({ map: outsideTex(false) }), outM2 = new T.MeshBasicMaterial({ map: outsideTex(true), transparent: true, opacity: 0 });
  outM1.color.setScalar(1.25);
  const out1 = new T.Mesh(new T.PlaneGeometry(WIN.w * 2.4, WIN.h * 1.9), outM1), out2 = new T.Mesh(out1.geometry, outM2);
  out1.position.set(WIN.x, WIN.y + WIN.h / 2, WALL - 1.6); out2.position.copy(out1.position).z += 0.01; world.add(out1, out2);
  // sheer linen curtains, gathered into soft folds either side of the window
  const sheer = new T.MeshPhysicalMaterial({ color: "#f6f1e8", roughness: 0.9, transparent: true, opacity: 0.86, side: T.DoubleSide, sheen: 0.6, sheenColor: new T.Color("#ffffff"), sheenRoughness: 0.7, normalMap: normal("n0021", 6), normalScale: new T.Vector2(0.3, 0.3) });
  for (const s of [-1, 1]) {
    const cw = 0.62, ch = H - 0.12;
    const g = new T.PlaneGeometry(cw, ch, 64, 24), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), v = (y + ch / 2) / ch;
      const z = Math.sin(x * 46 + s) * 0.035 + Math.sin(x * 17) * 0.02;
      pos.setXYZ(i, x + Math.sin(v * 3) * 0.01, y, z * (0.75 + 0.25 * v));
    }
    g.computeVertexNormals();
    add(new T.Mesh(g, sheer), WIN.x + s * (WIN.w / 2 + 0.18), ch / 2 + 0.02, WALL + 0.11);
  }
  const rodM = new T.MeshStandardMaterial({ color: "#a98a52", roughness: 0.3, metalness: 1 });
  const rod = add(new T.Mesh(new T.CylinderGeometry(0.012, 0.012, WIN.w + 1.1, 16), rodM), WIN.x, H - 0.12, WALL + 0.11); rod.rotation.z = Math.PI / 2;
  // art: a large framed print on the left wall, a small one on the back wall
  const oakM = new T.MeshPhysicalMaterial({ map: grain("#b98d5c"), roughness: 0.55 });
  hang(world, printTex(0), 0.95, 1.2, oakM, [SIDE + 0.03, 1.55, -0.55], Math.PI / 2);
  hang(world, printTex(1), 0.42, 0.55, steelM, [-0.55, 1.62, WALL + 0.03], 0, 0.018);

  // ---------------------------------------------------------------- light
  const hemi = new T.HemisphereLight("#f3efe8", "#a08467", 0.15); scene.add(hemi);
  const sun = new T.DirectionalLight("#fff0d8", 9);
  sun.position.set(WIN.x + 3.2, 6.2, WALL - 7.5); sun.target.position.set(0.6, 0, 0.4);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small() ? 1024 : 2048); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5; sun.shadow.blurSamples = 16;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 2, far: 20 });
  scene.add(sun, sun.target);
  // the sky through the window fills the room softly
  const sky = new T.RectAreaLight("#e6eef8", 3.2, WIN.w, WIN.h); sky.position.set(WIN.x, WIN.y + WIN.h / 2, WALL - 0.02); sky.lookAt(WIN.x, WIN.y + WIN.h / 2, 5); scene.add(sky);
  const bounce = new T.RectAreaLight("#f4d9b8", 0, 3, 3); bounce.position.set(0.6, 0.02, 0.2); bounce.lookAt(0.6, 3, 0.2); scene.add(bounce);
  const lampA = new T.PointLight("#ffb46b", 0, 7, 1.7); scene.add(lampA);
  const lampB = new T.PointLight("#ffb46b", 0, 5, 1.8); scene.add(lampB);
  const spot = new T.SpotLight("#fff1dc", 0, 10, 0.38, 0.75, 1.4); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0003; spot.shadow.radius = 6; spot.shadow.blurSamples = 12;
  scene.add(spot, spot.target);

  // ---------------------------------------------------------------- the furniture at rest
  const idle = new T.Group(); world.add(idle);
  let idleLights = [];
  function furnish(byId) {
    idle.clear(); idleLights = []; dirty = 4;
    for (const [id, x, z, turn, y = 0] of IDLE) {
      const p = byId.get(id); if (!p) continue;
      const lights = [];
      const g = build(p, lights); g.position.set(x, y, z); g.rotation.y = turn;
      const holder = new T.Group(); holder.add(g); idle.add(holder);
      const b = new T.Box3().setFromObject(g); holder.userData.h = b.max.y - b.min.y + y;
      for (const l of lights) idleLights.push({ ...l, holder: g });
    }
  }

  // ---------------------------------------------------------------- the dais for results: oak with a brass inlay
  const table = new T.Group(); table.visible = false; table.position.copy(DAIS); world.add(table);
  const daisM = new T.MeshPhysicalMaterial({ map: grain("#c49a68"), roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3, normalMap: normal("n0019", 3), normalScale: new T.Vector2(0.2, 0.2) });
  const prof = [[0, 0], [2.36, 0], [2.4, 0.02], [2.42, 0.07], [2.41, 0.11], [2.38, 0.13], [0, 0.13]].map(([a, b]) => new T.Vector2(a, b));
  const deck = new T.Mesh(new T.LatheGeometry(prof, 160), daisM); deck.receiveShadow = deck.castShadow = true; table.add(deck);
  const brass = new T.MeshStandardMaterial({ color: "#b8934e", roughness: 0.22, metalness: 1 });
  const ring = new T.Mesh(new T.TorusGeometry(2.3, 0.006, 8, 200), brass); ring.rotation.x = Math.PI / 2; ring.position.y = 0.131; table.add(ring);
  const spin = new T.Group(); spin.position.y = 0.13; table.add(spin);
  let items = [], slots = [], slotLights = [];

  // ---------------------------------------------------------------- camera poses, at eye level
  const eye = new T.Vector3(3.1, 1.42, 3.7);
  const camAz = Math.atan2(eye.x - DAIS.x, eye.z - DAIS.z); // where the camera stands, seen from the dais
  const dir = new T.Vector3(Math.sin(camAz), 0, Math.cos(camAz));
  const poses = {
    idle: { pos: eye.clone(), look: new T.Vector3(-1.05, 0.82, -1.45) },
    show: { pos: DAIS.clone().addScaledVector(dir, R + 2.55).setY(1.3), look: DAIS.clone().addScaledVector(dir, R * 0.62).setY(0.5) },
  };
  let W = 1, Hh = 1, phone = false, offset = 0;
  const composer = new EffectComposer(renderer);
  const ao = new N8AOPass(scene, camera, 1, 1);
  Object.assign(ao.configuration, { aoRadius: 0.7, distanceFalloff: 0.7, intensity: 3.2, aoSamples: 16, denoiseSamples: 8, denoiseRadius: 10, gammaCorrection: false, halfRes: small() });
  composer.addPass(ao); composer.addPass(new OutputPass());
  let post = !lite;
  const gov = governor(renderer, {
    start: Math.min(devicePixelRatio, lite ? 1.1 : 1.75), max: Math.min(devicePixelRatio, lite ? 1.5 : 1.75), min: lite ? 0.75 : 1,
    onChange: () => { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, Hh); dirty = 4; },
  });
  function resize() {
    const r = canvas.getBoundingClientRect(); W = Math.max(1, r.width); Hh = Math.max(1, r.height);
    phone = W < 760;
    renderer.setSize(W, Hh, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, Hh);
    camera.aspect = W / Hh;
    camera.fov = phone ? (W / Hh < 0.7 ? 58 : 50) : 40;
    camera.updateProjectionMatrix();
    dirty = 4;
  }
  new ResizeObserver(resize).observe(canvas); resize();

  // ---------------------------------------------------------------- state, all driven by one clock
  let mode = "idle", modeT = 0; // 0 = at rest, 1 = showing results
  let p = 0, target = 0, k = start, kFrom = start, kTo = start, flipAt = -1, front = -1, shiftX = 0;
  const step = () => (Math.PI * 2) / Math.max(items.length, 7);
  let px = 0, py = 0, mx = 0, my = 0;

  function place() {
    spin.clear(); slots = []; slotLights = []; dirty = 4;
    items.forEach((it, i) => {
      const lights = [];
      const g = build(it, lights);
      const s = size(it);
      const span = Math.max(s.w, s.d);
      const sc = Math.min(1, 1.15 / span, 1.75 / Math.max(s.h, 0.01));
      const holder = new T.Group(); holder.add(g); g.scale.setScalar(sc);
      if (it.product_class === "Floor lamps" && /arc/i.test(it.title)) g.position.z += 0.5 * sc;
      const a = i * step();
      holder.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
      holder.rotation.y = a; // each piece faces out from the middle, so it faces you when it comes round
      holder.userData.i = i; holder.userData.pop = 0;
      spin.add(holder); slots.push(holder);
      for (const l of lights) slotLights.push({ ...l, i });
    });
  }
  const pendant = (i) => items[i]?.product_class === "Pendant lamps";

  // a piece's world spot when it is at the front
  const frontSpot = () => DAIS.clone().addScaledVector(dir, R);

  let last = performance.now(), t0 = performance.now(), wantsFrame = true;
  function frame(now) {
    const raw = now - last, dt = Math.min(100, raw) || 16; last = now;
    const was0 = [p, modeT, k, mx, my, shiftX, flipAt];
    let settling = false;
    const tt = (now - t0) / 1000;
    // mode change: the furniture lowers into the floor one piece after another, the dais rises
    const want = mode === "show" ? 1 : 0;
    modeT += (want - modeT) * (reduced ? 1 : 1 - Math.exp(-dt * 0.0042));
    if (Math.abs(want - modeT) < 0.001) modeT = want;
    const m = ease(modeT);
    const n = idle.children.length;
    idle.children.forEach((h, i) => { const d = smooth(i / (n + 4), (i + 5) / (n + 4), modeT); h.position.y = -d * ((h.userData.h || 1) + 0.15); h.visible = d < 0.999; });
    table.visible = modeT > 0.02;
    table.position.y = DAIS.y + (1 - smooth(0.25, 1, modeT)) * -0.16;
    // the dais
    p += (target - p) * (reduced ? 1 : 1 - Math.exp(-dt * 0.0072));
    if (Math.abs(target - p) < 0.0005) p = target;
    spin.rotation.y = camAz - p * step();
    spin.position.y = 0.13 - (1 - smooth(0.4, 1, modeT)) * 1.9; // the pieces come up through the floor after the dais
    const near = items.length ? clamp(Math.round(p), 0, items.length - 1) : -1;
    if (near !== front) { front = near; if (front >= 0) onFront(items[front], front, items.length); }
    slots.forEach((h, i) => {
      const up = Math.max(0, 1 - Math.abs(i - p));
      h.userData.pop += (up - h.userData.pop) * 0.15;
      if (Math.abs(up - h.userData.pop) > 0.001) settling = true;
      const c = h.children[0], base = c.userData.base ?? (c.userData.base = c.scale.x);
      c.scale.setScalar(base * (0.8 + 0.2 * h.userData.pop));
      c.position.y = h.userData.pop * 0.03 + (pendant(i) ? -1.0 * c.scale.x : 0);
    });
    // day and night
    if (flipAt >= 0) {
      const d = now - flipAt, SINK = reduced ? 0 : 260, RISE = reduced ? 0 : 820;
      const y = d < SINK ? Math.pow(d / SINK, 2) * (3 - 2 * d / SINK) : Math.pow(1 - Math.min(1, (d - SINK) / RISE), 3.4);
      world.position.y = -y * 0.35;
      const surge = reduced ? 0 : smooth(0, SINK * 0.92, d) * (1 - smooth(SINK + 70, SINK + RISE * 0.92, d));
      k = mix(kFrom, kTo, reduced ? 1 : smooth(120, 520, d));
      onTime(k, surge);
      if (d >= SINK + RISE) { flipAt = -1; world.position.y = 0; k = kTo; onTime(k, 0); }
    }
    light(k, m);
    // camera: a slow breath at rest, a drift with the pointer, and a walk up to the dais when showing results
    mx += (px - mx) * 0.04; my += (py - my) * 0.04;
    const pos = poses.idle.pos.clone().lerp(poses.show.pos, m), look = poses.idle.look.clone().lerp(poses.show.look, m);
    if (phone) {
      pos.lerp(DAIS.clone().addScaledVector(dir, R + 3.3).setY(1.55), m); // a step further back, so the piece fits the narrow screen
      look.y += 0.08 * m; look.x -= 0.25 * (1 - m);
    }
    const breathe = reduced || lite ? 0 : Math.sin(tt * 0.35) * 0.012 * (1 - m);
    const side = new T.Vector3(-dir.z, 0, dir.x);
    camera.position.copy(pos).addScaledVector(side, mx * 0.18).add(new T.Vector3(0, -my * 0.06 + breathe, 0));
    camera.lookAt(look.clone().addScaledVector(side, mx * 0.05));
    // at rest the room sits right of the headline; with results it sits left of the panel
    const want2 = phone ? 0 : mix(-W * 0.1, offset, m);
    shiftX += (want2 - shiftX) * (reduced ? 1 : 0.08);
    const shiftY = phone ? Hh * 0.18 * m : 0; // the sheet covers the lower part of a phone
    if (Math.abs(shiftX) > 0.5 || shiftY > 0.5) camera.setViewOffset(W, Hh, shiftX, shiftY, W, Hh); else camera.clearViewOffset();
    // on phones, skip drawing a frame that would look the same as the last one
    const moved = settling || breathe !== 0 || flipAt >= 0 || [p, modeT, k, mx, my, shiftX, flipAt].some((v, i) => Math.abs(v - was0[i]) > 1e-5);
    if (!lite || moved || dirty > 0 || now - drawn > 500) {
      if (dirty > 0) dirty--;
      drawn = now;
      gov.tick(raw / 1000);
      if (post) { try { composer.render(); } catch (e) { post = false; console.warn("post effects off:", e?.message || e); renderer.render(scene, camera); } }
      else renderer.render(scene, camera);
    } else last = now;
    wantsFrame = !document.hidden;
    if (wantsFrame) requestAnimationFrame(frame);
  }
  // build every shader before the first frame, while the canvas is still hidden, then start the clock
  const ready = Promise.resolve().then(async () => {
    await warm(renderer, scene, camera);
    last = t0 = performance.now(); frame(last);
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !wantsFrame) { wantsFrame = true; last = performance.now(); requestAnimationFrame(frame); } });

  const day = new T.Color("#fff0d8"), dusk = new T.Color("#ff8a4c"), skyDay = new T.Color("#e6eef8"), skyDusk = new T.Color("#5b6fa8");
  function light(k, m) {
    sun.intensity = mix(9, 0.0, smooth(0, 0.7, k));
    sun.color.copy(day).lerp(dusk, k);
    sky.intensity = mix(3.2, 0.7, k); sky.color.copy(skyDay).lerp(skyDusk, k);
    hemi.intensity = mix(0.15, 0.05, k);
    scene.environmentIntensity = mix(0.42, 0.08, k);
    outM2.opacity = k;
    renderer.toneMappingExposure = mix(0.92, 1.1, k);
    scene.background.set(k > 0.5 ? "#1e2130" : "#e9e0d3");
    // lamps glow in the evening
    const glow = smooth(0.15, 0.85, k);
    for (const l of idleLights) l.mat.emissiveIntensity = glow * 3.2;
    for (const l of slotLights) l.mat.emissiveIntensity = glow * 3.2;
    const a = idleLights[0], b = idleLights.find((x) => x !== a && x.holder !== a?.holder);
    if (a) lampA.position.copy(a.pos).applyMatrix4(a.holder.matrixWorld);
    if (b) lampB.position.copy(b.pos).applyMatrix4(b.holder.matrixWorld);
    lampA.intensity = glow * 7 * (1 - m); lampB.intensity = glow * 3.5 * (1 - m);
    bounce.intensity = glow * 0.6 * (1 - m);
    // a soft spotlight on the piece at the front
    const fs = frontSpot();
    spot.position.set(fs.x + dir.x * 1.6 + 0.4, 2.7, fs.z + dir.z * 1.6); spot.target.position.set(fs.x, 0.4, fs.z);
    spot.intensity = m * mix(9, 22, k);
  }

  // ---------------------------------------------------------------- input: drag turns the dais, a tap picks a piece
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
    furnish, ready,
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

// ------------------------------------------------------------------ framed art
function hang(world, tex, w, h, frameM, [x, y, z], turn, f = 0.035) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = turn; world.add(g);
  const d = 0.03;
  const part = (pw, ph, px, py) => { const m = new T.Mesh(new T.BoxGeometry(pw, ph, d), frameM); m.position.set(px, py, d / 2); m.castShadow = m.receiveShadow = true; g.add(m); };
  part(w, f, 0, h / 2 - f / 2); part(w, f, 0, -h / 2 + f / 2); part(f, h, -w / 2 + f / 2, 0); part(f, h, w / 2 - f / 2, 0);
  const mount = new T.Mesh(new T.PlaneGeometry(w - f * 2, h - f * 2), new T.MeshStandardMaterial({ color: "#f7f3ec", roughness: 0.95 })); mount.position.z = 0.004; mount.receiveShadow = true; g.add(mount);
  const art = new T.Mesh(new T.PlaneGeometry((w - f * 2) * 0.72, (h - f * 2) * 0.74), new T.MeshStandardMaterial({ map: tex, roughness: 0.85 })); art.position.z = 0.006; art.receiveShadow = true; g.add(art);
  const glass = new T.Mesh(new T.PlaneGeometry(w - f * 2, h - f * 2), new T.MeshPhysicalMaterial({ color: "#fff", transparent: true, opacity: 0.05, roughness: 0.03, clearcoat: 1, depthWrite: false })); glass.position.z = d - 0.004; g.add(glass);
}

// ------------------------------------------------------------------ textures drawn in code
function outsideTex(night) {
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 768; const x = cv.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 768);
  if (night) { g.addColorStop(0, "#0e1630"); g.addColorStop(0.6, "#2a2d55"); g.addColorStop(1, "#4b3b58"); }
  else { g.addColorStop(0, "#dbe8f2"); g.addColorStop(0.55, "#f2f1ea"); g.addColorStop(1, "#f6ecdc"); }
  x.fillStyle = g; x.fillRect(0, 0, 1024, 768);
  let s = night ? 17 : 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // the street outside, a little out of focus: a pale building with tall windows, and trees in front of it
  x.filter = "blur(6px)";
  x.fillStyle = night ? "#1a1c2e" : "#e9e1d3"; x.fillRect(0, 300, 1024, 468);
  for (let col = 0; col < 9; col++) for (let row = 0; row < 3; row++) {
    const wx = 40 + col * 112, wy = 340 + row * 140;
    x.fillStyle = night ? (r() < 0.45 ? `rgba(255,${190 + r() * 40},${120 + r() * 40},.9)` : "#11131f") : "#9fa9ae"; x.fillRect(wx, wy, 52, 96);
    if (!night) { x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(wx, wy, 52, 30); }
  }
  x.filter = "blur(14px)";
  for (let i = 0; i < 40; i++) {
    const tx = r() * 1024, ty = 360 + r() * 300, tr = 60 + r() * 120;
    x.fillStyle = night ? `rgba(10,12,22,${0.75 + r() * 0.25})` : `rgba(${88 + r() * 50},${112 + r() * 40},${66 + r() * 30},${0.75 + r() * 0.25})`;
    x.beginPath(); x.ellipse(tx, ty, tr, tr * 0.85, 0, 0, 7); x.fill();
    if (!night) { x.fillStyle = `rgba(${170 + r() * 40},${190 + r() * 30},${120 + r() * 30},.45)`; x.beginPath(); x.ellipse(tx - tr * 0.2, ty - tr * 0.3, tr * 0.5, tr * 0.4, 0, 0, 7); x.fill(); }
  }
  x.filter = "blur(4px)";
  if (night) for (let i = 0; i < 40; i++) { const b = r(); x.fillStyle = `rgba(255,${180 + b * 60},${110 + b * 60},${0.35 + r() * 0.5})`; x.beginPath(); x.arc(r() * 1024, 560 + r() * 200, 4 + r() * 12, 0, 7); x.fill(); }
  x.filter = "none";
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t;
}
function printTex(which) {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 680; const x = cv.getContext("2d");
  if (which === 0) { // a calm abstract: a low sun over two hills, in printed inks with paper showing through
    x.fillStyle = "#efe6d6"; x.fillRect(0, 0, 512, 680);
    x.fillStyle = "#c4653f"; x.beginPath(); x.arc(256, 300, 120, 0, 7); x.fill();
    x.fillStyle = "#3f5b4a"; x.beginPath(); x.moveTo(0, 520); x.bezierCurveTo(140, 380, 260, 420, 512, 470); x.lineTo(512, 680); x.lineTo(0, 680); x.fill();
    x.fillStyle = "#d9b98a"; x.beginPath(); x.moveTo(0, 600); x.bezierCurveTo(200, 520, 330, 560, 512, 560); x.lineTo(512, 680); x.lineTo(0, 680); x.fill();
  } else { // a line drawing of a vase
    x.fillStyle = "#f4efe6"; x.fillRect(0, 0, 512, 680);
    x.strokeStyle = "#2a2622"; x.lineWidth = 5; x.beginPath(); x.moveTo(200, 560); x.bezierCurveTo(120, 420, 170, 330, 230, 300); x.lineTo(230, 230); x.lineTo(282, 230); x.lineTo(282, 300); x.bezierCurveTo(342, 330, 392, 420, 312, 560); x.closePath(); x.stroke();
    x.beginPath(); x.moveTo(256, 230); x.bezierCurveTo(240, 150, 200, 120, 170, 110); x.moveTo(256, 230); x.bezierCurveTo(280, 160, 320, 140, 350, 130); x.stroke();
  }
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? "60,40,20" : "255,255,255"},${Math.random() * 0.05})`; x.fillRect(Math.random() * 512, Math.random() * 680, 1.5, 1.5); }
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t;
}
void RoundedBoxGeometry;
