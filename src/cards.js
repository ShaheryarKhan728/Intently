// Canvas drawings for the 3D scene: item cards, chips and the text inside the search pill.

export const KIND = {
  product: { label: "Product", color: "#efeae0", ink: "#141518" },
  article: { label: "Help article", color: "#8ef0c9", ink: "#0f2a20" },
  home: { label: "Listing", color: "#f0a183", ink: "#2c140b" },
  recipe: { label: "Recipe", color: "#c5b6ff", ink: "#1d1640" },
};

export function kindOf(item) {
  return item.attributes?.kind || "product";
}

export function metaOf(item, currency = "$") {
  const a = item.attributes || {};
  const k = kindOf(item);
  if (k === "home") return `${a.place} · ${currency}${fmt(item.price)}/mo`;
  if (k === "recipe") return a.time || "";
  if (k === "article") return item.product_class;
  return `${currency}${fmt(item.price)}`;
}

const fmt = (n) => (n == null ? "" : Number(n).toLocaleString("en-US"));

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx, text, maxW, maxLines) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (ctx.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = t;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(last + "…").width > maxW && last.length) last = last.slice(0, -1);
    lines[maxLines - 1] = last.replace(/\s+\S*$/, (m) => (last.length > 12 ? "" : m)) + "…";
  }
  return lines;
}

// a small line icon for each kind of item
function icon(ctx, kind, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.09;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (kind === "product") {
    // a tag
    ctx.moveTo(s * 0.1, s * 0.5); ctx.lineTo(s * 0.5, s * 0.1); ctx.lineTo(s * 0.9, s * 0.1);
    ctx.lineTo(s * 0.9, s * 0.5); ctx.lineTo(s * 0.5, s * 0.9); ctx.closePath();
    ctx.stroke(); ctx.beginPath(); ctx.arc(s * 0.7, s * 0.3, s * 0.07, 0, Math.PI * 2);
  } else if (kind === "article") {
    // a page with lines
    ctx.rect(s * 0.18, s * 0.08, s * 0.64, s * 0.84);
    for (let i = 0; i < 3; i++) { ctx.moveTo(s * 0.32, s * (0.32 + i * 0.18)); ctx.lineTo(s * 0.68, s * (0.32 + i * 0.18)); }
  } else if (kind === "home") {
    ctx.moveTo(s * 0.1, s * 0.48); ctx.lineTo(s * 0.5, s * 0.1); ctx.lineTo(s * 0.9, s * 0.48);
    ctx.moveTo(s * 0.22, s * 0.38); ctx.lineTo(s * 0.22, s * 0.9); ctx.lineTo(s * 0.78, s * 0.9); ctx.lineTo(s * 0.78, s * 0.38);
    ctx.moveTo(s * 0.42, s * 0.9); ctx.lineTo(s * 0.42, s * 0.62); ctx.lineTo(s * 0.58, s * 0.62); ctx.lineTo(s * 0.58, s * 0.9);
  } else {
    // a bowl with steam
    ctx.moveTo(s * 0.08, s * 0.55); ctx.lineTo(s * 0.92, s * 0.55);
    ctx.moveTo(s * 0.12, s * 0.55); ctx.quadraticCurveTo(s * 0.5, s * 1.08, s * 0.88, s * 0.55);
    ctx.moveTo(s * 0.38, s * 0.4); ctx.quadraticCurveTo(s * 0.3, s * 0.26, s * 0.4, s * 0.12);
    ctx.moveTo(s * 0.6, s * 0.4); ctx.quadraticCurveTo(s * 0.52, s * 0.26, s * 0.62, s * 0.12);
  }
  ctx.stroke();
  ctx.restore();
}

export function cardCanvas(item, currency) {
  const W = 512, H = 320;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  const k = KIND[kindOf(item)];
  rr(ctx, 4, 4, W - 8, H - 8, 34);
  ctx.fillStyle = k.color;
  ctx.fill();
  icon(ctx, kindOf(item), 34, 34, 54, k.ink);
  ctx.fillStyle = k.ink;
  ctx.font = "500 22px 'Martian Mono', monospace";
  ctx.fillText(k.label.toUpperCase(), 108, 70);
  ctx.font = "700 44px 'Familjen Grotesk', sans-serif";
  const lines = wrap(ctx, item.title, W - 68, 2);
  lines.forEach((l, i) => ctx.fillText(l, 34, 158 + i * 50));
  ctx.globalAlpha = 0.72;
  ctx.font = "500 24px 'Martian Mono', monospace";
  ctx.fillText(metaOf(item, currency), 34, 276);
  return c;
}

// a reading of the search, as a chip: "budget  under $100"
export function chipCanvas(label, value, accent = false) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  ctx.font = "500 30px 'Martian Mono', monospace";
  const lw = ctx.measureText(label).width;
  ctx.font = "700 40px 'Familjen Grotesk', sans-serif";
  const vw = ctx.measureText(value).width;
  c.width = Math.ceil(lw + vw + 96);
  c.height = 96;
  rr(ctx, 3, 3, c.width - 6, 90, 45);
  ctx.fillStyle = accent ? "#8ef0c9" : "rgba(239,234,224,0.94)";
  ctx.fill();
  ctx.fillStyle = "#141518";
  ctx.globalAlpha = 0.6;
  ctx.font = "500 30px 'Martian Mono', monospace";
  ctx.fillText(label, 36, 60);
  ctx.globalAlpha = 1;
  ctx.font = "700 40px 'Familjen Grotesk', sans-serif";
  ctx.fillText(value, 36 + lw + 22, 62);
  return c;
}

// the words inside the glass search pill
export function drawPill(ctx, text, caret) {
  const { width: W, height: H } = ctx.canvas;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(239,234,224,0.9)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(70, H / 2 - 6, 24, 0, Math.PI * 2);
  ctx.moveTo(88, H / 2 + 12);
  ctx.lineTo(106, H / 2 + 30);
  ctx.stroke();
  ctx.fillStyle = "#f4f1ea";
  let size = 64;
  ctx.font = `500 ${size}px 'Familjen Grotesk', sans-serif`;
  while (ctx.measureText(text).width > W - 200 && size > 30) {
    size -= 2;
    ctx.font = `500 ${size}px 'Familjen Grotesk', sans-serif`;
  }
  ctx.fillText(text, 140, H / 2 + size * 0.34);
  if (caret) {
    const x = 146 + ctx.measureText(text).width;
    ctx.fillStyle = "#8ef0c9";
    ctx.fillRect(x, H / 2 - size * 0.5, 6, size * 0.95);
  }
}

export function glowCanvas(color = "142,240,201") {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(${color},0.9)`);
  g.addColorStop(0.25, `rgba(${color},0.35)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return c;
}
