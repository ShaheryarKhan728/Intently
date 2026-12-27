// Two small cloth scenes built on cloth.js:
//   drape(): the quick look. The piece drops onto a wooden rod and settles; you can grab it, swing it, blow on it with the cursor.
import * as T from "three";
import { Cloth, clothCanvas, breeze } from "./cloth.js";
import { swatchImage } from "./pattern.js";

const ease = (x) => 1 - (1 - x) ** 3;

export function drape(canvas, { reduced }) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, Math.min(innerWidth, innerHeight) < 760 ? 1.5 : 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 30);
  camera.position.set(0, 0, 4.4);
  const key = new T.DirectionalLight(0xfff1dc, 2.6); key.position.set(-2, 3, 3); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
  scene.add(key, new T.HemisphereLight(0xffffff, 0xe7c9b0, 1.3));
  const back = new T.Mesh(new T.PlaneGeometry(12, 12), new T.ShadowMaterial({ opacity: 0.16 }));
  back.position.z = -0.7; back.receiveShadow = true; scene.add(back);
  // the rod
  const rod = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.8, 16), new T.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.6 }));
  rod.rotation.z = Math.PI / 2; rod.position.set(0, 1.02, 0.02); rod.castShadow = true; scene.add(rod);
  for (const s of [-1, 1]) { const k = new T.Mesh(new T.SphereGeometry(0.055, 16, 12), rod.material); k.position.set(s * 0.92, 1.02, 0.02); scene.add(k); }

  let cloth = null, mesh = null, running = false, raf = 0, t = 0, last = 0, acc = 0, born = 0;
  const W = 1.5, H = 1.95, NX = 18, NY = 24;
  const ray = new T.Raycaster(), ndc = new T.Vector2(9, 9);
  const ptr = { inside: false, vx: 0, vy: 0, lx: 0, ly: 0, lt: 0 };
  let grab = null, tilt = [0, 0];

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.position.z = camera.aspect < 0.9 ? 4.6 : camera.aspect > 1.2 ? 4.4 / Math.min(1.4, camera.aspect) * 1.25 : 4.4;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => running && resize()).observe(canvas.parentElement);

  const toNDC = (e) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  canvas.addEventListener("pointermove", (e) => {
    toNDC(e);
    const now = performance.now(), dt = Math.max(8, now - ptr.lt);
    ptr.vx = (e.clientX - ptr.lx) / dt; ptr.vy = (e.clientY - ptr.ly) / dt; ptr.lx = e.clientX; ptr.ly = e.clientY; ptr.lt = now; ptr.inside = true;
    if (grab && cloth) {
      ray.setFromCamera(ndc, camera);
      const p = new T.Vector3();
      if (ray.ray.intersectPlane(grab.plane, p)) { cloth.hx = p.x; cloth.hy = p.y; cloth.hz = p.z; }
    }
  });
  canvas.addEventListener("pointerleave", () => { ptr.inside = false; });
  canvas.addEventListener("pointerdown", (e) => {
    if (!cloth) return;
    toNDC(e); ray.setFromCamera(ndc, camera);
    const h = ray.intersectObject(mesh, false)[0]; if (!h) return;
    cloth.held = cloth.nearest(h.point.x, h.point.y, h.point.z);
    cloth.hx = h.point.x; cloth.hy = h.point.y; cloth.hz = h.point.z;
    grab = { plane: new T.Plane(new T.Vector3(0, 0, 1), -h.point.z) };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("grabbing");
  });
  const up = () => { if (cloth) cloth.held = -1; grab = null; canvas.classList.remove("grabbing"); };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  const onTilt = (e) => { if (e.gamma != null) tilt = [Math.max(-1, Math.min(1, e.gamma / 30)), 0]; };
  if (!reduced && "DeviceOrientationEvent" in window && typeof DeviceOrientationEvent.requestPermission !== "function") addEventListener("deviceorientation", onTilt);

  const STEP = 1 / 120, wind = [0, 0, 0], tmp = new T.Vector3();
  function simulate(dt) {
    t += dt;
    const b = breeze(t, 0, 0.55);
    wind[0] = b[0] + tilt[0] * 4; wind[1] = 0; wind[2] = b[2] * 0.6;
    if (ptr.inside && !grab) {
      ray.setFromCamera(ndc, camera);
      ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), 0), tmp);
      const sp = Math.min(3, Math.hypot(ptr.vx, ptr.vy));
      cloth.gust(tmp.x, tmp.y, 0, 0.5, ptr.vx * 12, -ptr.vy * 8, -sp * 14);
      ptr.vx *= 0.9; ptr.vy *= 0.9;
    }
    // while it drops in, the pegs follow the rod down from above
    const k = Math.min(1, (t - born) / 0.9), y = 1.0 + (1 - ease(k)) * 1.6;
    cloth.pin(0, -W / 2, y, 0); cloth.pin(1, W / 2, y, 0);
    cloth.step(dt, wind);
  }
  function frame(now) {
    raf = 0; if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
    let n = 0; while (acc >= STEP && n < 6) { simulate(STEP); acc -= STEP; n++; } if (n === 6) acc = 0;
    cloth.sync();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  return {
    async show(p) {
      const img = await swatchImage(p, 600, 800);
      if (mesh) { scene.remove(mesh); mesh.material.map.dispose(); mesh.material.dispose(); }
      cloth = new Cloth({ w: W, h: H, nx: NX, ny: NY, origin: [-W / 2, 1.0, 0], pins: [0, NX] });
      cloth.gravity = -9.8 * 0.5;
      // it starts hanging above the frame and comes down with its pegs, so the hem trails and swings as it lands
      for (let q = 0; q < cloth.n; q++) cloth.pos[q * 3 + 2] = Math.sin(q * 1.7) * 0.004;
      cloth.prev.set(cloth.pos);
      cloth.shift(0, 1.6, 0);
      const tex = new T.CanvasTexture(clothCanvas(img, 768, 1024)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      mesh = new T.Mesh(cloth.geometry, new T.MeshPhysicalMaterial({ map: tex, side: T.DoubleSide, roughness: 0.8, sheen: 1, sheenRoughness: 0.5, sheenColor: new T.Color(0x555555), shadowSide: T.DoubleSide }));
      mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh);
      t = 0; born = 0; acc = 0;
      resize();
      if (reduced) { for (let i = 0; i < 400; i++) simulate(STEP); cloth.sync(); renderer.render(scene, camera); return; }
      running = true; last = performance.now(); raf = requestAnimationFrame(frame);
    },
    hide() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; up(); },
  };
}
