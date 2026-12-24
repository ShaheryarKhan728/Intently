// Two small cloth scenes built on cloth.js:
//   drape(): the quick look. The piece drops onto a wooden rod and settles; you can grab it, swing it, blow on it with the cursor.
//   cardCloth(): on a computer, the product card under the cursor becomes cloth hanging from its top edge and moves with your hand.
import * as T from "three";
import { Cloth, clothCanvas, breeze } from "./cloth.js";
import { swatchImage } from "./pattern.js";

const ease = (x) => 1 - (1 - x) ** 3;

export function drape(canvas, { reduced }) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 30);
  camera.position.set(0, 0, 4.4);
  const key = new T.DirectionalLight(0xfff1dc, 2.6); key.position.set(-2, 3, 3); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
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
      // start bunched up high, so it falls open
      for (let q = 0; q < cloth.n; q++) { const k = q * 3; cloth.pos[k + 1] = 1.0 + (cloth.pos[k + 1] - 1.0) * 0.18; cloth.pos[k + 2] = (Math.random() - 0.5) * 0.05; }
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

// ---------------------------------------------------------------- the card under the cursor
// One shared canvas is laid over whichever card the pointer is on. The card's print becomes cloth pinned along its top edge.
// At rest it is drawn flat and lit evenly, so it looks exactly like the picture underneath; only your hand makes it move.
export function cardCloth({ reduced }) {
  if (reduced || !matchMedia("(hover: hover) and (pointer: fine)").matches) return null;
  const canvas = document.createElement("canvas");
  canvas.className = "card-cloth";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: false }); } catch { canvas.remove(); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  const scene = new T.Scene();
  const PAD = 0.18;                       // room around the card for the cloth to move into
  const camera = new T.OrthographicCamera(-0.5 - PAD, 0.5 + PAD, 0.5 + PAD, -0.5 - PAD, -10, 10);
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide, transparent: true,
    uniforms: { map: { value: null }, aspect: { value: 0.75 }, light: { value: new T.Vector3(-0.35, 0.45, 1).normalize() } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 light; varying vec2 vUv; varying vec3 vN;
      void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n=-n;
        vec4 c = texture2D(map, vUv);
        float d = dot(n, light), flat = dot(vec3(0.,0.,1.), light);
        float shade = 1.0 + (d - flat) * 1.25;
        float sheen = pow(max(0.0, dot(reflect(-light, n), vec3(0.,0.,1.))), 18.0) * 0.18 * (1.0 - n.z);
        gl_FragColor = vec4(c.rgb * shade + sheen, c.a); }`,
  });
  let cloth = null, mesh = null, el = null, img = null, raf = 0, last = 0, acc = 0, t = 0, energy = 0, rect = null, aspect = 0.75;
  const ptr = { x: 0, y: 0, vx: 0, vy: 0, lx: 0, ly: 0, lt: 0, on: false };
  const NX = 12, NY = 16, STEP = 1 / 120, wind = [0, 0, 0];

  function build(h) {
    if (mesh) scene.remove(mesh);
    cloth = new Cloth({ w: 1, h, nx: NX, ny: NY, origin: [-0.5, h / 2, 0], pins: Array.from({ length: NX + 1 }, (_, i) => i) });
    cloth.gravity = -9.8 * 0.35; cloth.damp = 0.975;
    mesh = new T.Mesh(cloth.geometry, mat); mesh.frustumCulled = false; scene.add(mesh);
  }
  function fit() {
    rect = el.getBoundingClientRect();
    const pw = rect.width * (1 + PAD * 2), ph = rect.height + rect.width * PAD * 2;
    canvas.style.left = `${rect.left - rect.width * PAD}px`; canvas.style.top = `${rect.top - (rect.width * PAD)}px`;
    canvas.style.width = `${pw}px`; canvas.style.height = `${ph}px`;
    renderer.setSize(pw, ph, false);
    const hh = 0.5 / aspect;
    Object.assign(camera, { left: -0.5 - PAD, right: 0.5 + PAD, top: hh + PAD, bottom: -hh - PAD });
    camera.updateProjectionMatrix();
  }
  function frame(now) {
    raf = 0;
    if (!el) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
    fit();
    let n = 0;
    while (acc >= STEP && n < 6) {
      t += STEP;
      if (ptr.on) {
        const x = (ptr.x - rect.left) / rect.width - 0.5, y = (0.5 - (ptr.y - rect.top) / rect.height) / aspect;
        const sp = Math.min(2.5, Math.hypot(ptr.vx, ptr.vy));
        cloth.gust(x, y, 0, 0.32, ptr.vx * 6, -ptr.vy * 5, -sp * 9);
        ptr.vx *= 0.88; ptr.vy *= 0.88;
      }
      wind[0] = 0; wind[2] = 0;
      cloth.step(STEP, wind);
      acc -= STEP; n++;
    }
    if (n === 6) acc = 0;
    cloth.sync();
    renderer.render(scene, camera);
    // measure how far from flat it is; hand back to the picture once it has settled
    let e = 0; for (let q = 0; q < cloth.n; q++) e += Math.abs(cloth.pos[q * 3 + 2]);
    energy = e / cloth.n;
    if (!ptr.on && energy < 0.0015) { release(); return; }
    raf = requestAnimationFrame(frame);
  }
  function release() {
    if (img) img.style.visibility = "";
    canvas.style.opacity = "0";
    el = null; img = null;
  }
  async function attach(button) {
    if (el === button) return;
    if (el) release();
    const im = button.querySelector("img"); if (!im || !im.complete) return;
    el = button; img = im;
    aspect = button.clientWidth / button.clientHeight;
    build(1 / aspect);
    // redraw the print at screen resolution so the cloth is as sharp as the picture it replaces
    const dpr = Math.min(devicePixelRatio, 2), cv = document.createElement("canvas");
    cv.width = Math.round(button.clientWidth * dpr); cv.height = Math.round(button.clientHeight * dpr);
    cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.NoColorSpace; tex.minFilter = T.LinearFilter; tex.generateMipmaps = false;
    if (mat.uniforms.map.value) mat.uniforms.map.value.dispose();
    mat.uniforms.map.value = tex;
    fit();
    renderer.render(scene, camera);
    canvas.style.opacity = "1";
    img.style.visibility = "hidden";
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
  }

  return {
    move(e, button) {
      const now = performance.now(), dt = Math.max(8, now - ptr.lt);
      ptr.vx = (e.clientX - ptr.lx) / dt; ptr.vy = (e.clientY - ptr.ly) / dt; ptr.lx = e.clientX; ptr.ly = e.clientY; ptr.lt = now;
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true;
      if (button && Math.hypot(ptr.vx, ptr.vy) > 0.02) attach(button);
      if (el && !raf) { last = now; raf = requestAnimationFrame(frame); }
    },
    leave() { ptr.on = false; },
    drop() { ptr.on = false; if (el) release(); },
  };
}
