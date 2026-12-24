import Lenis from "../vendor/lenis.mjs";
import { loadIndex, search } from "./engine.js";
import { Studio } from "./scene.js";
import { kindOf, metaOf } from "./cards.js";

const CFG = Object.assign(
  { name: "Intently", apiBase: "", publicKey: "", currency: "$", formMode: "preview", requestEndpoint: "", contactNote: "" },
  window.INTENTLY_CONFIG || {},
);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const HERO_QUERIES = [
  "waterproof jacket under $100",
  "flat in lisbon under 2000",
  "can't log in",
  "something warm for a cold night",
  "comfort food when I'm sick",
];
const WEAVE_QUERY = "something warm for a cold night";
const EXAMPLES = [
  "somewhere with a garden for my dog",
  "how do I get my money back",
  "gift for a coffee lover",
  "no stairs",
  "my parcel never arrived",
  "boots for a wedding under $200",
];

$$("[data-name]").forEach((el) => (el.textContent = CFG.name));
if (CFG.name !== "Intently") document.title = document.title.replace("Intently", CFG.name);

const index = await loadIndex("data/");
await document.fonts.ready; // card textures are drawn with the site's fonts
const studio = new Studio($("#studio"), index, { currency: CFG.currency });
const byId = new Map(index.products.map((p) => [p.id, p]));

// ------------------------------------------------------------ smooth scroll and the camera
const lenis = reduced ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
if (lenis) {
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  document.documentElement.classList.add("lenis");
}
gsap.registerPlugin(ScrollTrigger);

const chapters = $$("[data-station]");
const bar = $(".progress-bar i"), num = $(".progress-n");
function stationFromScroll() {
  const focus = scrollY + innerHeight * 0.5;
  let s = 0;
  for (let i = 0; i < chapters.length; i++) {
    const el = chapters[i];
    const top = el.offsetTop, h = el.offsetHeight;
    if (focus >= top) {
      const local = Math.min(1, (focus - top) / h);
      s = i + Math.max(0, Math.min(1, (local - 0.55) / 0.45));
    }
  }
  return Math.min(chapters.length - 1, s);
}
function onScroll() {
  const s = stationFromScroll();
  studio.station = s;
  studio.cluster = smooth(4.55, 5.0, s) * (1 - smooth(5.45, 5.9, s));
  const n = Math.min(6, Math.floor(s + 0.45));
  num.textContent = String(n).padStart(2, "0");
  bar.style.transform = `scaleX(${Math.min(1, scrollY / (document.documentElement.scrollHeight - innerHeight))})`;
  chooseSceneQuery(s);
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", onScroll);

// links scroll smoothly too
$$('a[href^="#"]').forEach((a) =>
  a.addEventListener("click", (e) => {
    const t = $(a.getAttribute("href"));
    if (!t) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(t, { duration: 1.8, offset: 0 });
    else t.scrollIntoView();
  }),
);

// ------------------------------------------------------------ what the scene shows
let loopRes = null, tryRes = null, sceneKey = "";
const spaceRes = strong(search(index, "can't log in", { limit: 8 }));
const weaveAll = search(index, WEAVE_QUERY, { limit: 12 });
const weaveRes = strong(weaveAll);
function chooseSceneQuery(s) {
  let res = loopRes, key = "loop:" + (loopRes?.query || "");
  if (s >= 1.5 && s < 2.5) { res = spaceRes; key = "space"; }
  else if (s >= 2.5 && s < 3.5) { res = weaveRes; key = "weave"; }
  else if (s >= 3.5) { res = tryRes; key = "try:" + (tryRes?.query || ""); }
  if (key !== sceneKey) {
    sceneKey = key;
    studio.show(res);
  }
}

// ------------------------------------------------------------ the search pill types by itself
function readingOf(res) {
  const f = res.filters, out = [];
  if (f.category) out.push(["kind", f.category]);
  if (f.price_max != null || f.price_min != null) out.push(["budget", priceText(f)]);
  if (f.colors.length) out.push(["colour", f.colors.join(", ")]);
  out.push(["meaning", f.search_text || res.query, true]);
  return out;
}
function priceText(f) {
  const m = (n) => CFG.currency + Number(n).toLocaleString("en-US");
  if (f.price_min != null && f.price_max != null) return `${m(f.price_min)} to ${m(f.price_max)}`;
  if (f.price_max != null) return `under ${m(f.price_max)}`;
  return `over ${m(f.price_min)}`;
}
function setReading(res) {
  const list = readingOf(res);
  studio.setChips(list);
  $("#reading").innerHTML = list.map(([k, v, a]) => `<li class="${a ? "accent" : ""}"><b>${esc(k)}</b><span>${esc(v)}</span></li>`).join("");
}

// keep the clear matches only: the small demo model is honest about a few, noisy about the rest
function strong(res, max = 4) {
  const top = res.results[0]?.score || 0;
  const results = res.results.filter((r, i) => i === 0 || r.score >= top * 0.62).slice(0, max);
  return { ...res, results };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function heroLoop() {
  let i = 0;
  studio.setQuery("", true);
  for (;;) {
    const q = HERO_QUERIES[i % HERO_QUERIES.length];
    if (!reduced) {
      for (let c = 1; c <= q.length; c++) {
        studio.setQuery(q.slice(0, c), true);
        await sleep(42 + Math.random() * 50);
      }
    } else studio.setQuery(q, false);
    loopRes = strong(search(index, q, { limit: 8 }));
    setReading(loopRes);
    chooseSceneQuery(studio.station);
    if (sceneKey.startsWith("loop")) { sceneKey = ""; chooseSceneQuery(studio.station); }
    // blink the caret while it rests
    for (let b = 0; b < 8; b++) { studio.setQuery(q, b % 2 === 0); await sleep(380); }
    if (!reduced) for (let c = q.length; c >= 0; c -= 2) { studio.setQuery(q.slice(0, c), true); await sleep(14); }
    i++;
  }
}
heroLoop();

// ------------------------------------------------------------ chapter 3: the weave
(function weave() {
  $("#weave-q").textContent = WEAVE_QUERY;
  const item = (p, extra = "") => `<li>${esc(p.title)}<i>${esc(metaOf(p, CFG.currency))}${extra}</i></li>`;
  $('[data-col="keyword"]').innerHTML = weaveAll.keyword.slice(0, 4).map((id) => item(byId.get(id))).join("") || "<li>No exact words match</li>";
  $('[data-col="meaning"]').innerHTML = weaveAll.meaning.slice(0, 4).map((id) => item(byId.get(id))).join("");
  $('[data-col="merged"]').innerHTML = weaveRes.results.slice(0, 4).map((r) => item(r, why(r, " · "))).join("");
})();
function why(r, sep = "") {
  const bits = [];
  if (r.keyword_rank) bits.push(`words #${r.keyword_rank}`);
  if (r.meaning_rank) bits.push(`meaning #${r.meaning_rank}`);
  return bits.length ? sep + bits.join(", ") : "";
}

// ------------------------------------------------------------ chapter 4: try it
(function tryIt() {
  const form = $("#try-form"), input = $("#try-input"), list = $("#results"), readout = $("#readout");
  $("#examples").innerHTML = EXAMPLES.map((q) => `<button type="button" class="chip" aria-pressed="false">${esc(q)}</button>`).join("");
  const run = (q) => {
    q = q.trim();
    if (!q) return;
    const all = search(index, q, { limit: 6 });
    const res = strong(all);
    tryRes = res;
    $$("#examples .chip").forEach((c) => c.setAttribute("aria-pressed", c.textContent === q));
    readout.innerHTML = readingOf(res).map(([k, v, a]) => `<span class="${a ? "meaning" : ""}">${esc(k)} <b>${esc(v)}</b></span>`).join("") +
      `<span>${res.results.length} clear ${res.results.length === 1 ? "match" : "matches"} · ${all.timings_ms.total} ms</span>`;
    list.innerHTML = res.results.length
      ? res.results.slice(0, 4).map((r) => {
          return `<li data-kind="${kindOf(r)}"><div><b>${esc(r.title)}</b><small>${esc(metaOf(r, CFG.currency))}</small></div><p class="why">${why(r).replace(/, /g, "<br>").replace(/(#\d+)/g, "<em>$1</em>")}</p></li>`;
        }).join("")
      : `<li><div><b>Nothing fits that yet</b><small>Try a wider budget, or other words</small></div></li>`;
    sceneKey = "";
    chooseSceneQuery(studio.station);
    if (!reduced) gsap.from("#results li", { y: 14, opacity: 0, stagger: 0.05, duration: 0.5, ease: "power3.out" });
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); run(input.value); });
  let t;
  input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => run(input.value), 260); });
  $("#examples").addEventListener("click", (e) => {
    const c = e.target.closest(".chip");
    if (!c) return;
    input.value = c.textContent;
    run(c.textContent);
  });
  input.value = EXAMPLES[0];
  run(EXAMPLES[0]);
})();

// ------------------------------------------------------------ chapter 6: code
(function code() {
  const host = CFG.apiBase || "https://api.your-domain.com";
  const key = CFG.publicKey || "pk_your_public_key";
  const snippets = {
    tag: `<span class="c">&lt;!-- your search box starts understanding people --&gt;</span>\n&lt;div id="intently"&gt;&lt;/div&gt;\n&lt;script src=<span class="s">"${esc(host)}/widget.js"</span>\n        data-key=<span class="s">"${esc(key)}"</span> async&gt;&lt;/script&gt;`,
    api: `curl <span class="s">"${esc(host)}/v1/search?q=flat%20in%20lisbon%20under%202000&amp;limit=10"</span> \\\n  -H <span class="s">"X-Search-Key: ${esc(key)}"</span>\n\n<span class="c"># returns the results, what the search was read as, and why each one matched</span>`,
    upload: `curl -X POST ${esc(host)}/v1/products/csv \\\n  -H <span class="s">"Authorization: Bearer sk_your_admin_key"</span> \\\n  -F file=@catalogue.csv\n\n<span class="c"># any rows with a title and text: products, articles, listings, recipes</span>`,
  };
  const body = $("#code-body"), tabs = $$(".tabs button");
  const show = (k) => {
    body.innerHTML = snippets[k];
    tabs.forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === k));
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => show(b.dataset.tab));
    b.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length];
      show(n.dataset.tab);
      n.focus();
    });
  });
  show("tag");
  const copy = $("#copy");
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(body.textContent); }
    catch { getSelection().selectAllChildren(body); }
    copy.classList.add("done");
    copy.setAttribute("aria-label", "Copied");
    setTimeout(() => { copy.classList.remove("done"); copy.removeAttribute("aria-label"); }, 1800);
  });
})();

// ------------------------------------------------------------ the key request form
(function keys() {
  const form = $("#keys-form"), status = $("#form-status"), btn = form.querySelector(".send"), label = btn.querySelector(".send-label");
  if (CFG.contactNote) $("#contact-note").textContent = CFG.contactNote;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.className = "form-status";
    $$("[aria-invalid]", form).forEach((el) => el.removeAttribute("aria-invalid"));
    if (!form.checkValidity()) {
      const bad = form.querySelector(":invalid");
      bad.setAttribute("aria-invalid", "true");
      status.textContent = `Please fill in ${bad.closest("label")?.querySelector("span")?.textContent.toLowerCase() || "the highlighted field"}.`;
      status.classList.add("err");
      bad.focus();
      return;
    }
    if (form.company_url.value) return; // a bot filled the hidden field
    const data = new FormData(form);
    const payload = Object.fromEntries([...data.entries()].filter(([k]) => !["form-name", "company_url"].includes(k)));
    btn.classList.add("busy");
    btn.disabled = true;
    label.textContent = "Sending";
    const wait = sleep(1300); // let the bar fill, so the press feels like it did something
    try {
      if (CFG.formMode === "netlify") {
        const r = await fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data).toString() });
        if (!r.ok) throw new Error(r.status);
      } else if (CFG.formMode === "endpoint" && CFG.requestEndpoint) {
        const r = await fetch(CFG.requestEndpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload) });
        if (!r.ok) throw new Error(r.status);
      } else {
        await wait;
        status.textContent = "This preview isn't connected to an inbox yet, so nothing was sent.";
        status.classList.add("err");
        return;
      }
      await wait;
      form.reset();
      try { sessionStorage.removeItem("intently-form"); } catch {}
      status.textContent = `Thanks, ${payload.name.split(" ")[0]}. Your request is in, and we'll reply by email.`;
      status.classList.add("ok");
    } catch {
      await wait;
      status.textContent = "That didn't go through. Please try again in a minute.";
      status.classList.add("err");
    } finally {
      btn.classList.remove("busy");
      btn.disabled = false;
      label.textContent = "Send request";
    }
  });
})();

// ------------------------------------------------------------ micro-interactions
// buttons lean toward the pointer, and a soft light follows it
if (!reduced && matchMedia("(hover: hover)").matches) {
  $$(".magnetic").forEach((b) => {
    b.addEventListener("pointermove", (e) => {
      const r = b.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      b.style.setProperty("--mx", `${(x - r.width / 2) * 0.22}px`);
      b.style.setProperty("--my", `${(y - r.height / 2) * 0.3}px`);
      b.style.setProperty("--hx", `${x}px`);
      b.style.setProperty("--hy", `${y}px`);
    });
    b.addEventListener("pointerleave", () => { b.style.setProperty("--mx", "0px"); b.style.setProperty("--my", "0px"); });
  });
}

// headings rise line by line; panels fade in as their chapter arrives
if (!reduced) {
  gsap.from(".hero h1 .line > *, .hero h1 .line", { yPercent: 110, duration: 1.2, ease: "expo.out", stagger: 0.12, delay: 0.15 });
  gsap.from(".hero .lede, .hero .ctas, .hero .kicker", { y: 24, opacity: 0, duration: 1, ease: "power3.out", stagger: 0.1, delay: 0.5 });
  $$(".chapter:not(.hero) .panel").forEach((p) => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: p.parentElement, start: "top 70%", end: "bottom 30%", toggleActions: "play reverse play reverse" } });
    tl.from(p.querySelector(".count"), { opacity: 0, x: -20, duration: 0.5 })
      .from(p.querySelector(".display"), { opacity: 0, y: 60, skewY: 4, duration: 0.9, ease: "expo.out" }, 0)
      .from([...p.children].filter((c) => !c.matches(".count,.display")), { opacity: 0, y: 26, duration: 0.7, stagger: 0.06, ease: "power3.out" }, 0.15);
  });
  // the hero copy fades as the camera dives
  gsap.to(".hero-copy", { opacity: 0, y: -60, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom 40%", scrub: true } });
}
onScroll();

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

window.__intently = { studio, lenis, onScroll };
