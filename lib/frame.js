// Helpers that keep the 3D scenes smooth on phones as well as laptops.

// Watches how long frames take and trades sharpness for smoothness: when the device can't keep
// up, the canvas draws fewer pixels; when it has room again, it sharpens back, a step at a time.
export function governor(renderer, { start, max = Math.min(devicePixelRatio, 2), min = 0.75, onChange = () => {} } = {}) {
  let dpr = Math.min(max, start ?? max), avg = 16.7, t = 0, calm = 0;
  renderer.setPixelRatio(dpr);
  const set = (v) => { dpr = v; renderer.setPixelRatio(v); onChange(v); avg = 16.7; t = 0; };
  return {
    get dpr() { return dpr; },
    // dt in seconds, from the frame loop
    tick(dt) {
      if (!(dt > 0) || dt > 0.25) return; // a pause (tab hidden, page busy) says nothing about drawing speed
      avg += (dt * 1000 - avg) * 0.06;
      if ((t += dt) < 1) return;
      t = 0;
      if (avg > 24 && dpr > min) { set(Math.max(min, +(dpr - 0.25).toFixed(2))); calm = 0; }
      else if (avg < 17.5 && dpr < max) { if (++calm >= 5) { set(Math.min(max, +(dpr + 0.25).toFixed(2))); calm = 0; } }
      else calm = 0;
    },
  };
}

// Builds every shader before the scene is shown, hidden parts included, so nothing stalls
// the page later when a new part comes into view. compileAsync lets the browser do it in the background.
export async function warm(renderer, scene, camera) {
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try {
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
    else renderer.compile(scene, camera);
  } catch { /* drawing will build what's left */ }
  hidden.forEach((o) => { o.visible = false; });
}

// Resolves once the page's opening motion has had its time and the browser is free,
// so heavy 3D building never lands in the middle of it.
export function afterIntro(ms = 1500) {
  return new Promise((done) => {
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(() => done(), { timeout: 700 }) : setTimeout(done, 30));
    const wait = ms - performance.now();
    if (wait > 0) setTimeout(idle, wait); else idle();
  });
}

// true on phones and small tablets
export const small = () => Math.min(innerWidth, innerHeight) < 760 || matchMedia("(pointer: coarse)").matches;
