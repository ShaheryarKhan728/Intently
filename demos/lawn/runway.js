// The results as a lookbook. The pieces hang in one line that runs back into a haze; the front one is the one you are looking at.
// Drag, swipe, use the arrows or tap a piece further back and the whole line walks forward. Tap the front piece to open it.
// One number, p, drives everything: each piece's depth is d = i - p, and its place, size, blur and fade are read from a table.

// depth stops for d = -1 (leaving past the right edge) to d = 5 (just coming out of the haze), as fractions of the stage
const KX = [1.16, 0.64, 0.42, 0.29, 0.195, 0.12, 0.06];   // centre x
const KT = [0.0, 0.09, 0.19, 0.25, 0.29, 0.315, 0.33];     // top edge, where the pegs are
const KH = [0.98, 0.78, 0.54, 0.41, 0.315, 0.245, 0.19];   // height
const KB = [0, 0, 1.4, 3.6, 7, 11, 15];                     // blur in px
const KO = [1, 1, 1, 1, 0.88, 0.5, 0];                      // opacity
const PHONE = { KX: [1.3, 0.56, 0.3, 0.17, 0.08, 0.02, -0.03], KT: [0.02, 0.07, 0.2, 0.27, 0.31, 0.335, 0.35], KH: [0.98, 0.8, 0.52, 0.39, 0.3, 0.235, 0.18] };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const pad = (n) => String(n).padStart(2, "0");

export function runway(root, { onOpen, onChange, reduced }) {
  const stage = root.querySelector(".rw-stage"), line = root.querySelector(".rw-line"), rope = root.querySelector(".rw-rope path");
  const ring = root.querySelector(".rw-ring");
  let items = [], els = [], p = 0, target = 0, W = 0, H = 0, phone = false, raf = 0, last = 0, front = -1, speed = 0.0072;

  function size() {
    W = stage.clientWidth; H = stage.clientHeight; phone = innerWidth <= 760;
    root.querySelector(".rw-rope").setAttribute("viewBox", `0 0 ${W} ${H}`);
    paint();
  }
  new ResizeObserver(size).observe(stage);

  function paint() {
    const T = phone ? { ...PHONE, KB, KO } : { KX, KT, KH, KB, KO };
    const v = clamp(target - p, -1.5, 1.5);           // how fast the line is walking, for the sway
    const pegs = [];
    els.forEach((el, i) => {
      const d = i - p;
      if (d < -1.2 || d > 5.2) { if (el.style.visibility !== "hidden") el.style.visibility = "hidden"; return; }
      if (el.style.visibility) el.style.visibility = "";
      const k = clamp(d + 1, 0, 6), a = Math.floor(k), b = Math.min(6, a + 1), t = k - a, mix = (A) => A[a] + (A[b] - A[a]) * t;
      const h = mix(T.KH) * H, w = h * 0.75, x = mix(T.KX) * W - w / 2, y = mix(T.KT) * H, s = h / H;
      // cloth trails behind as the line walks: the hem swings back, more for the pieces nearest you
      const sway = -v * 9 * (1.2 - Math.min(1, Math.abs(d) / 4));
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(4)}) skewX(${sway.toFixed(2)}deg)`;
      const f = mix(T.KB) / s, fs = f < 0.25 ? "none" : `blur(${f.toFixed(1)}px)`;
      if (el._f !== fs) { el._f = fs; el.style.filter = fs; }
      const o = mix(T.KO).toFixed(3); if (el._o !== o) { el._o = o; el.style.opacity = o; }
      el.style.zIndex = String(100 - Math.round(d * 10));
      pegs.push([x + w * 0.1, y], [x + w * 0.9, y]);
    });
    // one rope through every peg, sagging a little between them
    pegs.sort((m, n) => m[0] - n[0]);
    if (pegs.length) {
      let path = `M${-20} ${(pegs[0][1] + 6).toFixed(1)}`;
      for (let j = 0; j < pegs.length; j++) {
        const [px, py] = pegs[j], prev = j ? pegs[j - 1] : [-20, pegs[0][1] + 6];
        path += ` Q${((prev[0] + px) / 2).toFixed(1)} ${(Math.max(prev[1], py) + Math.min(14, Math.abs(px - prev[0]) * 0.06)).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      path += ` L${W + 20} ${(pegs[pegs.length - 1][1] - 10).toFixed(1)}`;
      rope.setAttribute("d", path);
    } else rope.setAttribute("d", "");
    const now = clamp(Math.round(p), 0, Math.max(0, items.length - 1));
    root.style.setProperty("--roll", clamp(p, 0, Math.max(0, items.length - 1)).toFixed(4));
    if (now !== front && items.length) {
      front = now;
      els.forEach((el, i) => el.classList.toggle("front", i === now));
      onChange?.(items[now], now, items.length);
    }
  }

  function frame(t) {
    raf = 0;
    const dt = Math.min(100, t - last) || 16; last = t;
    if (reduced) p = target; else p += (target - p) * (1 - Math.exp(-dt * speed));
    if (Math.abs(target - p) < 0.0005) { p = target; speed = 0.0072; }
    paint();
    if (p !== target) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const go = (n) => { target = clamp(n, 0, Math.max(0, items.length - 1)); kick(); };

  // ------------------------------------------------------------ hand
  let down = false, sx = 0, st = 0, moved = 0, sy = 0, axis = "";
  const pull = () => Math.max(120, W * (phone ? 0.45 : 0.22));
  stage.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    down = true; sx = e.clientX; sy = e.clientY; st = target; moved = 0; axis = "";
    ring?.classList.add("drag");
  });
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    if (ring) ring.style.transform = `translate3d(${(e.clientX - r.left).toFixed(1)}px,${(e.clientY - r.top).toFixed(1)}px,0)`;
    if (!down) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!axis && Math.hypot(dx, dy) > 6) { axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y"; if (axis === "x") stage.setPointerCapture(e.pointerId); }
    if (axis !== "x") return;
    moved = Math.max(moved, Math.abs(dx));
    // pull the front piece out to the right and the line comes forward
    target = clamp(st + dx / pull(), -0.35, items.length - 0.65); kick();
  });
  const release = (e) => {
    if (!down) return; down = false; ring?.classList.remove("drag");
    if (moved < 6 && axis !== "y" && e.type === "pointerup") {
      const hit = e.target.closest?.(".rw-piece");
      if (hit) { const i = +hit.dataset.i; if (i === Math.round(target)) onOpen?.(items[i]); else go(i); }
      return;
    }
    go(Math.round(target));
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") ring?.classList.add("show"); });
  stage.addEventListener("pointerleave", () => ring?.classList.remove("show"));
  // a sideways swipe on a trackpad walks the line; an up-and-down scroll still scrolls the page
  let wt = 0;
  stage.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    target = clamp(target + clamp(e.deltaX, -120, 120) / 380, -0.35, items.length - 0.65); kick();
    clearTimeout(wt); wt = setTimeout(() => go(Math.round(target)), 140);
  }, { passive: false });
  root.addEventListener("keydown", (e) => {
    if (e.target.closest("button:not(.rw-piece)")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(Math.round(target) + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(Math.round(target) - 1); }
    if (e.key === "Enter" && items[front]) { e.preventDefault(); onOpen?.(items[front]); }
  });

  return {
    // a new set of pieces walks in out of the haze, the first one arriving at the front
    set(list, art) {
      items = list; front = -1;
      line.innerHTML = list.map((it, i) =>
        `<button type="button" class="rw-piece" data-i="${i}" tabindex="-1" aria-hidden="true"><img src="${art(it)}" alt="" width="300" height="400" draggable="false"></button>`).join("");
      els = [...line.children];
      size();
      target = 0; p = reduced ? 0 : -5.2; speed = 0.0042;
      paint(); kick();
    },
    go, next: () => go(Math.round(target) + 1), prev: () => go(Math.round(target) - 1),
    get index() { return Math.round(target); },
  };
}
