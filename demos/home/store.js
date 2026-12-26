// Nook: a demo furniture store whose search box is Intently.
// The search runs in the browser on 48 made-up pieces (data/), with the same engine as the Intently site.
// German, French and Spanish queries are read through lingo.js first.
import { loadIndex, search } from "../../src/engine.js";
import { afterIntro } from "../../lib/frame.js";
import { translate, LANG_NAME } from "./lingo.js";
import { look, size } from "./pieces.js";

// the 3D is fetched after the opening has played, so its download and set-up never land on top of it
const roomMod = () => import("./room.js").catch((e) => { console.warn("3D unavailable:", e?.message || e); return null; });

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => (n == null ? "" : `€${Math.round(n).toLocaleString("en-IE")}`);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the tour: one request per room, each in a different language
const TOUR = [
  ["Sofa für kleine Wohnung", "Deutsch", "The living room"],
  ["lampe douce pour lire", "Français", "The reading corner"],
  ["mesa de comedor para 4 menos de 800 €", "Español", "The dining room"],
  ["Bett mit Stauraum unter 900 €", "Deutsch", "The bedroom"],
  ["couch my dog can't ruin", "English", "A home with a dog"],
];
const STRONG = 0.72; // share of the top score a result needs to count as a clear match

const ASKS = [
  ["Sofa für kleine Wohnung", "de"], ["lampe douce pour lire", "fr"], ["mesa de comedor para 4 menos de 800 €", "es"], ["couch my dog can't ruin", "en"],
  ["Bett mit Stauraum unter 900 €", "de"], ["tapis lavable pour enfants", "fr"], ["escritorio de pie", "es"], ["something to sit on by the front door", "en"],
];
const TONGUES = {
  en: ["English", ["a cozy chair for a reading corner", "desk for a tiny apartment under €300"]],
  de: ["Deutsch", ["Sofa für kleine Wohnung", "gemütlicher Sessel zum Lesen"]],
  fr: ["Français", ["canapé pour chien facile à nettoyer", "lit double en chêne"]],
  es: ["Español", ["mesa de comedor para 4 menos de 800 €", "alfombra lavable para niños"]],
};
const CODE = { en: "EN", de: "DE", fr: "FR", es: "ES" };

let INDEX = null, ROOM = null, SHOWN = [];

document.addEventListener("DOMContentLoaded", async () => {
  $("#asks").innerHTML = ASKS.slice(0, 4).map(([q, l]) => `<button type="button" class="ask" lang="${l}" data-q="${esc(q)}"><small>${CODE[l]}</small>${esc(q)}</button>`).join("");
  $("#suggest-list").innerHTML = ASKS.map(([q, l]) => `<li><button type="button" lang="${l}" data-q="${esc(q)}">${esc(q)}<small>${CODE[l]}</small></button></li>`).join("");
  $("#tongue-grid").innerHTML = Object.entries(TONGUES).map(([l, [name, qs]]) => `<article class="tongue" lang="${l}"><h3>${name}<small>${{ en: "English", de: "German", fr: "French", es: "Spanish" }[l]}</small></h3>${qs.map((q) => `<button type="button" data-q="${esc(q)}">${esc(q)}<span>${esc(l === "en" ? "Read as written" : "Read as: " + translate(q).text)}</span></button>`).join("")}</article>`).join("");
  wire();
  try { INDEX = await loadIndex("data/"); }
  catch { $("#intro .kicker").textContent = "The sample store could not be loaded. Please refresh the page."; return; }
  const byId = new Map(INDEX.products.map((p) => [p.id, p]));
  const stage = $("#stage");
  stage.classList.add("warming");
  await afterIntro(1000);
  const mod = await roomMod();
  try {
    if (!mod) throw new Error("no module");
    ROOM = mod.room($("#room"), {
      reduced,
      start: location.hash === "#morning" ? 0 : 1,
      onFront: front,
      onOpen: () => ROOM.next(),
      onTime: (k, haze) => { document.documentElement.style.setProperty("--k", k.toFixed(3)); document.documentElement.style.setProperty("--haze", haze.toFixed(3)); },
    });
    ROOM.furnish(byId);
    offset();
    ROOM.ready.then(() => requestAnimationFrame(() => stage.classList.remove("warming")));
  } catch (e) { console.warn("3D unavailable:", e?.message || e); ROOM = null; stage.classList.remove("warming"); stage.classList.add("flat"); }
  const start = new URLSearchParams(location.search).get("q");
  if (start) { setQuery(start); run(start); }
  if (location.hash === "#morning") setTime(0);
  if (location.hash === "#tour") tour();
});

// ------------------------------------------------------------ events
function wire() {
  const q = $("#q"), suggest = $("#suggest");
  let t = 0;
  q.addEventListener("input", () => {
    $("#clear").hidden = !q.value; suggest.hidden = !!q.value;
    clearTimeout(t); t = setTimeout(() => run(q.value), 220);
  });
  q.addEventListener("focus", () => { suggest.hidden = !!q.value; });
  q.addEventListener("blur", () => setTimeout(() => { suggest.hidden = true; }, 150));
  q.addEventListener("keydown", (e) => { if (e.key === "Escape") { suggest.hidden = true; q.blur(); } });
  $("#find").addEventListener("submit", (e) => { e.preventDefault(); suggest.hidden = true; q.blur(); run(q.value, { scroll: true }); });
  $("#clear").addEventListener("click", () => { setQuery(""); rest(); q.focus(); });
  const ask = (e) => { const b = e.target.closest("[data-q]"); if (!b) return; suggest.hidden = true; setQuery(b.dataset.q); run(b.dataset.q, { scroll: true }); };
  $("#suggest-list").addEventListener("mousedown", (e) => e.preventDefault());
  $("#suggest-list").addEventListener("click", ask);
  $("#asks").addEventListener("click", ask);
  $("#tongue-grid").addEventListener("click", ask);
  $("#depts").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { setQuery(""); browse(b.dataset.dept); } });
  $("#home-link").addEventListener("click", (e) => { e.preventDefault(); setQuery(""); rest(); scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" }); });
  $("#p-prev").addEventListener("click", () => ROOM?.prev());
  $("#p-next").addEventListener("click", () => ROOM?.next());
  $("#p-close").addEventListener("click", () => { setQuery(""); rest(); });
  $("#rail").addEventListener("click", (e) => { const b = e.target.closest("[data-n]"); if (b) ROOM?.go(+b.dataset.n); });
  $("#tour").addEventListener("click", () => (touring ? stopTour() : tour()));
  // any touch of the page by the visitor hands it back to them
  for (const ev of ["pointerdown", "keydown", "wheel"]) addEventListener(ev, (e) => {
    if (!touring || !e.isTrusted || e.target.closest?.("#tour, .tour-veil, .tour-dock")) return;
    if (ev === "keydown" && !["Escape", "ArrowLeft", "ArrowRight", "Tab", "Enter", " "].includes(e.key) && e.target !== $("#q")) return;
    stopTour();
  }, { capture: true, passive: true });
  $("#am").addEventListener("click", () => setTime(0));
  $("#pm").addEventListener("click", () => setTime(1));
  addEventListener("keydown", (e) => {
    if (!$("#stage").classList.contains("showing") || e.target.closest("input")) return;
    if (e.key === "ArrowRight") ROOM?.next(); else if (e.key === "ArrowLeft") ROOM?.prev();
  });
  const menu = (open) => {
    $("#top").classList.toggle("menu-open", open);
    $("#menu-btn").setAttribute("aria-expanded", open);
    $("#menu-btn span").textContent = open ? "Close" : "Menu";
    document.documentElement.classList.toggle("locked", open);
  };
  $("#menu-btn").addEventListener("click", () => menu(!$("#top").classList.contains("menu-open")));
  $("#depts").addEventListener("click", (e) => { if (e.target.closest("button")) menu(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") menu(false); });
  addEventListener("resize", () => { if (innerWidth > 760) menu(false); offset(); });
  addEventListener("scroll", () => $("#top").classList.toggle("solid", $("#stage").getBoundingClientRect().bottom < 66), { passive: true });
}

function setQuery(text) { $("#q").value = text; $("#clear").hidden = !text; }
function setTime(k) {
  $("#am").setAttribute("aria-pressed", k === 0); $("#pm").setAttribute("aria-pressed", k === 1);
  if (ROOM) ROOM.time(k); else document.documentElement.style.setProperty("--k", k);
}
// keep the piece at the front clear of the panel on the right
function offset() { if (ROOM) ROOM.setOffset(innerWidth > 760 ? Math.min(220, innerWidth * 0.14) : 0); }

// ------------------------------------------------------------ the tour
// The search box lifts into the middle of the room, writes a request in one language, then sets it down;
// the stand rises with what fits and turns through the best few before the next room.
let touring = false;
async function tour() {
  if (!INDEX || touring) return;
  touring = true;
  const b = $("#tour"), q = $("#q");
  b.classList.add("on"); b.querySelector(".tour-label").textContent = "Stop the tour";
  dock().classList.add("on");
  for (let n = 0; touring; n++) {
    const [text, tongue, where] = TOUR[n % TOUR.length];
    await lift(true, where, `${tongue} · ${(n % TOUR.length) + 1} of ${TOUR.length}`);
    if (!touring) return;
    setQuery("");
    await sleep(reduced ? 150 : 420);
    for (const ch of text) {
      if (!touring) return;
      q.value += ch; q.scrollLeft = q.scrollWidth; $("#clear").hidden = false;
      await sleep(reduced ? 0 : /\s/.test(ch) ? 110 : 48 + Math.random() * 55);
    }
    await sleep(reduced ? 300 : 700);
    if (!touring) return;
    await lift(false);
    run(text);
    // let the stand come up, then turn it through the best pieces
    await sleep(reduced ? 1800 : 2600);
    const turns = Math.min(2, SHOWN.length - 1);
    for (let t = 0; t < turns && touring; t++) { ROOM?.next(); await sleep(reduced ? 1800 : 2300); }
    if (!touring) return;
    await sleep(900);
  }
}
function stopTour() {
  if (!touring) return;
  touring = false;
  lift(false);
  dock().classList.remove("on");
  const b = $("#tour");
  b.classList.remove("on"); b.querySelector(".tour-label").textContent = "Show me around";
}

// a small lamp at the top of the room while the tour runs, so there's always a way out
const dock = () => $("#tour-dock") || (() => {
  const d = document.createElement("button");
  d.type = "button"; d.id = "tour-dock"; d.className = "tour-dock";
  d.innerHTML = `<span class="tour-ring" aria-hidden="true"><i></i></span>Touring the store · Stop`;
  d.addEventListener("click", stopTour);
  document.body.appendChild(d);
  return d;
})();
let lifted = false, hole = null;
const veil = () => $("#tour-veil") || (() => {
  const v = document.createElement("div");
  v.id = "tour-veil"; v.className = "tour-veil";
  v.innerHTML = `<p class="tour-where"></p><p class="tour-step"></p><button type="button" class="tour-stop">Stop the tour</button>`;
  v.addEventListener("click", stopTour);
  $("#top").appendChild(v);
  return v;
})();
// moves the search box between the header and the middle of the room, measuring both ends (a FLIP)
function lift(on, where = "", step = "") {
  const box = $("#find"), v = veil();
  if (on) { v.querySelector(".tour-where").textContent = where; v.querySelector(".tour-step").textContent = step; }
  if (on === lifted) return Promise.resolve();
  lifted = on;
  window.gsap?.killTweensOf(box); box.style.transform = "";
  const from = box.getBoundingClientRect();
  $("#suggest").hidden = true;
  box.style.transition = "none"; // the header's own width easing would fight the move
  if (on) {
    if (getComputedStyle(box).position !== "fixed") {
      hole = document.createElement("div"); hole.className = "find-hole";
      hole.style.width = from.width + "px"; hole.style.height = from.height + "px";
      box.before(hole);
    }
    box.classList.add("lifted");
  } else {
    box.classList.remove("lifted");
    hole?.remove(); hole = null;
  }
  const to = box.getBoundingClientRect();
  // a caret where there's a mouse; on a phone a focus would bring up the keyboard
  if (on && matchMedia("(pointer: fine)").matches) $("#q").focus({ preventScroll: true }); else $("#q").blur();
  v.classList.toggle("on", on);
  const settle = () => { box.style.transition = ""; };
  const gsap = window.gsap;
  if (!gsap || reduced) { requestAnimationFrame(() => requestAnimationFrame(settle)); return Promise.resolve(); }
  const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
  return new Promise((done) => gsap.fromTo(box,
    { x: dx, y: dy, scaleX: from.width / to.width, scaleY: from.height / to.height, rotateX: on ? 0 : -8 },
    { x: 0, y: 0, scaleX: 1, scaleY: 1, rotateX: 0, duration: on ? 0.9 : 0.65, ease: on ? "expo.out" : "power3.inOut",
      clearProps: "transform", onComplete: () => { settle(); done(); } }));
}

// ------------------------------------------------------------ searching
let seq = 0;
function run(query, { scroll = false } = {}) {
  if (!INDEX) return;
  const raw = (query || "").trim();
  if (!raw) { rest(); return; }
  const my = ++seq;
  document.querySelectorAll("#depts button").forEach((b) => b.setAttribute("aria-pressed", "false"));
  const tr = translate(raw);
  const res = search(INDEX, tr.text, { limit: 12 });
  if (my !== seq) return;
  // keep the kind and colour the search read out of the words, when the shop has them
  const f = res.filters;
  let pool = res.results;
  if (f.category && pool.some((r) => r.category_match)) pool = pool.filter((r) => r.category_match);
  if (f.colors.length && pool.some((r) => r.color_match)) pool = pool.filter((r) => r.color_match);
  const top = pool[0]?.score || 0;
  const best = pool.filter((r) => r.score >= top * STRONG).slice(0, 7);
  show(best, reading(raw, tr, f));
  if (scroll) scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
}

function browse(dept) {
  if (!INDEX) return;
  document.querySelectorAll("#depts button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.dept === dept));
  const items = INDEX.products.filter((p) => p.category.startsWith(dept + " /")).slice(0, 8);
  show(items, `<b>${esc(dept)}</b> · ${items.length} pieces`);
  scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
}

// one line on what the search read: the language, the English it worked from, the budget, the kind
function reading(raw, tr, f) {
  const bits = [];
  if (tr.lang !== "en") bits.push(`Read in <b>${LANG_NAME[tr.lang]}</b> as <mark>${esc(f.search_text)}</mark>`);
  else bits.push(`Looking for <mark>${esc(f.search_text)}</mark>`);
  if (f.price_max != null) bits.push(`up to <b>${money(f.price_max)}</b>`);
  if (f.price_min != null && f.price_max == null) bits.push(`from <b>${money(f.price_min)}</b>`);
  if (f.category) bits.push(`kind: <b>${esc(f.category.toLowerCase())}</b>`);
  return bits.join(" · ");
}

function show(items, readHTML) {
  SHOWN = items;
  const stage = $("#stage");
  $("#read").innerHTML = readHTML;
  $("#panel").hidden = false;
  if (!items.length) {
    ROOM?.rest(); stage.classList.remove("showing");
    $("#p-n").textContent = "00"; $("#p-of").textContent = "/ 00"; $("#p-brand").textContent = "";
    $("#p-name").textContent = "Nothing in this shop fits that yet.";
    $("#p-price").textContent = ""; $("#p-facts").innerHTML = ""; $("#p-desc").textContent = "Try other words, or a bigger budget.";
    $("#rail").innerHTML = ""; $("#hint").hidden = true; $("#plain").hidden = true;
    $("#p-prev").disabled = $("#p-next").disabled = true;
    return;
  }
  stage.classList.add("showing");
  $("#p-of").textContent = `/ ${String(items.length).padStart(2, "0")}`;
  $("#rail").innerHTML = items.map((p, i) => `<li><button type="button" data-n="${i}" style="--i:${i};--c:${look(p).hex}"><i></i>${esc(p.title)}</button></li>`).join("");
  if (ROOM) {
    ROOM.show(items);
    $("#hint").hidden = items.length < 2 || sessionStorage.getItem("nook-dragged") === "1";
    $("#room").addEventListener("pointerdown", () => { $("#hint").hidden = true; sessionStorage.setItem("nook-dragged", "1"); }, { once: true });
  } else {
    $("#plain").hidden = false;
    $("#plain").innerHTML = items.map((p) => `<article style="--c:${look(p).hex}"><i></i><h3>${esc(p.title)}</h3><p>${money(p.price)} · ${esc(p.brand)}</p></article>`).join("");
    front(items[0], 0, items.length);
  }
}

function rest() {
  seq++;
  ROOM?.rest();
  $("#stage").classList.remove("showing");
  $("#panel").hidden = true; $("#rail").innerHTML = ""; $("#hint").hidden = true; $("#plain").hidden = true;
  document.querySelectorAll("#depts button").forEach((b) => b.setAttribute("aria-pressed", "false"));
}

function front(p, i, n) {
  if (!p) return;
  const s = size(p);
  $("#p-n").textContent = String(i + 1).padStart(2, "0");
  $("#p-brand").textContent = p.brand;
  $("#p-name").textContent = p.title;
  $("#p-price").textContent = money(p.price);
  const a = p.attributes || {};
  $("#p-facts").innerHTML = [`${Math.round(s.w * 100)} × ${Math.round(s.d * 100)} × ${Math.round(s.h * 100)} cm`, a.material, a.room, a.style].filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join("");
  $("#p-desc").textContent = p.description;
  for (const el of ["#p-n", "#p-name", "#p-price", "#p-facts", "#p-desc"]) { const e = $(el); e.classList.remove("rise"); void e.offsetWidth; e.classList.add("rise"); }
  $("#p-prev").disabled = i <= 0; $("#p-next").disabled = i >= n - 1;
  document.querySelectorAll("#rail button").forEach((b) => b.setAttribute("aria-current", +b.dataset.n === i));
  const pill = $(`#rail button[data-n="${i}"]`), rail = $("#rail");
  if (pill && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: pill.offsetLeft - (rail.clientWidth - pill.offsetWidth) / 2, behavior: reduced ? "auto" : "smooth" });
}
