// Chhaap: a demo clothing store whose search box is Intently.
// The search runs in the browser on a 48-item sample (data/), with the same engine as the Intently site.
import { loadIndex, search } from "../../src/engine.js";
import { swatchSVG, swatchURL } from "./pattern.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rtl = (s) => /[\u0600-\u06FF]/.test(s);
const money = (n) => (n == null ? "" : `Rs ${Math.round(n).toLocaleString("en-PK")}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const gsap = reduced ? null : window.gsap;

const ASKS = [
  "kala lawn suit 5000 se kam", "eid kurta for men under 10k", "سفید کرتا", "something warm for a winter wedding",
  "gift for chand raat", "light outfit for hot humid days", "abaya for office, not too fancy", "between 3000 and 6000 green",
  "گلابی", "khussa for a wedding", "warm shawl under 10k",
];
const PLAY = ["kala lawn suit 5000 se kam", "something warm for a winter wedding", "eid kurta for men under 10k", "سفید کرتا"];
const STRONG = 0.7;       // share of the top score a result needs to count as a clear match

let INDEX = null;
const art = new Map();
const swatch = (p) => { if (!art.has(p.id)) art.set(p.id, swatchURL(p, 300, 400)); return art.get(p.id); };

// ------------------------------------------------------------ boot
document.addEventListener("DOMContentLoaded", async () => {
  $("#asks").innerHTML = [...ASKS, ...ASKS].map((q, i) =>
    `<button type="button"${i >= ASKS.length ? ' tabindex="-1" aria-hidden="true"' : ""}${rtl(q) ? ' dir="rtl" lang="ur"' : ""}>${esc(q)}</button>`).join("");
  $("#suggest-list").innerHTML = ASKS.slice(0, 6).map((q) =>
    `<li><button type="button"${rtl(q) ? ' dir="rtl" lang="ur"' : ""}>${esc(q)}</button></li>`).join("");
  wire();
  try { INDEX = await loadIndex("data/"); }
  catch { $("#shelf-sub").textContent = "The sample store could not be loaded. Please refresh the page."; return; }
  drawBolts();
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
    if (open && gsap) gsap.from("#how .how-col", { y: 14, opacity: 0, duration: 0.35, stagger: 0.06, ease: "power2.out" });
  });
  for (const id of ["#grid", "#grid-more"]) $(id).addEventListener("click", (e) => {
    const li = e.target.closest("[data-id]"); if (li) openLook(li.dataset.id);
  });
  $("#look-close").addEventListener("click", () => $("#look").close());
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
  $("#read").hidden = true; $("#how").hidden = true; $("#more").hidden = true;
  fill($("#grid"), items, "browse:" + dept);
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
  $("#shelf-sub").textContent = best.length
    ? `${best.length} clear ${best.length === 1 ? "match" : "matches"}`
    : "Nothing in this demo store fits that. Try one of the searches above.";

  $("#read-chips").innerHTML = readChips(res.filters).map(([k, v, from]) =>
    `<li class="rc rc-${k}"><b>${esc(k)}</b><span${rtl(v) ? ' dir="rtl" lang="ur"' : ""}>${esc(v)}</span>${from ? `<i>from “${rtl(from) ? `<bdi dir="rtl" lang="ur">${esc(from)}</bdi>` : esc(from)}”</i>` : ""}</li>`).join("");
  $("#read").hidden = false;
  if (gsap) gsap.from("#read-chips .rc", { y: 10, opacity: 0, scale: 0.94, duration: 0.4, stagger: 0.07, ease: "back.out(2)" });

  const byId = new Map(INDEX.products.map((p) => [p.id, p]));
  const list = (ids, el) => { $(el).innerHTML = ids.slice(0, 5).map((id) => `<li>${esc(byId.get(id)?.title)}</li>`).join("") || "<li class=\"none\">No hits</li>"; };
  list(res.keyword, "#how-kw"); list(res.meaning, "#how-vec"); list(best.map((r) => r.id), "#how-merged");

  fill($("#grid"), best, "q:" + text);
  $("#more").hidden = !rest.length || !best.length;
  if (rest.length) fill($("#grid-more"), rest, "more:" + text);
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

function fill(ul, items, key) {
  if (ul.dataset.key === key) return;
  ul.dataset.key = key;
  ul.innerHTML = items.map((p) => `<li class="card" data-id="${esc(p.id)}">` +
    `<button type="button" aria-label="${esc(p.title)}, ${esc(money(p.price))}"><img src="${swatch(p)}" alt="" loading="lazy" width="300" height="400"></button>` +
    `<p class="card-brand">${esc(p.brand)}</p><p class="card-title">${esc(p.title)}</p><p class="card-price">${esc(money(p.price))}</p></li>`).join("");
  if (gsap && items.length) gsap.from(ul.children, { y: 26, opacity: 0, duration: 0.5, stagger: 0.04, ease: "power3.out", clearProps: "transform,opacity" });
}

function toShelf() {
  const top = $(".shelf").getBoundingClientRect().top + scrollY - $(".top").offsetHeight + 2;
  if (scrollY < top - 40) scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
}

// ------------------------------------------------------------ quick look
function openLook(id) {
  const p = INDEX.products.find((x) => x.id === id); if (!p) return;
  $("#look-art").innerHTML = swatchSVG(p, 600, 800);
  $("#look-brand").textContent = p.brand;
  $("#look-title").textContent = p.title;
  $("#look-price").textContent = money(p.price);
  $("#look-desc").textContent = p.description;
  const a = p.attributes || {};
  $("#look-attrs").innerHTML = [["Colour", a.color], ["Fabric", a.fabric], ["Season", a.season], ["Occasion", a.occasion], ["Section", p.category]]
    .filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  $("#look").showModal();
}

// ------------------------------------------------------------ hero fabric
function drawBolts() {
  const pick = ["ss-001", "ss-004", "ss-003"].map((id) => INDEX.products.find((p) => p.id === id)).filter(Boolean);
  $("#bolts").innerHTML = pick.map((p, i) => `<div class="bolt b${i}">${swatchSVG(p, 300, 400)}</div>`).join("");
  if (!gsap) return;
  gsap.from("#bolts .bolt", { y: 80, opacity: 0, rotate: (i) => [-14, 10, -4][i], duration: 1.1, stagger: 0.12, ease: "power3.out" });
  document.querySelectorAll("#bolts .bolt").forEach((el, i) =>
    gsap.to(el, { y: i % 2 ? -12 : 10, rotate: `+=${i % 2 ? 2 : -2}`, duration: 3.6 + i * 0.7, repeat: -1, yoyo: true, ease: "sine.inOut", delay: 1.2 }));
  addEventListener("pointermove", (e) => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    gsap.to("#bolts", { x: x * 18, y: y * 12, duration: 0.8, ease: "power2.out" });
  });
}

// ------------------------------------------------------------ "Watch it search": types searches into the box by itself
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
    run("");
    await sleep(500);
    for (const ch of text) {
      if (!playing) return;
      q.value += ch; $("#clear").hidden = false;
      await sleep(reduced ? 0 : 55 + Math.random() * 60);
    }
    run(text, { scroll: n === 0 });
    await sleep(4200);
  }
}
function stopPlay() {
  if (!playing) return;
  playing = false;
  $("#play").classList.remove("on");
  $("#play").lastChild.textContent = "Watch it search";
}
