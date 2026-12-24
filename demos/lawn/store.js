// Chhaap: a demo clothing store whose search box is Intently.
// The search runs in the browser on a 48-item sample (data/), with the same engine as the Intently site.
import { loadIndex, search } from "../../src/engine.js";
import { swatchSVG, swatchURL } from "./pattern.js";
import { runway } from "./runway.js";

// The 3D pieces load on their own, so the shop and its search work even where WebGL does not.
const three = import("./courtyard.js").catch((e) => { console.warn("3D unavailable:", e?.message || e); return null; });
const cloths = import("./drape.js").catch(() => null);

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rtl = (s) => /[\u0600-\u06FF]/.test(s);
const money = (n) => (n == null ? "" : `Rs ${Math.round(n).toLocaleString("en-PK")}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const gsap = reduced ? null : window.gsap;
if (gsap && window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);
const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;

const ASKS = [
  "kala lawn suit 5000 se kam", "eid kurta for men under 10k", "سفید کرتا", "something warm for a winter wedding",
  "gift for chand raat", "light outfit for hot humid days", "abaya for office, not too fancy", "between 3000 and 6000 green",
  "گلابی", "khussa for a wedding", "warm shawl under 10k",
];
const PLAY = ["kala lawn suit 5000 se kam", "something warm for a winter wedding", "eid kurta for men under 10k", "سفید کرتا"];
const STRONG = 0.7;       // share of the top score a result needs to count as a clear match

let INDEX = null, DRAPE = null, YARD = null, RW = null, SHOWN = [];
const art = new Map();
const swatch = (p) => { if (!art.has(p.id)) art.set(p.id, swatchURL(p, 300, 400)); return art.get(p.id); };

// ------------------------------------------------------------ boot
document.addEventListener("DOMContentLoaded", async () => {
  $("#asks").innerHTML = ASKS.slice(0, 8).map((q, i) =>
    `<button type="button" class="tag" style="--i:${i}"${rtl(q) ? ' dir="rtl" lang="ur"' : ""}><span>${esc(q)}</span></button>`).join("");
  $("#suggest-list").innerHTML = ASKS.slice(0, 6).map((q) =>
    `<li><button type="button"${rtl(q) ? ' dir="rtl" lang="ur"' : ""}>${esc(q)}</button></li>`).join("");
  wire();
  band();
  intro();
  tick();
  try { INDEX = await loadIndex("data/"); }
  catch { $("#shelf-sub").textContent = "The sample store could not be loaded. Please refresh the page."; return; }
  yard();
  const start = $("#q").value.trim() || new URLSearchParams(location.search).get("q");
  if (start) { $("#q").value = start; run(start); } else browse("");
  if (location.hash === "#play") play();
});

// ------------------------------------------------------------ events
function wire() {
  const q = $("#q"), suggest = $("#suggest");
  let t = 0;
  q.addEventListener("input", () => {
    $("#clear").hidden = !q.value;
    suggest.hidden = !!q.value;
    clearTimeout(t); t = setTimeout(() => run(q.value), 180);
  });
  q.addEventListener("focus", () => { suggest.hidden = !!q.value; });
  q.addEventListener("blur", () => setTimeout(() => { suggest.hidden = true; }, 150));
  q.addEventListener("keydown", (e) => { if (e.key === "Escape") { suggest.hidden = true; q.blur(); } });
  $("#find").addEventListener("submit", (e) => { e.preventDefault(); suggest.hidden = true; q.blur(); run(q.value, { scroll: true }); });
  $("#clear").addEventListener("click", () => { q.value = ""; $("#clear").hidden = true; run(""); q.focus(); });
  const ask = (e) => { const b = e.target.closest("button"); if (!b) return; stopPlay(); setQuery(b.textContent); run(b.textContent, { scroll: true }); };
  $("#suggest-list").addEventListener("mousedown", (e) => e.preventDefault());
  $("#suggest-list").addEventListener("click", (e) => { suggest.hidden = true; ask(e); });
  $("#asks").addEventListener("click", ask);
  $("#depts").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    stopPlay(); setQuery(""); browse(b.dataset.dept, { scroll: true });
  });
  $("#home-link").addEventListener("click", (e) => { e.preventDefault(); stopPlay(); setQuery(""); browse(""); scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" }); });
  $("#play").addEventListener("click", () => (playing ? stopPlay() : play()));
  $("#how-btn").addEventListener("click", () => {
    const open = $("#how").hidden;
    $("#how").hidden = !open;
    $("#how-btn").setAttribute("aria-expanded", open);
    $("#how-btn").textContent = open ? "Hide how it searched" : "How it searched";
    if (open && gsap) {
      gsap.from("#how .how-col", { y: 14, opacity: 0, duration: 0.35, stagger: 0.06, ease: "power2.out" });
      gsap.from("#how li", { x: -10, opacity: 0, duration: 0.3, stagger: 0.03, delay: 0.15, ease: "power2.out" });
    }
  });
  RW = runway($("#runway"), { reduced, onOpen: (p) => openLook(p.id), onChange: front });
  $("#rw-open").addEventListener("click", () => SHOWN[RW.index] && openLook(SHOWN[RW.index].id));
  $("#rw-prev").addEventListener("click", () => RW.prev());
  $("#rw-next").addEventListener("click", () => RW.next());
  $("#strip").addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]"); if (!b) return;
    if (b.dataset.n != null) RW.go(+b.dataset.n); else openLook(b.dataset.id);
  });
  // on a phone the departments open as a sheet
  const menu = (open) => {
    $("#top").classList.toggle("menu-open", open);
    $("#menu-btn").setAttribute("aria-expanded", open);
    $("#menu-btn span").textContent = open ? "Close" : "Menu";
    document.documentElement.classList.toggle("locked", open);
  };
  $("#menu-btn").addEventListener("click", () => menu(!$("#top").classList.contains("menu-open")));
  $("#depts").addEventListener("click", (e) => { if (e.target.closest("button")) menu(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") { menu(false); stopPlay(); } });
  q.addEventListener("pointerdown", stopPlay);
  addEventListener("resize", () => { if (innerWidth > 760) menu(false); });
  $("#look-close").addEventListener("click", () => $("#look").close());
  $("#look").addEventListener("close", () => DRAPE?.hide());
  $("#look").addEventListener("click", (e) => { if (e.target === $("#look")) $("#look").close(); });
}

function setQuery(text) { $("#q").value = text; $("#clear").hidden = !text; }

// ------------------------------------------------------------ browsing and searching
let shown = "";
function browse(dept, { scroll = false } = {}) {
  if (!INDEX) return;
  document.querySelectorAll("#depts button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.dept === dept));
  const items = INDEX.products.filter((p) => !dept || p.category.startsWith(dept + " /"));
  $("#shelf-title").textContent = dept ? dept : "New in";
  $("#shelf-sub").textContent = dept ? `${items.length} ${items.length === 1 ? "piece" : "pieces"}` : "48 pieces, from everyday lawn to bridal";
  $("#read").hidden = true; $("#how").hidden = true;
  show(items, [], "browse:" + dept);
  if (scroll) toShelf();
}

let seq = 0;
function run(query, { scroll = false } = {}) {
  if (!INDEX) return;
  const text = (query || "").trim();
  if (!text) { browse(""); return; }
  const my = ++seq;
  document.querySelectorAll("#depts button").forEach((b) => b.setAttribute("aria-pressed", "false"));
  const res = search(INDEX, text, { limit: 12 });
  if (my !== seq) return;
  // Like a store would, keep the colour and kind the search read out of the words, when the store has them.
  const f = res.filters;
  let pool = res.results;
  if (f.colors.length && pool.some((r) => r.color_match)) pool = pool.filter((r) => r.color_match);
  if (f.category && pool.some((r) => r.category_match)) pool = pool.filter((r) => r.category_match);
  const top = pool[0]?.score || 0;
  const best = pool.filter((r) => r.score >= top * STRONG).slice(0, 8);
  const rest = res.results.filter((r) => !best.includes(r)).slice(0, 4);

  const title = $("#shelf-title");
  title.innerHTML = `Results for <q>${rtl(text) ? `<bdi dir="rtl" lang="ur">${esc(text)}</bdi>` : esc(text)}</q>`;
  if (gsap) gsap.fromTo(title, { y: 24, opacity: 0, skewY: 3 }, { y: 0, opacity: 1, skewY: 0, duration: 0.6, ease: "power3.out" });
  $("#shelf-sub").textContent = best.length
    ? `${best.length} clear ${best.length === 1 ? "match" : "matches"}`
    : "Nothing in this demo store fits that. Try one of the searches above.";

  $("#read-chips").innerHTML = readChips(res.filters).map(([k, v, from]) =>
    `<li class="rc rc-${k}"><b>${esc(k)}</b><span${rtl(v) ? ' dir="rtl" lang="ur"' : ""}>${esc(v)}</span>${from ? `<i>from “${rtl(from) ? `<bdi dir="rtl" lang="ur">${esc(from)}</bdi>` : esc(from)}”</i>` : ""}</li>`).join("");
  $("#read").hidden = false;
  // each thing the search understood is pressed on like a stamp
  if (gsap) gsap.fromTo("#read-chips .rc", { scale: 1.7, opacity: 0, rotate: (i) => [-8, 6, -4, 7][i % 4] },
    { scale: 1, opacity: 1, rotate: (i) => [-1.2, 0.8, -0.6, 1][i % 4], duration: 0.32, stagger: 0.12, ease: "power4.in",
      onComplete() { this.targets().forEach((el) => el.classList.add("inked")); } });

  const byId = new Map(INDEX.products.map((p) => [p.id, p]));
  const list = (ids, el) => { $(el).innerHTML = ids.slice(0, 5).map((id) => `<li>${esc(byId.get(id)?.title)}</li>`).join("") || "<li class=\"none\">No hits</li>"; };
  list(res.keyword, "#how-kw"); list(res.meaning, "#how-vec"); list(best.map((r) => r.id), "#how-merged");

  show(best, best.length ? rest : [], "q:" + text);
  if (scroll) toShelf();
}

function readChips(f) {
  const out = [];
  if (!f) return out;
  if (f.colors.length) out.push(["colour", f.colors.join(", "), f.colorWords?.length ? f.colorWords.join(", ") : ""]);
  const from = f.priceText || "";
  if (f.price_min != null && f.price_max != null) out.push(["budget", `${money(f.price_min)} to ${money(f.price_max)}`, from]);
  else if (f.price_max != null) out.push(["budget", `up to ${money(f.price_max)}`, from]);
  else if (f.price_min != null) out.push(["budget", `from ${money(f.price_min)}`, from]);
  if (f.category) out.push(["kind", f.category, ""]);
  if (f.search_text) out.push(["looking for", f.search_text, ""]);
  return out;
}

// The pieces hang in the lookbook; under it, a strip of every piece to jump to, then the near misses.
let shownKey = "";
function show(items, also, key) {
  if (shownKey === key) return;
  shownKey = key; SHOWN = items;
  $("#runway").hidden = !items.length;
  $("#rw-roll").innerHTML = items.map((_, i) => `<b>${String(i + 1).padStart(2, "0")}</b>`).join("");
  $("#rw-of").textContent = `/ ${String(items.length).padStart(2, "0")}`;
  const thumb = (p, n) => `<button type="button" class="st" data-id="${esc(p.id)}"${n != null ? ` data-n="${n}"` : ""} aria-label="${esc(p.title)}, ${esc(money(p.price))}">` +
    `<img src="${swatch(p)}" alt="" width="60" height="80" loading="lazy"><span>${n != null ? String(n + 1).padStart(2, "0") : ""}</span></button>`;
  $("#strip").innerHTML = items.map((p, i) => thumb(p, i)).join("") +
    (also.length ? `<p class="st-gap">You might also like</p>` + also.map((p) => thumb(p)).join("") : "");
  $("#strip").hidden = items.length < 2 && !also.length;
  if (items.length) RW.set(items, swatch);
}
// the panel beside the lookbook follows the piece at the front
function front(p, i, n) {
  const a = p.attributes || {};
  const info = $(".rw-info");
  $("#rw-brand").textContent = p.brand;
  $("#rw-name").textContent = p.title;
  $("#rw-price").textContent = money(p.price);
  $("#rw-attrs").textContent = [a.fabric, a.season, a.occasion].filter(Boolean).join(" · ");
  $("#rw-prev").disabled = i === 0; $("#rw-next").disabled = i === n - 1;
  if (!reduced) for (const el of info.querySelectorAll(".rw-brand, .rw-name, .rw-price, .rw-attrs"))
    el.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 520, easing: "cubic-bezier(.22,1,.36,1)" });
  const strip = $("#strip"), cur = strip.querySelector(`[data-n="${i}"]`);
  strip.querySelectorAll(".st.on").forEach((b) => b.classList.remove("on"));
  if (cur) { cur.classList.add("on"); const r = cur.offsetLeft - strip.clientWidth / 2 + cur.offsetWidth / 2; strip.scrollTo({ left: r, behavior: reduced ? "auto" : "smooth" }); }
}

function toShelf() {
  const top = $(".shelf").getBoundingClientRect().top + scrollY - $(".top").offsetHeight + 2;
  if (scrollY < top - 40) scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
}

// ------------------------------------------------------------ quick look
function openLook(id) {
  const p = INDEX.products.find((x) => x.id === id); if (!p) return;
  const art = $("#look-art");
  art.querySelector("svg")?.remove();
  art.classList.toggle("flat", !DRAPE);
  if (!DRAPE) art.insertAdjacentHTML("afterbegin", swatchSVG(p, 600, 800));
  $("#look-brand").textContent = p.brand;
  $("#look-title").textContent = p.title;
  $("#look-price").textContent = money(p.price);
  $("#look-desc").textContent = p.description;
  const a = p.attributes || {};
  $("#look-attrs").innerHTML = [["Colour", a.color], ["Fabric", a.fabric], ["Season", a.season], ["Occasion", a.occasion], ["Section", p.category]]
    .filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  $("#look").showModal();
  DRAPE?.show(p);
  if (gsap) {
    gsap.fromTo("#look", { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: "power3.out" });
    gsap.from(".look-info > *", { y: 14, opacity: 0, duration: 0.4, stagger: 0.05, delay: 0.25, ease: "power2.out" });
  }
}

// ------------------------------------------------------------ "Watch it search": types searches into the box by itself
// The box leaves its corner and takes the middle of the screen while it types, so the shopper can read
// every letter, then flies home and the page moves to what it found.
let playing = false;
async function play() {
  if (!INDEX) return;
  playing = true;
  $("#play").classList.add("on");
  $("#play").lastChild.textContent = "Stop";
  const q = $("#q");
  for (let n = 0; playing; n++) {
    const text = PLAY[n % PLAY.length];
    setQuery("");
    await spotlight(true, `Search ${(n % PLAY.length) + 1} of ${PLAY.length}`);
    if (!playing) return;
    await sleep(reduced ? 200 : 350);
    for (const ch of text) {
      if (!playing) return;
      q.value += ch; q.scrollLeft = q.scrollWidth; $("#clear").hidden = false;
      await sleep(reduced ? 0 : 55 + Math.random() * 60);
    }
    await sleep(reduced ? 300 : 650);
    if (!playing) return;
    await spotlight(false);
    run(text, { scroll: true });
    await sleep(4600);
  }
}
function stopPlay() {
  if (!playing) return;
  playing = false;
  spotlight(false);
  $("#play").classList.remove("on");
  $("#play").lastChild.textContent = "Watch it search";
}

let spotOn = false, hole = null;
const veil = () => $("#spot-veil") || (() => {
  const v = document.createElement("div");
  v.id = "spot-veil"; v.className = "spot-veil";
  v.innerHTML = `<p class="spot-cap"></p><button type="button" class="spot-stop">Stop</button>`;
  v.addEventListener("click", stopPlay);
  $("#top").appendChild(v);
  return v;
})();
// moves the search box between its place and the middle of the screen, measuring both ends (a FLIP)
function spotlight(on, cap = "") {
  const box = $("#find"), v = veil();
  if (on === spotOn) { if (on) v.querySelector(".spot-cap").textContent = cap; return Promise.resolve(); }
  spotOn = on;
  const from = box.getBoundingClientRect();
  if (on) {
    v.querySelector(".spot-cap").textContent = cap;
    // keep the header's layout while the box is away
    if (getComputedStyle(box).position !== "fixed") {
      hole = document.createElement("div"); hole.className = "find-hole";
      hole.style.width = from.width + "px"; hole.style.height = from.height + "px";
      box.before(hole);
    }
    box.classList.add("spot");
  } else {
    box.classList.remove("spot");
    hole?.remove(); hole = null;
  }
  const to = box.getBoundingClientRect();
  // a real caret where there's a mouse; on a phone a focus would pull up the keyboard
  if (on && matchMedia("(pointer: fine)").matches) $("#q").focus({ preventScroll: true }); else $("#q").blur();
  if (!gsap || reduced) { v.classList.toggle("on", on); return Promise.resolve(); }
  v.classList.toggle("on", on);
  const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
  return new Promise((done) => gsap.fromTo(box,
    { x: dx, y: dy, scaleX: from.width / to.width, scaleY: from.height / to.height },
    { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: on ? 0.75 : 0.6, ease: on ? "expo.out" : "power3.inOut",
      clearProps: "transform", onComplete: done }));
}


// ------------------------------------------------------------ the courtyard (hero)
async function yard() {
  const stage = $("#stage"), hint = $("#hint");
  // a spread of colours, so the courtyard looks like a dyer's, not a single bolt
  const want = ["yellow", "black", "teal", "maroon", "white", "green", "pink", "navy", "orange", "blue"];
  const picks = [];
  for (const c of want) { const p = INDEX.products.find((x) => x.colors?.[0] === c && !picks.includes(x)); if (p) picks.push(p); }
  const m = await three;
  YARD = m && await m.courtyard({
    canvas: $("#yard"), host: stage, products: picks, reduced,
    onOpen: (p) => openLook(p.id),
    onTouch: () => hint.classList.add("gone"),
  }).catch((e) => { console.warn("3D courtyard unavailable:", e?.message || e); return null; });
  if (!YARD) { stage.classList.add("flat"); drawBolts(picks); return; }
  stage.classList.add("live");
  const d = await cloths; DRAPE = d?.drape($("#look-cloth"), { reduced }) || null;
  // a label that follows the cursor over the cloth
  const cur = $("#cursor");
  if (canHover) stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    cur.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`;
  });
  onScroll();
}

// Without WebGL the three pieces lie flat
function drawBolts(picks) {
  $("#bolts").innerHTML = picks.slice(0, 3).map((p, i) => `<div class="bolt b${i}">${swatchSVG(p, 300, 400)}</div>`).join("");
}

// ------------------------------------------------------------ scroll: opening the courtyard, printing the border, cards swinging
let lastY = scrollY, swing = 0, swingV = 0, ticking = false;
function onScroll() {
  const hero = $("#hero"), r = hero.getBoundingClientRect();
  const span = Math.max(1, hero.offsetHeight - innerHeight);
  const p = Math.max(0, Math.min(1, -r.top / span));
  $("#stage").style.setProperty("--p", p.toFixed(3));
  $("#stage").classList.toggle("opened", p > 0.62);
  YARD?.setOpen(p);
  $("#top").classList.toggle("solid", r.bottom < 72);
  printBand();
  tick();
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", onScroll);

// Cards hang from their top edge. Scroll fast and they swing, then settle; nothing moves when you stop.
function tick() {
  if (ticking || reduced) return;
  ticking = true;
  requestAnimationFrame(function step() {
    const v = scrollY - lastY; lastY = scrollY;
    swingV += (-swing * 0.09) - swingV * 0.16 + Math.max(-40, Math.min(40, v)) * 0.035;
    swing += swingV;
    swing = Math.max(-12, Math.min(12, swing));
    document.documentElement.style.setProperty("--swing", swing.toFixed(3));
    if (Math.abs(swing) < 0.01 && Math.abs(swingV) < 0.01 && v === 0) { swing = 0; document.documentElement.style.setProperty("--swing", "0"); ticking = false; return; }
    requestAnimationFrame(step);
  });
}

// ------------------------------------------------------------ a printed border that you print by scrolling past it
let bandDone = 0;
function band() {
  const n = Math.ceil(Math.min(innerWidth, 1800) / 34) + 1;
  $("#band").innerHTML = Array.from({ length: n }, (_, i) => `<i style="--r:${((i * 37) % 9) - 4}deg"></i>`).join("");
  if (reduced) $("#band").querySelectorAll("i").forEach((el) => el.classList.add("on"));
}
function printBand() {
  const el = $("#band"); if (!el || reduced) return;
  const r = el.getBoundingClientRect();
  const k = Math.max(0, Math.min(1, (innerHeight - r.top) / (innerHeight * 0.55)));
  const marks = el.children, upto = Math.floor(k * marks.length);
  for (; bandDone < upto; bandDone++) marks[bandDone].classList.add("on");
}

// ------------------------------------------------------------ the headline is pressed on, word by word
function intro() {
  const h = $("#hero-title");
  h.innerHTML = h.textContent.split(" ").map((w) => `<span class="w">${esc(w)}</span>`).join(" ");
  if (!gsap) return;
  const tl = gsap.timeline({ delay: 0.15 });
  tl.from(".hero-kicker", { opacity: 0, y: 8, duration: 0.5, ease: "power2.out" })
    .fromTo("#hero-title .w", { opacity: 0, scale: 1.6, rotate: () => (Math.random() - 0.5) * 14, filter: "blur(6px)" },
      { opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)", duration: 0.34, stagger: 0.11, ease: "power4.in" }, "-=0.1")
    .from(".hero-lede", { opacity: 0, y: 12, duration: 0.6, ease: "power2.out" }, "+=0.05")
    .from("#play", { opacity: 0, y: 12, duration: 0.5, ease: "power2.out" }, "-=0.4")
    .from("#hint", { opacity: 0, duration: 0.8 }, "-=0.1");
}
