// The studio: one Three.js scene behind the whole page. The camera flies between stations as the page scrolls.
import * as T from "three";
import { governor, warm, small } from "../lib/frame.js";
import { cardCanvas, chipCanvas, drawPill, glowCanvas, kindOf, KIND } from "./cards.js";

const MINT = new T.Color("#8ef0c9");
const CLOUD = new T.Vector3(0, 6.2, -9); // centre of the meaning space
const SPREAD = new T.Vector3(12.5, 6.2, 7.5);
// where the search's light settles in each station: right of the copy (1), left (-1) or centred (0)
const SIDES = { desktop: [0, 0, -1, 1, 1, 0, 0, 0], mobile: [0, 0, 0, 0, 0, 0, 0, 0] };
const ANCHOR = { desktop: [1.7, 6.5, -6], mobile: [0, 7.3, -6] };
const KIND_ORDER = ["product", "article", "home", "recipe"];

// camera stations: [position, look-at]. Index matches data-station on the page's chapters.
const STATIONS = {
  desktop: [
    [[-2.1, 3.3, 11.2], [-2.5, 2.75, 0]], // 0 hero: the plinth sits low and right of the headline
    [[-0.6, 2.75, 6.8], [-1.25, 2.3, 0]], // 1 reads intent: the pill sits right of the copy
    [[-1.4, 7.1, 5.4], [0, 6.3, -8]], // 2 meaning space
    [[1.7, 6.1, 5.0], [0.2, 6.4, -8]], // 3 two searches
    [[-0.5, 6.6, 4.6], [0, 6.2, -8]], // 4 try it
    [[0, 6.1, 9.2], [0, 4.3, -9]], // 5 works on anything: four shelves above the copy
    [[2.7, 3.1, 8.4], [2.4, 2.35, 0]], // 6 one line to add: the pill sits left of the copy
    [[0, 4.2, 11.5], [0, 2.6, 0]], // 7 keys
  ],
  mobile: [
    [[0, 5.0, 11], [0, 4.6, 0]], // hero: the plinth sits under the buttons
    [[0, 3.4, 8.2], [0, 0.7, 0]], // the pill and its chips above the copy
    [[-0.4, 5.6, 6.0], [0, 4.6, -6]],
    [[0.4, 5.4, 5.6], [0, 4.6, -6]],
    [[0, 5.5, 5.2], [0, 4.6, -6]],
    [[0, 4.0, 3.0], [0, 3.1, -9]], // the shelves, smaller, in a 2 by 2 grid
    [[0, 4.4, 9], [0, -0.4, 0]],
    [[0, 4.6, 14], [0, 2.6, 0]],
  ],
};

export class Studio {
  constructor(canvas, index, { currency = "$" } = {}) {
    this.canvas = canvas;
    this.index = index;
    this.currency = currency;
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.station = 0; // float, set from scroll
    this.cluster = 0; // 0 = meaning layout, 1 = grouped by kind
    this.pointer = new T.Vector2();
    this.ptr = new T.Vector2();
    this.clock = new T.Clock();
    this.threads = [];
    this.active = new Map(); // id -> rank of current results
    this.build();
    this.resize();
    addEventListener("resize", () => this.resize());
    addEventListener("pointermove", (e) => {
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    });
  }

  // builds every shader out of sight, draws once, then starts the loop; the page fades the canvas in after
  async start() {
    // stand-ins for the chips and threads that come and go, so their shaders are built now with the rest
    const keepTex = new T.CanvasTexture(document.createElement("canvas"));
    const keepers = [
      new T.Mesh(new T.PlaneGeometry(0.01, 0.01), new T.MeshBasicMaterial({ map: keepTex, transparent: true, toneMapped: false, opacity: 0 })),
      new T.Line2(new T.LineGeometry().setPositions([0, 0, 0, 0, 0.01, 0]), new T.LineMaterial({ color: MINT, linewidth: 2, transparent: true, opacity: 0, worldUnits: false, toneMapped: false })),
    ];
    keepers.forEach((k) => { k.visible = false; k.frustumCulled = false; this.cloud.add(k); });
    await warm(this.renderer, this.scene, this.camera);
    this.renderer.shadowMap.needsUpdate = true;
    this.frame(0.016);
    this.clock.getDelta();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  build() {
    const r = (this.renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" }));
    this.mobile = innerWidth < 760;
    this.phone = small();
    // sharpness follows what the device can draw smoothly
    this.gov = governor(r, { start: Math.min(devicePixelRatio, this.phone ? 1.25 : 2), max: Math.min(devicePixelRatio, this.phone ? 1.75 : 2), min: this.phone ? 0.75 : 1 });
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = this.phone ? T.PCFShadowMap : T.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false; // the plinth and the pill never move, so their shadow is drawn once

    const s = (this.scene = new T.Scene());
    s.background = new T.Color("#101113");
    s.fog = new T.Fog("#101113", 16, 44);
    const pm = new T.PMREMGenerator(r);
    s.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.28;

    this.camera = new T.PerspectiveCamera(36, 1, 0.1, 120);
    this.camPos = new T.Vector3(...STATIONS.desktop[0][0]);
    this.camLook = new T.Vector3(...STATIONS.desktop[0][1]);

    // floor and soft shadow
    const floor = new T.Mesh(new T.CircleGeometry(60, 64), new T.MeshStandardMaterial({ color: "#17181b", roughness: 0.82, metalness: 0.0 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);

    // the plinth: a slab of dark stone
    const stone = new T.MeshStandardMaterial({ color: "#2b2c30", roughness: 0.86, metalness: 0.02 });
    const plinth = new T.Mesh(new T.RoundedBoxGeometry(4.2, 1.5, 1.7, 6, 0.06), stone);
    plinth.position.y = 0.75;
    plinth.castShadow = plinth.receiveShadow = true;
    s.add(plinth);
    const step = new T.Mesh(new T.RoundedBoxGeometry(5.2, 0.16, 2.4, 4, 0.04), stone);
    step.position.y = 0.08;
    step.receiveShadow = true;
    s.add(step);

    // the glass search pill on top
    const glass = new T.MeshPhysicalMaterial({
      color: "#ffffff", roughness: 0.12, metalness: 0, transmission: 1, thickness: 0.5, ior: 1.45,
      clearcoat: 1, clearcoatRoughness: 0.08, attenuationColor: new T.Color("#cfeee2"), attenuationDistance: 2.5,
    });
    // real refraction draws the whole scene a second time each frame; on a phone a clear coat over a tint reads the same
    if (this.phone) Object.assign(glass, { transmission: 0, transparent: true, opacity: 0.32, color: new T.Color("#dff5ec") });
    this.pill = new T.Mesh(new T.RoundedBoxGeometry(3.4, 0.62, 0.42, 10, 0.3), glass);
    this.pill.position.set(0, 1.86, 0.1);
    this.pill.castShadow = true;
    s.add(this.pill);
    // a frosted back panel so the glass has something to bend
    const back = new T.Mesh(new T.RoundedBoxGeometry(3.25, 0.5, 0.06, 6, 0.025), new T.MeshStandardMaterial({ color: "#1d1e21", roughness: 0.4 }));
    back.position.set(0, 1.86, -0.08);
    s.add(back);

    const pc = document.createElement("canvas");
    pc.width = 1280; pc.height = 220;
    this.pillCtx = pc.getContext("2d");
    this.pillTex = new T.CanvasTexture(pc);
    this.pillTex.colorSpace = T.SRGBColorSpace;
    const text = new T.Mesh(new T.PlaneGeometry(3.15, 0.54), new T.MeshBasicMaterial({ map: this.pillTex, transparent: true, toneMapped: false }));
    text.position.set(0, 1.86, 0.335);
    s.add(text);

    // lights: one hard key from above, a cool rim from behind, a whisper of fill
    const key = new T.SpotLight("#fff3e2", 90, 30, 0.42, 0.75, 1.6);
    key.position.set(0.6, 9.5, 3.2);
    key.target = plinth;
    key.castShadow = true;
    key.shadow.mapSize.set(this.mobile ? 1024 : 2048, this.mobile ? 1024 : 2048);
    key.shadow.bias = -0.0004;
    key.shadow.radius = 6;
    s.add(key);
    const rim = new T.DirectionalLight("#9ff5d6", 0.9);
    rim.position.set(-4, 5, -7);
    s.add(rim);
    s.add(new T.AmbientLight("#ffffff", 0.08));
    this.cloudLight = new T.PointLight("#8ef0c9", 0, 22, 1.4);
    s.add(this.cloudLight);

    // the beam of the key light, faint
    const beam = new T.Mesh(
      new T.ConeGeometry(2.9, 8.4, 48, 1, true),
      new T.MeshBasicMaterial({ color: "#fff1dc", transparent: true, opacity: 0.035, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
    );
    beam.position.set(0.3, 5.6, 1.6);
    beam.rotation.z = -0.06;
    s.add(beam);

    // dust in the light
    const n = this.mobile ? 500 : 1100;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = Math.random() * 13;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 30 - 4;
    }
    const dg = new T.BufferGeometry();
    dg.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    const dot = new T.CanvasTexture(glowCanvas("255,246,232"));
    this.dust = new T.Points(dg, new T.PointsMaterial({ color: "#f4eee2", map: dot, size: 0.07, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending }));
    s.add(this.dust);

    this.buildChips();
    this.buildCloud();
  }

  buildChips() {
    this.chipGroup = new T.Group();
    this.scene.add(this.chipGroup);
    this.chips = [];
  }

  // chips that float out of the pill: what the search was read as
  setChips(list) {
    for (const c of this.chips) {
      this.chipGroup.remove(c.mesh);
      c.mesh.material.map.dispose();
      c.mesh.geometry.dispose();
      (this.chipMats ||= []).push(c.mesh.material); // kept: a disposed material means its shader is built again next time, a visible stall
    }
    this.chips = list.map(([label, value, accent], i) => {
      const cv = chipCanvas(label, value, accent);
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      const h = 0.22, w = (h * cv.width) / cv.height;
      const mat = this.chipMats?.pop() || new T.MeshBasicMaterial({ transparent: true, toneMapped: false });
      mat.map = tex; mat.opacity = 0;
      const mesh = new T.Mesh(new T.PlaneGeometry(w, h), mat);
      // fan out above and to the right of the pill
      const slots = [[-1.55, 2.5], [0.05, 2.82], [-1.05, 3.16], [0.55, 3.5]];
      const [x, y] = slots[i % slots.length];
      mesh.userData.home = new T.Vector3(x + w / 2 - 0.4 + (this.mobile ? 0.45 : 0), y, 0.5 - i * 0.05);
      mesh.position.set(0, 1.86, 0.3);
      this.chipGroup.add(mesh);
      return { mesh, born: this.clock.getElapsedTime() + i * 0.12 };
    });
  }

  buildCloud() {
    this.cloud = new T.Group();
    this.cloud.position.copy(CLOUD);
    this.scene.add(this.cloud);
    this.cards = [];
    const geo = new T.PlaneGeometry(1.28, 0.8);
    const counts = {};
    this.index.products.forEach((p) => {
      const k = kindOf(p);
      counts[k] = (counts[k] || 0) + 1;
    });
    const seen = {};
    this.index.products.forEach((p) => {
      const tex = new T.CanvasTexture(cardCanvas(p, this.currency));
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, opacity: 0.9 }));
      const meaning = new T.Vector3(p.pos[0] * SPREAD.x, p.pos[1] * SPREAD.y, p.pos[2] * SPREAD.z);
      // grouped layout: four columns, one per kind
      const k = kindOf(p);
      const col = KIND_ORDER.indexOf(k);
      const j = (seen[k] = (seen[k] || 0) + 1) - 1;
      const per = Math.ceil(counts[k] / 3);
      const sub = Math.floor(j / per) - 1, row = j % per, zz = (j % 2) * 0.3 - Math.floor(j / per) * 0.35;
      const grouped = new T.Vector3((col - 1.5) * 4.3 + sub * 1.38, 1.2 - row * 0.9, zz);
      // on a phone the four shelves stand in a 2 by 2 grid, at 60% size
      const gx = ((col % 2) - 0.5) * 4.7, gy = -Math.floor(col / 2) * 5.4;
      const groupedM = new T.Vector3(gx + sub * 1.38, 1.2 - row * 0.9 + gy, zz).multiplyScalar(0.55);
      m.userData = { id: p.id, meaning, grouped, groupedM, seed: Math.random() * 6.28, focus: 0 };
      m.position.copy(meaning);
      this.cloud.add(m);
      this.cards.push(m);
    });
    // labels for the grouped layout
    this.groupLabels = KIND_ORDER.map((k, i) => {
      const cv = chipCanvas(String(i + 1).padStart(2, "0"), { product: "Shops", article: "Help centres", home: "Listings", recipe: "Recipes and content" }[k], k === "article");
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      const h = 0.36, w = (h * cv.width) / cv.height;
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, opacity: 0 }));
      m.position.set((i - 1.5) * 4.3, 2.3, 0.4);
      m.userData = { desk: m.position.clone(), phone: new T.Vector3(((i % 2) - 0.5) * 4.7, 2.3 - Math.floor(i / 2) * 5.4, 0.4).multiplyScalar(0.55) };
      this.cloud.add(m);
      return m;
    });

    // the search itself: a point of light
    this.star = new T.Group();
    const core = new T.Mesh(new T.SphereGeometry(0.11, 24, 16), new T.MeshBasicMaterial({ color: "#eafff6", toneMapped: false }));
    const glow = new T.Mesh(new T.PlaneGeometry(2.4, 2.4), new T.MeshBasicMaterial({ map: new T.CanvasTexture(glowCanvas()), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    this.star.add(core, glow);
    this.starGlow = glow;
    this.star.visible = false;
    this.cloud.add(this.star);
  }

  // show a result from engine.search(): light at the search, threads to the best matches
  show(res, top = 4) {
    this.clearThreads();
    this.active.clear();
    if (!res || !res.results.length) {
      this.star.visible = false;
      return;
    }
    const q = res.qpos;
    this.starTarget = new T.Vector3(q[0] * SPREAD.x, q[1] * SPREAD.y, q[2] * SPREAD.z + 0.6);
    if (!this.star.visible) this.star.position.copy(this.starTarget);
    this.star.visible = true;
    res.results.slice(0, top).forEach((r, i) => this.active.set(r.id, i));
    this.threadBorn = this.clock.getElapsedTime();
    this.pendingThreads = res.results.slice(0, top).map((r) => this.cards.find((c) => c.userData.id === r.id)).filter(Boolean);
  }

  clearThreads() {
    for (const t of this.threads) {
      this.cloud.remove(t.line);
      t.line.geometry.dispose();
      (this.lineMats ||= []).push(t.line.material); // kept, so the line shader isn't built again
    }
    this.threads = [];
  }

  makeThreads() {
    // threads are rebuilt each frame from the star to each card, as both move
    const LineGeometry = T.LineGeometry, LineMaterial = T.LineMaterial, Line2 = T.Line2;
    const size = this.renderer.getSize(new T.Vector2());
    const wanted = this.pendingThreads || [];
    while (this.threads.length < wanted.length) {
      const g = new LineGeometry();
      g.setPositions(new Array(3 * 24).fill(0));
      const mat = this.lineMats?.pop() || new LineMaterial({ color: MINT, linewidth: this.mobile ? 2 : 2.6, transparent: true, opacity: 0.95, worldUnits: false, toneMapped: false });
      mat.resolution.set(size.x, size.y);
      const line = new Line2(g, mat);
      line.frustumCulled = false;
      this.cloud.add(line);
      this.threads.push({ line });
    }
    const t = this.clock.getElapsedTime() - this.threadBorn;
    wanted.forEach((card, i) => {
      // end each thread at the near edge of its card, so the card sits on top of it
      const a = this.star.position;
      const b = card.position.clone();
      b.x += Math.sign(a.x - b.x || 1) * 0.6 * card.scale.x;
      const mid = a.clone().lerp(b, 0.5).add(new T.Vector3(0, 0.25, 0.5));
      const curve = new T.QuadraticBezierCurve3(a.clone(), mid, b.clone());
      const pts = curve.getPoints(23).flatMap((p) => [p.x, p.y, p.z]);
      const th = this.threads[i];
      th.line.geometry.setPositions(pts);
      const grow = this.reduced ? 1 : Math.min(1, Math.max(0, (t - i * 0.12) / 0.7));
      th.line.geometry.instanceCount = Math.max(1, Math.round(23 * grow));
    });
  }

  setQuery(text, caret = true) {
    drawPill(this.pillCtx, text, caret);
    this.pillTex.needsUpdate = true;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.mobile = w < 760;
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.needsUpdate = true;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 50 : 36;
    this.camera.updateProjectionMatrix();
    const size = new T.Vector2(w, h);
    for (const t of this.threads) t.line.material.resolution.copy(size);
  }

  stationAt(f) {
    const list = this.mobile ? STATIONS.mobile : STATIONS.desktop;
    const i = Math.max(0, Math.min(list.length - 1, Math.floor(f)));
    const j = Math.min(list.length - 1, i + 1);
    const t = f - i;
    const e = t * t * (3 - 2 * t);
    const p = new T.Vector3(...list[i][0]).lerp(new T.Vector3(...list[j][0]), e);
    const l = new T.Vector3(...list[i][1]).lerp(new T.Vector3(...list[j][1]), e);
    return [p, l];
  }

  // run the motion forward without drawing, then draw once (for slow machines and screenshots)
  settle(steps = 90) {
    for (let i = 0; i < steps; i++) this.frame(0.05, false);
    this.frame(0.05);
  }

  frame(step, draw = true) {
    const delta = this.clock.getDelta();
    if (draw && step === undefined) this.gov.tick(delta);
    const dt = step ?? Math.min(delta, 0.05);
    const time = this.clock.getElapsedTime();
    const k = this.reduced ? 1 : 1 - Math.pow(0.0009, dt); // smoothing
    const [p, l] = this.stationAt(this.station);
    this.ptr.lerp(this.pointer, 1 - Math.pow(0.02, dt));
    if (!this.reduced && !this.mobile) {
      p.x += this.ptr.x * 0.35;
      p.y -= this.ptr.y * 0.2;
    }
    this.camPos.lerp(p, k);
    this.camLook.lerp(l, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // the cloud brightens as the camera reaches it
    const inCloud = smooth(1.3, 2.2, this.station) * (1 - smooth(6.0, 6.8, this.station));
    this.cloudLight.position.copy(CLOUD).add(new T.Vector3(0, 1, 3));
    this.cloudLight.intensity = 14 * inCloud;
    this.cloud.visible = inCloud > 0.01 || this.station < 1.3;

    // chips belong to the "reads intent" station
    const chipW = smooth(0.4, 1, this.station) * (1 - smooth(1.4, 2, this.station));
    for (const c of this.chips) {
      const age = Math.max(0, time - c.born);
      const show = chipW * Math.min(1, age / 0.6);
      const target = this.pill.position.clone().lerp(c.mesh.userData.home, show);
      c.mesh.position.lerp(target, 1 - Math.pow(0.001, dt));
      c.mesh.position.y += Math.sin(time * 1.3 + c.born) * 0.0008;
      c.mesh.material.opacity = show;
      c.mesh.quaternion.copy(this.camera.quaternion);
    }

    // the whole space glides so the search's light settles beside the copy
    const sides = this.mobile ? SIDES.mobile : SIDES.desktop;
    const si = Math.max(0, Math.min(sides.length - 1, Math.round(this.station)));
    const side = sides[si];
    const anc = this.mobile ? ANCHOR.mobile : ANCHOR.desktop;
    const anchor = new T.Vector3(side * anc[0], anc[1], anc[2]);
    const want = this.star.visible && this.starTarget ? anchor.sub(this.starTarget) : CLOUD.clone();
    want.lerp(CLOUD, this.cluster);
    this.cloud.position.lerp(want, 1 - Math.pow(0.03, dt));

    // cards drift, face the camera, and the matches line up beside the light
    const hasActive = this.active.size > 0;
    // on a phone the weave and try-it copy fill the screen, so the space steps back behind it
    const phoneFade = this.mobile ? 1 - 0.7 * smooth(2.5, 2.9, this.station) * (1 - smooth(4.4, 4.8, this.station)) : 1;
    this.cards.forEach((m) => {
      const u = m.userData;
      const rank = this.active.has(u.id) ? this.active.get(u.id) : -1;
      const pulled = rank >= 0 && this.cluster < 0.5 && this.starTarget;
      const base = pulled ? this.starTarget.clone().add(fan(rank, side)) : u.meaning.clone().lerp(this.mobile ? u.groupedM : u.grouped, this.cluster);
      u.focus += ((rank >= 0 ? 1 : 0) - u.focus) * (1 - Math.pow(0.004, dt));
      if (!this.reduced) base.y += Math.sin(time * 0.6 + u.seed) * 0.06;
      m.position.lerp(base, 1 - Math.pow(0.01, dt));
      m.quaternion.copy(this.camera.quaternion);
      const dim = hasActive && this.cluster < 0.5 ? (rank >= 0 ? 1 : 0.1) : 0.92;
      m.material.opacity += (dim * inCloud * phoneFade - m.material.opacity) * (1 - Math.pow(0.01, dt));
      const sc = (1 + u.focus * 0.1 * (1 - this.cluster)) * (this.mobile ? 1 - 0.45 * this.cluster : 1);
      m.scale.setScalar(sc);
    });
    this.groupLabels.forEach((m) => {
      m.position.copy(this.mobile ? m.userData.phone : m.userData.desk);
      m.scale.setScalar(this.mobile ? 0.7 : 1);
      m.material.opacity = this.cluster * inCloud;
      m.quaternion.copy(this.camera.quaternion);
    });

    if (this.star.visible) {
      if (this.starTarget) this.star.position.lerp(this.starTarget, 1 - Math.pow(0.02, dt));
      this.starGlow.quaternion.copy(this.camera.quaternion);
      const pulse = this.reduced ? 1 : 1 + Math.sin(time * 2.4) * 0.08;
      this.star.scale.setScalar(pulse * (1 - this.cluster) * (0.3 + 0.7 * phoneFade));
      this.makeThreads();
      for (const t of this.threads) t.line.material.opacity = 0.95 * inCloud * (1 - this.cluster) * phoneFade;
    }

    if (!this.reduced) this.dust.rotation.y = time * 0.006;
    if (draw) this.renderer.render(this.scene, this.camera);
  }
}

// where the matches stand around the light: a short list on the copy's side, or a grid below it
function fan(i, side) {
  if (!side) return new T.Vector3(((i % 2) - 0.5) * 1.42, -0.8 - Math.floor(i / 2) * 0.92, 0.9);
  return new T.Vector3(side * (1.55 + 0.14 * Math.abs(i - 1.5)), 1.38 - i * 0.92, 0.9 - Math.abs(i - 1.5) * 0.08);
}

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
