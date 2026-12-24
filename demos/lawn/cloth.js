// A small cloth simulation (Verlet particles held together by distance constraints).
// Used for the hanging fabric in the hero, the piece you hold in the quick look, and a product card under the cursor.
// Every piece of cloth here moves only because of what acts on it: gravity, a light breeze, the pointer, a tilt of the phone, or scrolling.
import * as T from "three";

export class Cloth {
  // origin: world position of the top-left corner. pins: indices into the top row that are held (pegs).
  constructor({ w = 1, h = 1.33, nx = 16, ny = 22, origin = [0, 0, 0], pins = null, mass = 1 }) {
    this.nx = nx; this.ny = ny; this.w = w; this.h = h;
    const n = (nx + 1) * (ny + 1);
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.force = new Float32Array(n * 3);
    this.free = new Uint8Array(n).fill(1);
    const [ox, oy, oz] = origin;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = (j * (nx + 1) + i) * 3;
      this.pos[k] = ox + (i / nx) * w; this.pos[k + 1] = oy - (j / ny) * h; this.pos[k + 2] = oz;
    }
    this.prev.set(this.pos);
    // pegs: each pin holds one particle of the top row at a target that can move (slid along a rope by scrolling)
    this.pins = (pins || [0, nx]).map((i) => ({ i, x: this.pos[i * 3], y: this.pos[i * 3 + 1], z: this.pos[i * 3 + 2] }));
    for (const p of this.pins) this.free[p.i] = 0;
    // constraints: structural, shear and bend
    const c = [];
    const id = (i, j) => j * (nx + 1) + i;
    const add = (a, b) => { const dx = this.pos[a * 3] - this.pos[b * 3], dy = this.pos[a * 3 + 1] - this.pos[b * 3 + 1]; c.push(a, b, Math.hypot(dx, dy)); };
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      if (i < nx) add(id(i, j), id(i + 1, j));
      if (j < ny) add(id(i, j), id(i, j + 1));
      if (i < nx && j < ny) { add(id(i, j), id(i + 1, j + 1)); add(id(i + 1, j), id(i, j + 1)); }
      if (i < nx - 1) add(id(i, j), id(i + 2, j));
      if (j < ny - 1) add(id(i, j), id(i, j + 2));
    }
    this.c = new Float32Array(c);
    this.held = -1; this.hx = 0; this.hy = 0; this.hz = 0;
    this.damp = 0.985; this.gravity = -9.8 * mass * 0.32; this.iters = 5;
    this.geometry = this.makeGeometry();
  }

  makeGeometry() {
    const { nx, ny } = this;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    const uv = new Float32Array(this.n * 2);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = (j * (nx + 1) + i) * 2; uv[k] = i / nx; uv[k + 1] = 1 - j / ny; }
    g.setAttribute("uv", new T.BufferAttribute(uv, 2));
    const idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  pin(k, x, y, z) { const p = this.pins[k]; p.x = x; p.y = y; p.z = z; }

  // Move every particle by the same amount, keeping their speed (used to drop the quick-look cloth in from above)
  shift(dx, dy, dz) { for (let k = 0; k < this.n * 3; k += 3) { this.pos[k] += dx; this.pos[k + 1] += dy; this.pos[k + 2] += dz; this.prev[k] += dx; this.prev[k + 1] += dy; this.prev[k + 2] += dz; } }

  nearest(x, y, z) {
    let best = -1, bd = Infinity;
    for (let q = 0; q < this.n; q++) {
      const k = q * 3, d = (this.pos[k] - x) ** 2 + (this.pos[k + 1] - y) ** 2 + (this.pos[k + 2] - z) ** 2;
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  // wind: [x,y,z] breeze; it pushes harder where the cloth faces it, the way a sail fills
  step(dt, wind, extra) {
    const { pos, prev, force, free, n } = this;
    const nrm = this.geometry.attributes.normal.array;
    const dt2 = dt * dt, damp = this.damp, g = this.gravity;
    for (let q = 0; q < n; q++) {
      const k = q * 3;
      if (!free[q] || q === this.held) { prev[k] = pos[k]; prev[k + 1] = pos[k + 1]; prev[k + 2] = pos[k + 2]; continue; }
      const nx = nrm[k], ny = nrm[k + 1], nz = nrm[k + 2];
      const wd = wind[0] * nx + wind[1] * ny + wind[2] * nz;
      const ax = nx * wd + wind[0] * 0.12 + force[k];
      const ay = ny * wd + wind[1] * 0.12 + force[k + 1] + g;
      const az = nz * wd + wind[2] * 0.12 + force[k + 2];
      const x = pos[k], y = pos[k + 1], z = pos[k + 2];
      pos[k] += (x - prev[k]) * damp + ax * dt2;
      pos[k + 1] += (y - prev[k + 1]) * damp + ay * dt2;
      pos[k + 2] += (z - prev[k + 2]) * damp + az * dt2;
      prev[k] = x; prev[k + 1] = y; prev[k + 2] = z;
    }
    if (extra) extra(this);
    const c = this.c, cl = c.length;
    for (let it = 0; it < this.iters; it++) {
      for (let m = 0; m < cl; m += 3) {
        const a = c[m] * 3, b = c[m + 1] * 3, rest = c[m + 2];
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const fa = free[c[m]] && c[m] !== this.held, fb = free[c[m + 1]] && c[m + 1] !== this.held;
        if (!fa && !fb) continue;
        const diff = (d - rest) / d * (fa && fb ? 0.5 : 1);
        const ox = dx * diff, oy = dy * diff, oz = dz * diff;
        if (fa) { pos[a] += ox; pos[a + 1] += oy; pos[a + 2] += oz; }
        if (fb) { pos[b] -= ox; pos[b + 1] -= oy; pos[b + 2] -= oz; }
      }
      for (const p of this.pins) { const k = p.i * 3; pos[k] = p.x; pos[k + 1] = p.y; pos[k + 2] = p.z; }
      if (this.held >= 0) { const k = this.held * 3; pos[k] = this.hx; pos[k + 1] = this.hy; pos[k + 2] = this.hz; }
    }
    force.fill(0);
  }

  sync() {
    const g = this.geometry;
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }

  // a push from the pointer: particles near (x,y) get a shove, strongest at the centre
  gust(x, y, z, radius, fx, fy, fz) {
    const { pos, force, n } = this, r2 = radius * radius;
    for (let q = 0; q < n; q++) {
      const k = q * 3, dx = pos[k] - x, dy = pos[k + 1] - y, dz = (pos[k + 2] - z) * 0.5, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2) continue;
      const f = 1 - d2 / r2, s = f * f;
      force[k] += fx * s; force[k + 1] += fy * s; force[k + 2] += fz * s;
    }
  }
}

// A product's block-print swatch as a texture, with a faint weave so it reads as cloth up close.
export function clothCanvas(img, w = 512, h = 683) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const x = cv.getContext("2d");
  x.drawImage(img, 0, 0, w, h);
  x.globalAlpha = 0.07;
  x.fillStyle = "#000";
  for (let y = 0; y < h; y += 3) x.fillRect(0, y, w, 1);
  x.fillStyle = "#fff";
  for (let i = 0; i < w; i += 3) x.fillRect(i, 0, 1, h);
  x.globalAlpha = 1;
  return cv;
}

// Simple wind that changes over time and place, like air in an open courtyard.
export function breeze(t, x, strength = 1) {
  const s = Math.sin(t * 0.6 + x * 0.9) * 0.5 + Math.sin(t * 1.7 + x * 2.3) * 0.25 + Math.sin(t * 0.23) * 0.6;
  return [s * 0.6 * strength, 0, (0.9 + s) * 1.1 * strength];
}
