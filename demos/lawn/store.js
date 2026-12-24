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
if (gsap && window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);
const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;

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
  drawMotifs();
  intro();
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
    if (open && gsap) {
      gsap.from("#how .how-col", { y: 14, opacity: 0, duration: 0.35, stagger: 0.06, ease: "power2.out" });
      gsap.from("#how li", { x: -10, opacity: 0, duration: 0.3, stagger: 0.03, delay: 0.15, ease: "power2.out" });
    }
  });
  for (const id of ["#grid", "#grid-more"]) $(id).addEventListener("click", (e) => {
    const li = e.target.closest("[data-id]"); if (li) openLook(li.dataset.id);
  });
  if (canHover && !reduced) for (const id of ["#grid", "#grid-more"]) {
    $(id).addEventListener("pointermove", (e) => {
      const b = e.target.closest(".card button"); if (!b) return;
      const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      b.style.setProperty("--rx", `${(-y * 9).toFixed(2)}deg`); b.style.setProperty("--ry", `${(x * 11).toFixed(2)}deg`);
      b.style.setProperty("--gx", `${((x + 0.5) * 100).toFixed(1)}%`); b.style.setProperty("--gy", `${((y + 0.5) * 100).toFixed(1)}%`);
    });
    $(id).addEventListener("pointerout", (e) => {
      const b = e.target.closest(".card button"); if (b && !b.contains(e.relatedTarget)) { b.style.removeProperty("--rx"); b.style.removeProperty("--ry"); }
    });
  }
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
  if (gsap) gsap.fromTo(title, { y: 24, opacity: 0, skewY: 3 }, { y: 0, opacity: 1, skewY: 0, duration: 0.6, ease: "power3.out" });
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
  reveal(ul.children);
}

// Cards unroll like cloth as they come into view, a few at a time.
const seen = reduced || !("IntersectionObserver" in window) ? null : new IntersectionObserver((entries) => {
  let n = 0;
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.style.setProperty("--d", `${(n++ % 8) * 70}ms`);
    e.target.classList.add("in");
    seen.unobserve(e.target);
  }
}, { rootMargin: "0px 0px -6% 0px" });
function reveal(els) {
  for (const el of els) { if (seen) { el.classList.add("pre"); seen.observe(el); } }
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
  if (gsap) {
    gsap.fromTo("#look", { y: 40, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.5, ease: "power3.out" });
    gsap.fromTo("#look-art svg", { scale: 1.18 }, { scale: 1, duration: 1.2, ease: "power3.out" });
    gsap.from(".look-info > *", { y: 14, opacity: 0, duration: 0.4, stagger: 0.05, delay: 0.1, ease: "power2.out" });
  }
}

// ------------------------------------------------------------ hero fabric
function drawBolts() {
  const pick = ["ss-001", "ss-004", "ss-003"].map((id) => INDEX.products.find((p) => p.id === id)).filter(Boolean);
  $("#bolts").innerHTML = pick.map((p, i) => `<div class="bolt b${i}"><div class="bolt-in">${swatchSVG(p, 300, 400)}<i class="sheen"></i></div></div>`).join("");
  if (!gsap) return;
  if (window.ScrollTrigger) {
    // As the hero scrolls away the three pieces fan apart and rise, like cloth thrown open on the counter.
    const spread = [[-70, -40, -12], [0, -90, 8], [80, -30, 14]];
    document.querySelectorAll("#bolts .bolt-in").forEach((el, i) => gsap.to(el, {
      x: spread[i][0], y: spread[i][1], rotate: spread[i][2], ease: "none",
      scrollTrigger: { trigger: "#hero", start: "top top", end: "bottom top", scrub: 0.6 },
    }));
    gsap.to(".hero-copy", { y: -60, opacity: 0.2, ease: "none", scrollTrigger: { trigger: "#hero", start: "top top", end: "bottom top", scrub: 0.6 } });
  }
  gsap.from("#bolts .bolt", { y: 80, opacity: 0, rotate: (i) => [-14, 10, -4][i], duration: 1.1, stagger: 0.12, ease: "power3.out" });
  document.querySelectorAll("#bolts .bolt").forEach((el, i) =>
    gsap.to(el, { y: i % 2 ? -12 : 10, rotate: `+=${i % 2 ? 2 : -2}`, duration: 3.6 + i * 0.7, repeat: -1, yoyo: true, ease: "sine.inOut", delay: 1.2 }));
  addEventListener("pointermove", (e) => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    gsap.to("#bolts", { x: x * 18, y: y * 12, rotateY: x * 10, rotateX: -y * 8, duration: 0.8, ease: "power2.out" });
    gsap.to("#motifs", { x: x * -24, y: y * -16, duration: 1.2, ease: "power2.out" });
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

// ------------------------------------------------------------ hero intro: words rise into place
function intro() {
  const h = $("#hero-title");
  h.innerHTML = h.textContent.split(" ").map((w) => `<span class="w"><span>${esc(w)}</span></span>`).join(" ");
  if (!gsap) return;
  const tl = gsap.timeline({ defaults: { ease: "power4.out" } });
  tl.from(".hero-kicker", { y: 16, opacity: 0, duration: 0.6 })
    .from("#hero-title .w > span", { yPercent: 115, rotate: 7, duration: 1, stagger: 0.07 }, "-=0.35")
    .from(".hero-lede", { y: 20, opacity: 0, duration: 0.7 }, "-=0.6")
    .from("#play", { y: 16, opacity: 0, scale: 0.9, duration: 0.6, ease: "back.out(2)" }, "-=0.45")
    .from(".asks button", { y: 20, opacity: 0, duration: 0.5, stagger: 0.03 }, "-=0.4");
}

// ------------------------------------------------------------ hero backdrop: big faint block-print flowers turning slowly
function drawMotifs() {
  const petal = (r) => [0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="0" cy="${-r * 0.5}" rx="${r * 0.2}" ry="${r * 0.4}" transform="rotate(${a})"/>`).join("");
  const spots = [[8, 16, 90], [30, 78, 60], [52, 8, 46], [70, 64, 120], [90, 20, 70], [20, 48, 36], [82, 88, 50], [46, 92, 80]];
  $("#motifs").innerHTML = spots.map(([x, y, r], i) =>
    `<svg class="m m${i % 3}" style="left:${x}%;top:${y}%;width:${r * 2}px;height:${r * 2}px;--t:${40 + i * 9}s" viewBox="${-r} ${-r} ${r * 2} ${r * 2}"><g>${petal(r)}<circle r="${r * 0.16}"/></g></svg>`).join("");
}
