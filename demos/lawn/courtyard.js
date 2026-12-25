// The hero: a dyer's courtyard. Block-printed lengths of lawn hang from two ropes against a rani-pink wall in afternoon sun.
// Nothing here plays by itself beyond a light breeze. The cloth answers to you:
//   move across it and it billows away from your hand; grab it and pull; tap it to see the piece;
//   tilt your phone and the air shifts; scroll and the pegs slide apart, opening the courtyard.
import * as T from "three";
import { Cloth, clothCanvas, breeze } from "./cloth.js";
import { swatchImage } from "./pattern.js";
import { governor, warm } from "../../lib/frame.js";

export async function courtyard({ canvas, host, products, onOpen, onTouch, reduced }) {
  const narrow = () => host.clientWidth < 760;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); }
  catch { return null; }
  const phone = narrow();
  host.classList.add("warming");
  const gov = governor(renderer, { start: Math.min(devicePixelRatio, phone ? 1.25 : 2), max: Math.min(devicePixelRatio, phone ? 1.6 : 2), min: phone ? 0.75 : 1 });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  const RANI = new T.Color("#de2a6b");
  scene.background = RANI.clone().multiplyScalar(0.92);
  scene.fog = new T.Fog(0x8f1442, 9, 22);

  const camera = new T.PerspectiveCamera(32, 1, 0.1, 50);

  // light: low warm sun from the left, pink bounce from the wall
  const sun = new T.DirectionalLight(0xffe0b0, 3.4);
  sun.position.set(-3.2, 4.2, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 3.2, bottom: -3, near: 0.5, far: 14 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(new T.HemisphereLight(0xffe3ec, 0x7a1238, 1.15));

  // plaster wall and the courtyard floor
  const plaster = plasterTexture();
  const wall = new T.Mesh(new T.PlaneGeometry(30, 14), new T.MeshStandardMaterial({ color: RANI, roughness: 1, map: plaster }));
  wall.position.set(0, 1, -1.25); wall.receiveShadow = true; scene.add(wall);
  const floor = new T.Mesh(new T.PlaneGeometry(30, 12), new T.MeshStandardMaterial({ color: 0xc81f5c, roughness: 1, map: plaster }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -1.75, 3); floor.receiveShadow = true; scene.add(floor);

  // two ropes, sagging
  const ROPES = [
    { z: -0.55, y: 1.55, half: 4.2, sag: 0.16 },
    { z: 0.45, y: 1.32, half: 3.4, sag: 0.2 },
  ];
  const ropeY = (r, x) => r.y - r.sag * (1 - Math.min(1, (x / r.half) ** 2));
  const ropeMat = new T.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.9 });
  for (const r of ROPES) {
    const pts = []; for (let i = 0; i <= 40; i++) { const x = -r.half + (i / 40) * r.half * 2; pts.push(new T.Vector3(x, ropeY(r, x), r.z)); }
    const rope = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, 0.011, 6), ropeMat);
    rope.castShadow = true; scene.add(rope);
  }

  // the cloths: real products from the store, each with its own print
  const layout = phone
    ? [[0, -1.05, 0.9], [0, 0.0, 0.95], [0, 1.05, 0.9], [1, -0.55, 0.85], [1, 0.55, 0.8]]
    : [[0, -1.3, 0.92], [0, -0.25, 0.95], [0, 0.8, 0.9], [0, 1.85, 0.95], [0, 2.9, 0.9], [1, -0.75, 0.85], [1, 0.3, 0.88], [1, 1.35, 0.82], [1, 2.4, 0.86]];
  const res = phone ? [12, 16] : [15, 20];
  const imgs = await Promise.all(layout.map((_, i) => swatchImage(products[i % products.length], 300, 400)));
  const pegMat = new T.MeshStandardMaterial({ color: 0xc89a62, roughness: 0.7 });
  const pegGeo = new T.BoxGeometry(0.026, 0.075, 0.034);
  const pieces = layout.map(([rope, cx, w], i) => {
    const r = ROPES[rope], h = w * 1.3;
    const x0 = cx - w / 2;
    const cloth = new Cloth({ w, h, nx: res[0], ny: res[1], origin: [x0, ropeY(r, cx) - 0.01, r.z], pins: [0, res[0]] });
    cloth.gravity = -9.8 * 0.45;
    const tex = new T.CanvasTexture(clothCanvas(imgs[i]));
    tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const mat = new T.MeshPhysicalMaterial({ map: tex, side: T.DoubleSide, roughness: 0.82, sheen: 1, sheenRoughness: 0.55, sheenColor: new T.Color(0xffffff).multiplyScalar(0.35), shadowSide: T.DoubleSide });
    const mesh = new T.Mesh(cloth.geometry, mat);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.userData.k = i;
    scene.add(mesh);
    const pegs = [0, 1].map(() => { const m = new T.Mesh(pegGeo, pegMat); m.castShadow = true; scene.add(m); return m; });
    // spread: which way this piece slides when the courtyard opens
    const dir = Math.sign(cx - (phone ? 0 : 0.8)) || (i % 2 ? 1 : -1);
    return { cloth, mesh, pegs, rope: r, cx, w, dir, product: products[i % products.length], phase: Math.random() * 10 };
  });

  // dust in the sunlight
  const N = phone ? 140 : 320;
  const dust = new Float32Array(N * 3), dv = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { dust[i * 3] = (Math.random() - 0.5) * 8; dust[i * 3 + 1] = Math.random() * 3.6 - 1.6; dust[i * 3 + 2] = Math.random() * 2.6 - 0.9; }
  const dustGeo = new T.BufferGeometry(); dustGeo.setAttribute("position", new T.BufferAttribute(dust, 3));
  const dustMat = new T.PointsMaterial({ size: phone ? 0.03 : 0.022, map: dotTexture(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: 0xfff1d0, opacity: 0.75 });
  scene.add(new T.Points(dustGeo, dustMat));

  // sun shafts
  const shaftMat = new T.MeshBasicMaterial({ map: shaftTexture(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.32 });
  for (const [x, s] of [[-1.6, 1], [0.6, 0.7], [2.4, 0.85]]) {
    const m = new T.Mesh(new T.PlaneGeometry(1.1 * s, 9), shaftMat);
    m.position.set(x, 1.2, 0.2); m.rotation.z = -0.62; scene.add(m);
  }

  // ---------------------------------------------------------------- input
  const ray = new T.Raycaster();
  const ndc = new T.Vector2(9, 9);
  const pointer = { x: 0, y: 0, inside: false, vx: 0, vy: 0, lastX: 0, lastY: 0, lastT: 0 };
  let grab = null;           // { piece, plane, start }
  let hover = null;
  let tilt = [0, 0];
  let open = 0;              // 0..1, how far the courtyard has opened (scroll)
  let touched = false;

  const toNDC = (e) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  const hit = () => { ray.setFromCamera(ndc, camera); return ray.intersectObjects(pieces.map((p) => p.mesh), false)[0] || null; };
  const firstTouch = () => { if (!touched) { touched = true; onTouch?.(); } };

  canvas.addEventListener("pointermove", (e) => {
    toNDC(e);
    const now = performance.now(), dt = Math.max(8, now - pointer.lastT);
    pointer.vx = (e.clientX - pointer.lastX) / dt; pointer.vy = (e.clientY - pointer.lastY) / dt;
    pointer.lastX = e.clientX; pointer.lastY = e.clientY; pointer.lastT = now; pointer.inside = true;
    if (grab) {
      ray.setFromCamera(ndc, camera);
      const p = new T.Vector3();
      if (ray.ray.intersectPlane(grab.plane, p)) {
        const c = grab.piece.cloth;
        c.hx = p.x; c.hy = p.y; c.hz = p.z;
        if (Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) > 7) grab.moved = true;
      }
    }
    if (Math.hypot(pointer.vx, pointer.vy) > 0.05) firstTouch();
  });
  canvas.addEventListener("pointerleave", () => { pointer.inside = false; ndc.set(9, 9); hover = null; host.classList.remove("over-cloth"); });
  canvas.addEventListener("pointerdown", (e) => {
    toNDC(e);
    const h = hit(); if (!h) return;
    const piece = pieces[h.object.userData.k];
    const c = piece.cloth;
    c.held = c.nearest(h.point.x, h.point.y, h.point.z);
    c.hx = h.point.x; c.hy = h.point.y; c.hz = h.point.z;
    const nrm = new T.Vector3(); camera.getWorldDirection(nrm);
    grab = { piece, plane: new T.Plane().setFromNormalAndCoplanarPoint(nrm.negate(), h.point), sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false, id: e.pointerId };
    if (e.pointerType === "mouse") canvas.setPointerCapture(e.pointerId);
    host.classList.add("grabbing");
    firstTouch();
  });
  const release = (e, cancelled) => {
    if (!grab) return;
    const g = grab; grab = null;
    g.piece.cloth.held = -1;
    host.classList.remove("grabbing");
    if (!cancelled && !g.moved && performance.now() - g.t < 450) onOpen?.(g.piece.product);
  };
  canvas.addEventListener("pointerup", (e) => release(e, false));
  canvas.addEventListener("pointercancel", (e) => release(e, true));
  canvas.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && pieces[0]) { e.preventDefault(); onOpen?.(pieces[Math.floor(pieces.length / 2)].product); } });

  // a phone's tilt moves the air
  const onTilt = (e) => {
    if (e.gamma == null) return;
    tilt = [Math.max(-1, Math.min(1, e.gamma / 35)), Math.max(-1, Math.min(1, ((e.beta || 50) - 50) / 40))];
  };
  if (!reduced && "DeviceOrientationEvent" in window && typeof DeviceOrientationEvent.requestPermission !== "function") addEventListener("deviceorientation", onTilt);

  // ---------------------------------------------------------------- layout
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // keep the words readable: the cloth sits to the right on a wide screen, and below the words on a phone
    if (w >= 760) camera.setViewOffset(w, h, -w * 0.12, 0, w, h);
    else camera.setViewOffset(w, h, 0, -h * 0.2, w, h);
  }
  resize();
  new ResizeObserver(resize).observe(host);

  // ---------------------------------------------------------------- frame
  const wind = [0, 0, 0];
  const tmp = new T.Vector3();
  let t = 0, last = performance.now(), running = false, raf = 0, acc = 0;
  const STEP = 1 / 120;

  function place() {
    // the camera walks in as the courtyard opens
    const o = ease(open);
    const wide = !narrow();
    camera.position.set(wide ? 0.1 : 0, 0.32 + o * 0.25, (wide ? 6.2 : 8.4) - o * (wide ? 1.7 : 2.4));
    camera.lookAt(0, 0.15 + o * 0.2, 0);
    // pegs slide apart along their rope
    for (const p of pieces) {
      const slide = p.dir * o * (p.rope === ROPES[1] ? 2.4 : 1.4) * (0.6 + Math.abs(p.cx - (phone ? 0 : 0.8)) * 0.25) * (phone ? 1.9 : 1);
      const cx = p.cx + slide;
      const x0 = cx - p.w / 2, x1 = cx + p.w / 2;
      p.cloth.pin(0, x0, ropeY(p.rope, x0), p.rope.z);
      p.cloth.pin(1, x1, ropeY(p.rope, x1), p.rope.z);
      p.pegs[0].position.set(x0, ropeY(p.rope, x0) + 0.02, p.rope.z + 0.012);
      p.pegs[1].position.set(x1, ropeY(p.rope, x1) + 0.02, p.rope.z + 0.012);
    }
  }

  function simulate(dt) {
    t += dt;
    // the pointer's push, in world space, on the plane of each rope
    let gx = 0, gy = 0, gz = 0, at = null;
    if (pointer.inside && !grab) {
      const sp = Math.hypot(pointer.vx, pointer.vy);
      ray.setFromCamera(ndc, camera);
      at = ray.ray;
      gx = pointer.vx * 14; gy = -pointer.vy * 10; gz = -Math.min(sp, 3) * 16;
      pointer.vx *= 0.9; pointer.vy *= 0.9;
    }
    for (const p of pieces) {
      const b = breeze(t + p.phase, p.cx, reduced ? 0 : 1);
      wind[0] = b[0] + tilt[0] * 3.2; wind[1] = 0; wind[2] = b[2] - tilt[1] * 2.4;
      if (at) {
        at.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -p.rope.z), tmp);
        p.cloth.gust(tmp.x, tmp.y, tmp.z, 0.42, gx, gy, gz);
      }
      p.cloth.step(dt, wind);
    }
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    gov.tick(raw);
    place();
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 6) { simulate(STEP); acc -= STEP; n++; }
    if (n === 6) acc = 0;
    for (const p of pieces) p.cloth.sync();
    // dust drifts and swirls behind the hand
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      dv[k] += (Math.sin(t * 0.3 + i) * 0.0006 + wind[0] * 0.00004); dv[k + 1] += Math.cos(t * 0.21 + i * 1.7) * 0.0004 + 0.00005;
      dv[k] *= 0.96; dv[k + 1] *= 0.96;
      dust[k] += dv[k]; dust[k + 1] += dv[k + 1];
      if (dust[k + 1] > 2.2) dust[k + 1] = -1.6; if (dust[k] > 4.5) dust[k] = -4.5; if (dust[k] < -4.5) dust[k] = 4.5;
    }
    if (pointer.inside && Math.abs(pointer.vx) + Math.abs(pointer.vy) > 0.02) {
      ray.setFromCamera(ndc, camera);
      for (let i = 0; i < N; i++) {
        const k = i * 3; tmp.set(dust[k], dust[k + 1], dust[k + 2]);
        if (ray.ray.distanceSqToPoint(tmp) < 0.25) { dv[k] += pointer.vx * 0.004; dv[k + 1] -= pointer.vy * 0.004; }
      }
    }
    dustGeo.attributes.position.needsUpdate = true;
    // which cloth is under the pointer
    if (pointer.inside && !grab && matchMedia("(hover: hover)").matches) {
      const h = hit(); const k = h ? h.object.userData.k : -1;
      if (k !== hover) { hover = k; host.classList.toggle("over-cloth", k >= 0); }
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  // settle the cloth before the first frame so it starts hanging, not falling,
  // in short slices so the page keeps answering while it does
  place();
  for (let i = 0; i < 240; i++) {
    simulate(STEP);
    if (i % 30 === 29) await new Promise((r) => setTimeout(r, 0));
  }
  for (const p of pieces) p.cloth.sync();
  await warm(renderer, scene, camera);
  renderer.render(scene, camera);
  requestAnimationFrame(() => host.classList.remove("warming"));

  const start = () => { if (running || reduced) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); };
  const stop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? start() : stop())).observe(host);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : host.getBoundingClientRect().bottom > 0 && start()));
  start();

  return {
    setOpen(v) {
      open = Math.max(0, Math.min(1, v));
      if (reduced) { place(); for (let i = 0; i < 90; i++) simulate(STEP); for (const p of pieces) p.cloth.sync(); renderer.render(scene, camera); }
    },
  };
}

const ease = (x) => x * x * (3 - 2 * x);

function plasterTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 256);
  const d = x.getImageData(0, 0, 256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = 232 + Math.random() * 23; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; }
  x.putImageData(d, 0, 0);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 30, 0, 7); x.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(10, 5); t.colorSpace = T.SRGBColorSpace;
  return t;
}
function dotTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
function shaftTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 256;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, "rgba(255,230,180,0)"); g.addColorStop(0.5, "rgba(255,230,180,.55)"); g.addColorStop(1, "rgba(255,230,180,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(0.3, "rgba(0,0,0,1)"); v.addColorStop(1, "rgba(0,0,0,0)");
  x.globalCompositeOperation = "destination-in"; x.fillStyle = v; x.fillRect(0, 0, 64, 256);
  return new T.CanvasTexture(c);
}
