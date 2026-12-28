// SAOKO Studio · Creador: piezas para redes (historias, posts, portadas y clips con letra).
// Todo se dibuja en un <canvas> con el tamaño REAL de la pieza; se exporta como imagen
// (PNG/JPG) o como video (MP4 o WebM, con la canción si la agregas).

const $ = (id) => document.getElementById(id);
const canvas = $("cCanvas");
const ctx = canvas.getContext("2d");

// ------------------------------------------------------------------ formatos
const FORMATS = [
  { id: "story", label: "Historia 9:16", w: 1080, h: 1920 },
  { id: "post", label: "Post 1:1", w: 1080, h: 1080 },
  { id: "portrait", label: "Retrato 4:5", w: 1080, h: 1350 },
  { id: "youtube", label: "YouTube 16:9", w: 1920, h: 1080 },
  { id: "cover", label: "Portada 3000²", w: 3000, h: 3000 },
  { id: "banner", label: "Banner 3:1", w: 1500, h: 500 },
];
const FONTS = ["Plus Jakarta Sans", "Space Grotesk", "Montserrat", "Poppins", "Anton", "Bebas Neue", "Orbitron", "Playfair Display", "Pacifico", "Lobster", "Permanent Marker"];
const BRAND = { pink: "#E412C2", violet: "#8E5BFF", lime: "#C6FF3D", ink: "#0F0A1A" };

// ------------------------------------------------------------------ estado
let doc = null;
let sel = null; // id del elemento seleccionado
let undoStack = [], redoStack = [];
let playing = null; // { start, raf }
const images = new Map(); // clave → HTMLImageElement (o canvas)
let audioKey = null; // object URL de la canción
let uid = 1;

function newDoc(fmt = FORMATS[0]) {
  return {
    w: fmt.w, h: fmt.h, fmt: fmt.id,
    bg: { type: "gradient", c1: "#2A0F4A", c2: "#E412C2", angle: 160, img: null, scale: 100, x: 50, y: 50, blur: 0, dim: 0, bright: 100, contrast: 100, sat: 100, motion: "none" },
    els: [], duration: 10, audioStart: 0,
  };
}

// ------------------------------------------------------------------ imágenes
function loadImage(src) {
  if (images.has(src)) return Promise.resolve(images.get(src));
  return new Promise((ok) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => { images.set(src, im); ok(im); redraw(); };
    im.onerror = () => ok(null);
    im.src = src;
  });
}
const img = (src) => (src ? images.get(src) ?? (loadImage(src), null) : null);

let qrLib = null;
function qrCanvas(el) {
  const key = `qr|${el.data}|${el.fg}|${el.bgc}|${el.logo}`;
  if (images.has(key)) return images.get(key);
  if (!qrLib) {
    if (!window.__qrLoading) {
      window.__qrLoading = true;
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";
      s.onload = () => { qrLib = window.qrcode; redraw(); };
      document.head.appendChild(s);
    }
    return null;
  }
  const q = qrLib(0, el.logo ? "H" : "M");
  q.addData(el.data || "https://saokomusic.com");
  q.make();
  const n = q.getModuleCount(), cell = 16, pad = 2 * cell, size = n * cell + pad * 2;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d");
  x.fillStyle = el.bgc; x.fillRect(0, 0, size, size);
  x.fillStyle = el.fg;
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(pad + k * cell, pad + r * cell, cell, cell);
  if (el.logo) {
    const star = images.get("/img/saoko-star.webp");
    if (!star) { loadImage("/img/saoko-star.webp"); return null; }
    const s = size * 0.22;
    x.fillStyle = el.bgc; x.beginPath(); x.roundRect(size / 2 - s / 2 - 8, size / 2 - s / 2 - 8, s + 16, s + 16, 20); x.fill();
    x.drawImage(star, size / 2 - s / 2, size / 2 - s / 2, s, s);
  }
  images.set(key, c);
  return c;
}

// ------------------------------------------------------------------ elementos
const DEF = {
  text: () => ({ type: "text", text: "Escribe tu texto", font: "Montserrat", size: 110, weight: 900, color: "#FFFFFF", align: "center", effect: "shadow", fx: BRAND.pink, pill: "", w: 900, lineH: 1.1, upper: false, spacing: 0 }),
  image: () => ({ type: "image", src: null, w: 600, h: 600, radius: 0, border: 0, bcolor: "#FFFFFF" }),
  qr: () => ({ type: "qr", data: "https://saokomusic.com", fg: "#0F0A1A", bgc: "#FFFFFF", logo: true, w: 360, h: 360, radius: 24, caption: "Escanea y descarga" }),
  phone: () => ({ type: "phone", src: null, w: 520, h: 1080, color: "#111111" }),
  lyric: () => ({ type: "lyric", text: "Pega aquí la letra\nuna línea por renglón\no con tiempos [00:12.5]", font: "Montserrat", size: 74, weight: 800, color: "#FFFFFF", hi: BRAND.lime, w: 960, h: 420, mode: "karaoke", previewLine: 0 }),
  shape: () => ({ type: "shape", shape: "rect", fill: "#FFFFFF", fill2: "", stroke: "", sw: 0, w: 500, h: 300, radius: 40 }),
  logo: () => ({ type: "image", src: "/img/saoko-star.webp", w: 300, h: 300, radius: 0, border: 0, bcolor: "#FFFFFF", name: "Logo SAOKO" }),
  wordmark: () => ({ type: "image", src: "/img/saoko-wordmark-white.png", w: 620, h: 180, radius: 0, border: 0, bcolor: "#FFFFFF", name: "Nombre SAOKO", keepRatio: true }),
};
const NAMES = { text: "Texto", image: "Imagen", qr: "Código QR", phone: "Teléfono", lyric: "Letra", shape: "Figura" };

function make(type, extra = {}) {
  const base = DEF[type]();
  return { id: uid++, x: doc.w / 2, y: doc.h / 2, rot: 0, opacity: 100, anim: "up", delay: 0, until: 0, bright: 100, contrast: 100, sat: 100, ...base, ...extra };
}
function add(el) {
  // Lo nuevo entra con un pequeño retraso para que el video lo muestre en secuencia.
  el.delay = el.delay || Math.min(doc.els.length * 0.25, 3);
  fit(el);
  doc.els.push(el);
  sel = el.id;
  commit();
}
// Si es más grande que la pieza, se achica para que quepa.
function fit(el) {
  const k = Math.min(1, (doc.w * 0.9) / el.w, (doc.h * 0.9) / (el.h || 1));
  if (k < 1) { el.w *= k; if (el.h) el.h *= k; if (el.size) el.size *= k; }
}
const byIdEl = (id) => doc.els.find((e) => e.id === id);

// ------------------------------------------------------------------ dibujo
function tone(o) {
  const b = o.bright ?? 100, k = o.contrast ?? 100, s = o.sat ?? 100;
  return b === 100 && k === 100 && s === 100 ? "" : `brightness(${b}%) contrast(${k}%) saturate(${s}%)`;
}
function wrapText(c, el) {
  const txt = el.upper ? el.text.toUpperCase() : el.text;
  c.font = `${el.weight} ${el.size}px "${el.font}"`;
  c.letterSpacing = ((el.spacing || 0) * el.size / 100) + "px";
  const out = [];
  for (const para of txt.split("\n")) {
    const words = para.split(/\s+/);
    let line = "";
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (c.measureText(t).width > el.w && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

function drawBg(c, t = null) {
  const b = doc.bg, W = doc.w, H = doc.h;
  if (b.type === "color") { c.fillStyle = b.c1; c.fillRect(0, 0, W, H); }
  else if (b.type === "gradient" || b.type === "radial") {
    let g;
    if (b.type === "radial") g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
    else {
      const a = (b.angle * Math.PI) / 180, r = Math.hypot(W, H) / 2;
      g = c.createLinearGradient(W / 2 - Math.sin(a) * r, H / 2 + Math.cos(a) * r, W / 2 + Math.sin(a) * r, H / 2 - Math.cos(a) * r);
    }
    g.addColorStop(0, b.c1); g.addColorStop(1, b.c2);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  } else if (b.type === "transparent") { /* nada */ }
  if (b.img) {
    const im = img(b.img);
    if (im) {
      // "Tamaño del fondo": 100 % cubre la pieza; más grande hace zoom; más chico deja ver el color.
      let cover = Math.max(W / im.width, H / im.height) * (b.scale / 100);
      let px = b.x / 100, py = b.y / 100;
      // Movimiento del fondo en el video: avanza parejo de principio a fin.
      if (t != null && b.motion && b.motion !== "none") {
        const p = Math.min(1, t / Math.max(1, doc.duration));
        if (b.motion === "zoomin") cover *= 1 + 0.18 * p;
        if (b.motion === "zoomout") cover *= 1.18 - 0.18 * p;
        if (b.motion === "panl" || b.motion === "panr") { cover *= 1.15; px = b.motion === "panl" ? 1 - p : p; }
        if (b.motion === "panu") { cover *= 1.15; py = 1 - p; }
      }
      const w = im.width * cover, h = im.height * cover;
      const x = (W - w) * px, y = (H - h) * py;
      c.save();
      c.filter = [b.blur ? `blur(${b.blur * (W / 1080)}px)` : "", tone(b)].filter(Boolean).join(" ") || "none";
      c.drawImage(im, x, y, w, h);
      c.restore();
    }
  }
  if (b.dim) { c.fillStyle = `rgba(0,0,0,${b.dim / 100})`; c.fillRect(0, 0, W, H); }
}

function lyricLines(el) {
  const raw = el.text.split("\n").map((s) => s.trim()).filter(Boolean);
  const timed = raw.map((l) => {
    const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
    return m ? { t: +m[1] * 60 + +m[2], s: m[3] } : { t: null, s: l };
  });
  const D = doc.duration;
  timed.forEach((l, i) => { if (l.t == null) l.t = (i * D) / Math.max(1, timed.length); else l.t -= doc.audioStart; });
  timed.forEach((l, i) => { l.end = i + 1 < timed.length ? timed[i + 1].t : Math.max(l.t + 2, D); });
  return timed;
}

function drawLyric(c, el, t) {
  const lines = lyricLines(el);
  if (!lines.length) return;
  let cur = el.previewLine | 0;
  if (t != null) { cur = 0; lines.forEach((l, i) => { if (t >= l.t) cur = i; }); }
  cur = Math.min(cur, lines.length - 1);
  const prog = t == null ? 0.55 : Math.min(1, Math.max(0, (t - lines[cur].t) / Math.max(0.5, lines[cur].end - lines[cur].t)));
  c.textAlign = "center"; c.textBaseline = "middle";
  const show = el.mode === "single" ? [0] : [-1, 0, 1];
  const gap = el.size * 1.45;
  for (const d of show) {
    const l = lines[cur + d];
    if (!l) continue;
    const big = d === 0;
    const sz = big ? el.size : el.size * 0.72;
    c.font = `${el.weight} ${sz}px "${el.font}"`;
    const y = d * gap;
    c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = sz * 0.25;
    c.globalAlpha = big ? 1 : 0.45;
    c.fillStyle = el.color;
    c.fillText(l.s, 0, y, el.w);
    if (big && el.mode === "karaoke") {
      const tw = Math.min(el.w, c.measureText(l.s).width);
      c.save();
      c.beginPath(); c.rect(-tw / 2, y - sz, tw * prog, sz * 2); c.clip();
      c.shadowColor = el.hi; c.shadowBlur = sz * 0.35;
      c.fillStyle = el.hi;
      c.fillText(l.s, 0, y, el.w);
      c.restore();
    }
  }
  c.globalAlpha = 1; c.shadowBlur = 0;
}

function drawPhone(c, el) {
  const f = tone(el);
  const w = el.w, h = el.h, r = w * 0.14;
  c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = w * 0.12; c.shadowOffsetY = w * 0.05;
  c.fillStyle = el.color; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, r); c.fill();
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = w * 0.008; c.stroke();
  const i = w * 0.035, sw = w - i * 2, sh = h - i * 2;
  c.save();
  c.beginPath(); c.roundRect(-sw / 2, -sh / 2, sw, sh, r * 0.82); c.clip();
  const im = img(el.src);
  if (f) c.filter = f;
  if (im) {
    const k = Math.max(sw / im.width, sh / im.height);
    c.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k);
  } else {
    const g = c.createLinearGradient(0, -sh / 2, 0, sh / 2);
    g.addColorStop(0, "#2A0F4A"); g.addColorStop(1, "#E412C2");
    c.fillStyle = g; c.fillRect(-sw / 2, -sh / 2, sw, sh);
    c.fillStyle = "rgba(255,255,255,.8)"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `700 ${w * 0.06}px "Plus Jakarta Sans"`; c.fillText("Pon tu captura", 0, 0);
  }
  c.restore();
  c.fillStyle = "#000"; c.beginPath(); c.roundRect(-w * 0.14, -sh / 2 + w * 0.03, w * 0.28, w * 0.07, w * 0.035); c.fill();
}

function drawEl(c, el, t) {
  c.save();
  c.translate(el.x, el.y);
  c.rotate((el.rot * Math.PI) / 180);
  let alpha = el.opacity / 100;
  // Desaparece en el segundo indicado (se va en medio segundo).
  if (t != null && el.until > 0) alpha *= Math.min(1, Math.max(0, (el.until - t) / 0.5));
  if (t != null && el.anim !== "none" && el.anim !== "type") {
    const p = Math.min(1, Math.max(0, (t - el.delay) / 0.7));
    const e = 1 - Math.pow(1 - p, 3);
    alpha *= e;
    if (el.anim === "up") c.translate(0, (1 - e) * Math.min(doc.h * 0.08, 160));
    if (el.anim === "zoom") c.scale(0.6 + 0.4 * e, 0.6 + 0.4 * e);
    if (el.anim === "pop") { const s = p < 1 ? 0.5 + e * 0.5 + Math.sin(p * Math.PI) * 0.12 : 1; c.scale(s, s); }
    if (el.anim === "left") c.translate(-(1 - e) * doc.w * 0.3, 0);
  }
  c.globalAlpha = alpha;

  if (el.type === "text") {
    let lines = wrapText(c, el);
    // Máquina de escribir: aparecen las letras de a una (unas 18 por segundo).
    if (t != null && el.anim === "type") {
      let left = Math.max(0, Math.floor((t - el.delay) * 18));
      const all = lines;
      lines = all.map((l) => { const s = l.slice(0, Math.max(0, left)); left -= l.length; return s; });
      lines.length = all.length;
    }
    const lh = el.size * el.lineH;
    el.h = lines.length * lh + el.size * 0.3;
    c.textBaseline = "middle";
    c.textAlign = el.align;
    const ax = el.align === "left" ? -el.w / 2 : el.align === "right" ? el.w / 2 : 0;
    if (el.pill) {
      const mw = Math.max(...lines.map((l) => c.measureText(l).width));
      const pw = mw + el.size * 0.9, ph = el.h + el.size * 0.3;
      const px = el.align === "left" ? -el.w / 2 - el.size * 0.45 : el.align === "right" ? el.w / 2 - pw + el.size * 0.45 : -pw / 2;
      c.fillStyle = el.pill; c.beginPath(); c.roundRect(px, -ph / 2, pw, ph, ph * 0.3); c.fill();
    }
    lines.forEach((l, i) => {
      const y = -el.h / 2 + el.size * 0.15 + lh * (i + 0.5);
      if (el.effect === "shadow") { c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = el.size * 0.25; c.shadowOffsetY = el.size * 0.06; }
      if (el.effect === "neon") { c.shadowColor = el.fx; c.shadowBlur = el.size * 0.5; }
      if (el.effect === "outline") { c.lineWidth = el.size * 0.08; c.strokeStyle = el.fx; c.lineJoin = "round"; c.strokeText(l, ax, y); }
      if (el.effect === "gradient") {
        const g = c.createLinearGradient(-el.w / 2, 0, el.w / 2, 0);
        g.addColorStop(0, el.color); g.addColorStop(1, el.fx);
        c.fillStyle = g;
      } else c.fillStyle = el.color;
      if (el.effect === "3d") {
        const k = el.fx;
        for (let d = Math.round(el.size * 0.08); d > 0; d--) { c.fillStyle = k; c.fillText(l, ax + d, y + d); }
        c.fillStyle = el.color;
      }
      c.fillText(l, ax, y);
      if (el.effect === "neon") c.fillText(l, ax, y);
      c.shadowBlur = 0; c.shadowOffsetY = 0;
    });
  } else if (el.type === "image") {
    const im = img(el.src);
    if (im) {
      if (el.keepRatio) el.h = el.w * (im.height / im.width);
      c.save();
      const f = tone(el); if (f) c.filter = f;
      if (el.radius) { c.beginPath(); c.roundRect(-el.w / 2, -el.h / 2, el.w, el.h, el.radius >= 50 ? Math.min(el.w, el.h) / 2 : (el.radius / 100) * Math.min(el.w, el.h)); c.clip(); }
      const k = Math.max(el.w / im.width, el.h / im.height);
      c.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k);
      c.restore();
      if (el.border) {
        c.lineWidth = el.border; c.strokeStyle = el.bcolor;
        c.beginPath(); c.roundRect(-el.w / 2, -el.h / 2, el.w, el.h, el.radius >= 50 ? Math.min(el.w, el.h) / 2 : (el.radius / 100) * Math.min(el.w, el.h)); c.stroke();
      }
    } else {
      c.fillStyle = "rgba(255,255,255,.15)"; c.fillRect(-el.w / 2, -el.h / 2, el.w, el.h);
      c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `700 ${Math.min(el.w, el.h) * 0.08}px "Plus Jakarta Sans"`;
      c.fillText("Toca «Elegir imagen»", 0, 0);
    }
  } else if (el.type === "qr") {
    const q = qrCanvas(el);
    el.h = el.w + (el.caption ? el.w * 0.16 : 0);
    const top = -el.h / 2;
    c.fillStyle = el.bgc; c.beginPath(); c.roundRect(-el.w / 2, top, el.w, el.h, el.radius); c.fill();
    if (q) c.drawImage(q, -el.w / 2, top, el.w, el.w);
    if (el.caption) {
      c.fillStyle = el.fg; c.textAlign = "center"; c.textBaseline = "middle";
      c.font = `800 ${el.w * 0.075}px "Plus Jakarta Sans"`;
      c.fillText(el.caption, 0, top + el.w + el.w * 0.06, el.w * 0.92);
    }
  } else if (el.type === "phone") drawPhone(c, el);
  else if (el.type === "lyric") drawLyric(c, el, t);
  else if (el.type === "shape") {
    let fill = el.fill;
    if (el.fill2) { const g = c.createLinearGradient(-el.w / 2, 0, el.w / 2, 0); g.addColorStop(0, el.fill); g.addColorStop(1, el.fill2); fill = g; }
    c.fillStyle = fill;
    c.beginPath();
    if (el.shape === "circle") c.ellipse(0, 0, el.w / 2, el.h / 2, 0, 0, Math.PI * 2);
    else if (el.shape === "pill") c.roundRect(-el.w / 2, -el.h / 2, el.w, el.h, Math.min(el.w, el.h) / 2);
    else if (el.shape === "line") c.rect(-el.w / 2, -Math.max(4, el.h) / 2, el.w, Math.max(4, el.h));
    else c.roundRect(-el.w / 2, -el.h / 2, el.w, el.h, el.radius);
    if (el.fill !== "transparent") c.fill();
    if (el.stroke && el.sw) { c.lineWidth = el.sw; c.strokeStyle = el.stroke; c.stroke(); }
  }
  c.restore();
}

let guides = { xs: [], ys: [] };
let safeOn = false;
// Partes de la pieza que tapan los botones y textos de cada red (en % de la pieza).
function safeZones() {
  const r = doc.w / doc.h;
  if (r < 0.62) return [ // 9:16 → Reels, TikTok, Historias y Shorts
    { x: 0, y: 0, w: 100, h: 13, t: "Nombre y botones de arriba" },
    { x: 0, y: 80, w: 100, h: 20, t: "Descripción, canción y botones" },
    { x: 86, y: 42, w: 14, h: 38, t: "Me gusta, comentar, compartir" },
  ];
  if (r > 1.6 && r < 1.9) return [{ x: 0, y: 88, w: 100, h: 12, t: "Barra de YouTube" }, { x: 78, y: 0, w: 22, h: 12, t: "Botones" }];
  if (r > 0.78 && r < 0.82) return [{ x: 0, y: 0, w: 100, h: 5.5, t: "En la cuadrícula del perfil se corta" }, { x: 0, y: 94.5, w: 100, h: 5.5, t: "" }];
  if (r > 2.5) return [{ x: 0, y: 0, w: 100, h: 18, t: "Se corta en celulares" }, { x: 0, y: 82, w: 100, h: 18, t: "" }, { x: 0, y: 55, w: 22, h: 45, t: "Foto de perfil" }];
  return [];
}
function bounds(el) {
  const a = (el.rot * Math.PI) / 180, cw = Math.abs(Math.cos(a)), sw = Math.abs(Math.sin(a));
  const w = el.w * cw + el.h * sw, h = el.w * sw + el.h * cw;
  return { l: el.x - w / 2, r: el.x + w / 2, t: el.y - h / 2, b: el.y + h / 2 };
}
function unsafe(el) {
  const z = safeZones(), b = bounds(el);
  return z.some((q) => { const l = q.x / 100 * doc.w, r = l + q.w / 100 * doc.w, t = q.y / 100 * doc.h, bt = t + q.h / 100 * doc.h; return b.l < r && b.r > l && b.t < bt && b.b > t; });
}
function draw(c, t = null, ui = false) {
  c.clearRect(0, 0, doc.w, doc.h);
  drawBg(c, t);
  for (const el of doc.els) if (!el.hidden) drawEl(c, el, t);
  if (!ui) return;
  const k = doc.w / canvas.clientWidth; // 1 px de pantalla en px de la pieza
  if (safeOn) {
    c.save();
    for (const q of safeZones()) {
      const x = q.x / 100 * doc.w, y = q.y / 100 * doc.h, w = q.w / 100 * doc.w, h = q.h / 100 * doc.h;
      c.fillStyle = "rgba(255,40,90,.22)"; c.fillRect(x, y, w, h);
      c.strokeStyle = "rgba(255,40,90,.9)"; c.lineWidth = 2 * k; c.setLineDash([8 * k, 6 * k]); c.strokeRect(x, y, w, h);
      if (q.t) { c.fillStyle = "#fff"; c.font = `700 ${13 * k}px "Plus Jakarta Sans"`; c.textAlign = "left"; c.textBaseline = "top"; c.fillText(q.t, x + 8 * k, y + 6 * k, w - 16 * k); }
    }
    c.setLineDash([]);
    for (const el of doc.els) if (!el.hidden && unsafe(el)) {
      const b = bounds(el);
      c.strokeStyle = "#FF285A"; c.lineWidth = 3 * k; c.strokeRect(b.l, b.t, b.r - b.l, b.b - b.t);
    }
    c.restore();
  }
  if (guides.xs.length || guides.ys.length) {
    c.save(); c.strokeStyle = "#E412C2"; c.lineWidth = 1.5 * k; c.setLineDash([10 * k, 8 * k]);
    for (const x of guides.xs) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, doc.h); c.stroke(); }
    for (const y of guides.ys) { c.beginPath(); c.moveTo(0, y); c.lineTo(doc.w, y); c.stroke(); }
    c.restore();
  }
  const el = byIdEl(sel);
  if (!el) return;
  c.save();
  c.translate(el.x, el.y); c.rotate((el.rot * Math.PI) / 180);
  c.strokeStyle = "#8E5BFF"; c.lineWidth = 2 * k; c.setLineDash([]);
  c.strokeRect(-el.w / 2, -el.h / 2, el.w, el.h);
  c.fillStyle = "#fff";
  for (const [hx, hy] of corners(el)) { c.beginPath(); c.arc(hx, hy, 8 * k, 0, Math.PI * 2); c.fill(); c.stroke(); }
  c.beginPath(); c.moveTo(0, -el.h / 2); c.lineTo(0, -el.h / 2 - 34 * k); c.stroke();
  c.fillStyle = "#E412C2"; c.beginPath(); c.arc(0, -el.h / 2 - 40 * k, 9 * k, 0, Math.PI * 2); c.fill();
  c.restore();
}
const corners = (el) => [[-el.w / 2, -el.h / 2], [el.w / 2, -el.h / 2], [el.w / 2, el.h / 2], [-el.w / 2, el.h / 2]];

let rafPending = false;
function redraw() {
  if (playing || rafPending || !doc) return;
  rafPending = true;
  requestAnimationFrame(() => { rafPending = false; draw(ctx, null, true); });
}

// ------------------------------------------------------------------ tamaño en pantalla
function layout() {
  const wrap = $("cWrap");
  const aw = wrap.clientWidth - 36, ah = wrap.clientHeight - 36;
  if (aw <= 0 || ah <= 0) return;
  const k = Math.min(aw / doc.w, ah / doc.h) * (typeof zoom === "number" ? zoom : 1);
  canvas.style.width = Math.round(doc.w * k) + "px";
  canvas.style.height = Math.round(doc.h * k) + "px";
  redraw();
}
new ResizeObserver(layout).observe($("cWrap"));

// ------------------------------------------------------------------ mouse y dedos
function toDoc(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * doc.w, y: ((e.clientY - r.top) / r.height) * doc.h };
}
function local(el, p) {
  const a = (-el.rot * Math.PI) / 180, dx = p.x - el.x, dy = p.y - el.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}
let drag = null;
canvas.addEventListener("pointerdown", (e) => {
  if (playing) return;
  const p = toDoc(e), k = doc.w / canvas.clientWidth;
  const cur = byIdEl(sel);
  if (cur) {
    const l = local(cur, p);
    if (Math.hypot(l.x, l.y + cur.h / 2 + 40 * k) < 22 * k) drag = { mode: "rot", el: cur };
    else if (corners(cur).some(([hx, hy]) => Math.hypot(l.x - hx, l.y - hy) < 22 * k)) drag = { mode: "size", el: cur, w0: cur.w, h0: cur.h, s0: cur.size, d0: Math.hypot(l.x, l.y) };
  }
  if (!drag) {
    const hit = [...doc.els].reverse().find((el) => { if (el.hidden || el.locked) return false; const l = local(el, p); return Math.abs(l.x) <= el.w / 2 && Math.abs(l.y) <= el.h / 2; });
    sel = hit ? hit.id : null;
    if (hit) drag = { mode: "move", el: hit, dx: p.x - hit.x, dy: p.y - hit.y };
    panel();
  }
  if (drag) { canvas.setPointerCapture(e.pointerId); drag.moved = false; }
  redraw();
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const p = toDoc(e), el = drag.el, k = doc.w / canvas.clientWidth;
  drag.moved = true;
  if (drag.mode === "move") {
    el.x = p.x - drag.dx; el.y = p.y - drag.dy;
    if (e.altKey) { guides = { xs: [], ys: [] }; redraw(); return; } // Alt: mover libre
    // Se pega al centro, a los bordes con margen y a los bordes/centros de los demás elementos.
    const tol = 10 * k, b = bounds(el), hw = (b.r - b.l) / 2, hh = (b.b - b.t) / 2;
    const m = Math.round(Math.min(doc.w, doc.h) * 0.06);
    const tx = [doc.w / 2, m, doc.w - m], ty = [doc.h / 2, m, doc.h - m];
    for (const o of doc.els) if (o !== el && !o.hidden) { const q = bounds(o); tx.push(o.x, q.l, q.r); ty.push(o.y, q.t, q.b); }
    const snap = (pos, half, targets) => {
      let best = null;
      for (const tg of targets) for (const off of [0, -half, half]) { const d = tg - (pos + off); if (Math.abs(d) < tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line: tg }; }
      return best;
    };
    const sx = snap(el.x, hw, tx), sy = snap(el.y, hh, ty);
    if (sx) el.x += sx.d;
    if (sy) el.y += sy.d;
    guides = { xs: sx ? [sx.line] : [], ys: sy ? [sy.line] : [] };
  } else if (drag.mode === "rot") {
    let a = (Math.atan2(p.y - el.y, p.x - el.x) * 180) / Math.PI + 90;
    for (const s of [0, 90, 180, -90, 270, -180]) if (Math.abs(a - s) < 4) a = s;
    el.rot = Math.round(a);
  } else {
    const l = local(el, p);
    const f = Math.max(0.05, Math.hypot(l.x, l.y) / drag.d0);
    el.w = drag.w0 * f;
    if (el.type === "text") el.size = drag.s0 * f;
    else if (el.type === "lyric") { el.size = drag.s0 * f; el.h = drag.h0 * f; }
    else el.h = drag.h0 * f;
  }
  redraw();
});
const endDrag = () => { if (drag?.moved) { commit(); panelValues(); } drag = null; guides = { xs: [], ys: [] }; redraw(); };
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("dblclick", () => { const ta = $("cProps").querySelector("textarea"); ta?.focus(); ta?.select(); });

document.addEventListener("keydown", (e) => {
  if (!document.body.classList.contains("creating")) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  const el = byIdEl(sel);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveProject(); return; }
  if (e.key === "Escape" && el) { sel = null; panel(); redraw(); return; }
  if (!el) return;
  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeEl(el.id); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); duplicate(el); }
  else if (e.key.startsWith("Arrow")) {
    e.preventDefault();
    const d = e.shiftKey ? 10 : 1;
    if (e.key === "ArrowLeft") el.x -= d; if (e.key === "ArrowRight") el.x += d;
    if (e.key === "ArrowUp") el.y -= d; if (e.key === "ArrowDown") el.y += d;
    commitSoon(); redraw();
  }
});

// ------------------------------------------------------------------ deshacer / rehacer
function snapshot() { return JSON.stringify({ doc, sel }); }
let lastSnap = null;
function commit() {
  const s = snapshot();
  if (s === lastSnap) return;
  if (lastSnap) undoStack.push(lastSnap);
  if (undoStack.length > 80) undoStack.shift();
  redoStack = [];
  lastSnap = s;
  layers(); redraw();
  try { sessionStorage.setItem("saoko-creator", s); } catch (e) {}
}
let commitTimer = 0;
function commitSoon() { clearTimeout(commitTimer); commitTimer = setTimeout(commit, 400); }
function restore(s) { const o = JSON.parse(s); doc = o.doc; sel = o.sel;
  doc.bg = { bright: 100, contrast: 100, sat: 100, motion: "none", ...doc.bg };
  doc.els.forEach((e) => { for (const [k, v] of [["until", 0], ["bright", 100], ["contrast", 100], ["sat", 100]]) if (e[k] == null) e[k] = v; }); lastSnap = s; uid = Math.max(uid, ...doc.els.map((e) => e.id + 1), 1); doc.els.forEach((e) => { if (e.src) loadImage(e.src); }); if (doc.bg.img) loadImage(doc.bg.img); formatsBar(); layout(); panel(); layers(); }
function undo() { if (!undoStack.length) return; redoStack.push(lastSnap); restore(undoStack.pop()); }
function redo() { if (!redoStack.length) return; undoStack.push(lastSnap); restore(redoStack.pop()); }
$("cUndo").onclick = undo;
$("cRedo").onclick = redo;

function removeEl(id) { doc.els = doc.els.filter((e) => e.id !== id); if (sel === id) sel = null; panel(); commit(); }
function duplicate(el) { const c = { ...JSON.parse(JSON.stringify(el)), id: uid++, x: el.x + 40, y: el.y + 40 }; doc.els.push(c); sel = c.id; panel(); commit(); }
function move(id, d) {
  const i = doc.els.findIndex((e) => e.id === id), j = i + d;
  if (i < 0 || j < 0 || j >= doc.els.length) return;
  [doc.els[i], doc.els[j]] = [doc.els[j], doc.els[i]];
  commit();
}

// ------------------------------------------------------------------ barra de formatos
// La misma pieza en otro tamaño: cada cosa conserva su lugar relativo y se achica lo justo para caber.
function resized(d, w, h, id) {
  const n = JSON.parse(JSON.stringify(d));
  const kx = w / d.w, ky = h / d.h, k = Math.min(kx, ky);
  for (const el of n.els) {
    el.x *= kx; el.y *= ky; el.w *= k; if (el.h) el.h *= k; if (el.size) el.size *= k;
    // Que no quede nada fuera de la pieza.
    el.x = Math.min(Math.max(el.x, el.w / 2), w - el.w / 2);
    if (el.h) el.y = Math.min(Math.max(el.y, el.h / 2), h - el.h / 2);
  }
  n.w = w; n.h = h; n.fmt = id;
  return n;
}
function formatsBar() {
  $("cFormats").innerHTML = FORMATS.map((f) => `<button class="chip${doc.fmt === f.id ? " on" : ""}" data-fmt="${f.id}">${f.label}</button>`).join("") +
    `<span style="margin-left:6px;color:var(--muted);font-size:12px;font-weight:600">Libre</span>
     <input type="number" id="cW" min="200" max="4000" value="${doc.w}" title="Ancho (px)"> ×
     <input type="number" id="cH" min="200" max="4000" value="${doc.h}" title="Alto (px)">`;
  const apply = (w, h, id) => {
    w = Math.max(200, Math.min(4000, Math.round(w))); h = Math.max(200, Math.min(4000, Math.round(h)));
    doc = resized(doc, w, h, id);
    canvas.width = w; canvas.height = h;
    formatsBar(); layout(); commit();
  };
  $("cFormats").querySelectorAll("[data-fmt]").forEach((b) => (b.onclick = () => { const f = FORMATS.find((x) => x.id === b.dataset.fmt); apply(f.w, f.h, f.id); }));
  $("cW").onchange = () => apply(+$("cW").value, doc.h, "free");
  $("cH").onchange = () => apply(doc.w, +$("cH").value, "free");
  canvas.width = doc.w; canvas.height = doc.h;
}

// ------------------------------------------------------------------ panel de propiedades
const ANIMS = [["none", "Sin animación"], ["up", "Sube"], ["fade", "Aparece"], ["zoom", "Zoom"], ["pop", "Rebote"], ["left", "Entra de lado"]];
const TONE = [["bright", "Brillo", "range", [20, 200, 1, "%"]], ["contrast", "Contraste", "range", [20, 200, 1, "%"]], ["sat", "Saturación", "range", [0, 250, 1, "%"]]];
function fieldsFor(el) {
  const common = [
    ["opacity", "Opacidad", "range", [5, 100, 1, "%"]],
    ["rot", "Giro", "range", [-180, 180, 1, "°"]],
    ["anim", "Animación en el video", "select", ANIMS],
    ["delay", "Aparece en el segundo", "range", [0, 60, 0.1, " s"]],
    ["until", "Desaparece en el segundo (0 = nunca)", "range", [0, 60, 0.1, " s"]],
  ];
  const fonts = FONTS.map((f) => [f, f]);
  const T = {
    text: [["text", "Texto", "textarea"], ["font", "Fuente", "select", fonts], ["weight", "Grosor", "select", [[400, "Normal"], [600, "Semi"], [800, "Negrita"], [900, "Extra"]]],
      ["size", "Tamaño de letra", "range", [12, 600, 1, " px"]], ["w", "Ancho de la caja", "range", [80, 4000, 1, " px"]], ["lineH", "Interlineado", "range", [0.8, 2, 0.05, ""]],
      ["color", "Color", "color"], ["align", "Alineación", "select", [["left", "Izquierda"], ["center", "Centro"], ["right", "Derecha"]]],
      ["effect", "Efecto", "select", [["none", "Ninguno"], ["shadow", "Sombra"], ["neon", "Neón"], ["outline", "Contorno"], ["gradient", "Degradado"], ["3d", "3D"]]],
      ["spacing", "Espacio entre letras", "range", [-10, 60, 1, ""]],
      ["fx", "Color del efecto", "color"], ["pill", "Fondo del texto", "colorOpt"], ["upper", "MAYÚSCULAS", "check"]],
    image: [["src", "Imagen", "upload"], ["w", "Ancho", "range", [20, 4000, 1, " px"]], ["h", "Alto", "range", [20, 4000, 1, " px"]], ["radius", "Esquinas redondas", "range", [0, 50, 1, ""]], ["border", "Borde", "range", [0, 60, 1, " px"]], ["bcolor", "Color del borde", "color"], ...TONE],
    qr: [["data", "Enlace o texto del QR", "text"], ["caption", "Texto debajo", "text"], ["w", "Tamaño", "range", [100, 2000, 1, " px"]], ["fg", "Color", "color"], ["bgc", "Fondo", "color"], ["radius", "Esquinas", "range", [0, 120, 1, ""]], ["logo", "Estrella SAOKO al centro", "check"]],
    phone: [["src", "Captura de pantalla", "upload"], ["w", "Ancho", "range", [100, 2500, 1, " px"]], ["h", "Alto", "range", [200, 4000, 1, " px"]], ["color", "Color del teléfono", "color"], ...TONE],
    lyric: [["text", "Letra (una línea por renglón; [mm:ss] opcional)", "textarea"], ["mode", "Estilo", "select", [["karaoke", "Karaoke (se pinta)"], ["lines", "Tres líneas"], ["single", "Una línea"]]],
      ["font", "Fuente", "select", fonts], ["weight", "Grosor", "select", [[600, "Semi"], [800, "Negrita"], [900, "Extra"]]], ["size", "Tamaño", "range", [20, 300, 1, " px"]],
      ["w", "Ancho", "range", [200, 4000, 1, " px"]], ["color", "Color", "color"], ["hi", "Color al cantar", "color"], ["previewLine", "Línea en la imagen", "range", [0, 60, 1, ""]]],
    shape: [["shape", "Figura", "select", [["rect", "Rectángulo"], ["pill", "Píldora"], ["circle", "Círculo"], ["line", "Línea"]]], ["w", "Ancho", "range", [4, 4000, 1, " px"]], ["h", "Alto", "range", [4, 4000, 1, " px"]],
      ["radius", "Esquinas", "range", [0, 400, 1, ""]], ["fill", "Relleno", "color"], ["fill2", "Degradado hasta", "colorOpt"], ["stroke", "Borde", "colorOpt"], ["sw", "Grosor del borde", "range", [0, 60, 1, " px"]]],
  };
  const anims = el.type === "text" ? [...ANIMS, ["type", "Máquina de escribir"]] : ANIMS;
  return [...(T[el.type] || []), ...common.map((f) => (f[0] === "anim" ? [f[0], f[1], f[2], anims] : f))];
}
const BG_FIELDS = [
  ["type", "Fondo", "select", [["gradient", "Degradado"], ["radial", "Degradado circular"], ["color", "Color sólido"], ["transparent", "Transparente"]]],
  ["c1", "Color 1", "color"], ["c2", "Color 2", "color"], ["angle", "Ángulo", "range", [0, 360, 1, "°"]],
  ["img", "Imagen de fondo", "upload"], ["scale", "Tamaño del fondo", "range", [20, 400, 1, "%"]],
  ["x", "Posición horizontal", "range", [0, 100, 1, "%"]], ["y", "Posición vertical", "range", [0, 100, 1, "%"]],
  ["blur", "Desenfoque", "range", [0, 40, 1, ""]], ["dim", "Oscurecer", "range", [0, 90, 1, "%"]], ...TONE,
  ["motion", "Movimiento en el video", "select", [["none", "Quieto"], ["zoomin", "Acercarse lento"], ["zoomout", "Alejarse lento"], ["panr", "Deslizar a la derecha"], ["panl", "Deslizar a la izquierda"], ["panu", "Subir"]]],
];

function esc(s) { return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
const BRAND_SW = ["#E412C2", "#FF5CD6", "#8E5BFF", "#C6FF3D", "#0F0A1A", "#FFFFFF", "#FFD166", "#3A6BFF"];
let recent = [];
try { recent = JSON.parse(localStorage.getItem("saoko-colors") || "[]"); } catch (e) {}
function rememberColor(c) { recent = [c, ...recent.filter((x) => x !== c)].slice(0, 6); try { localStorage.setItem("saoko-colors", JSON.stringify(recent)); } catch (e) {} }
function swatches(k) {
  const all = [...new Set([...BRAND_SW, ...recent.map((c) => c.toUpperCase())])];
  return `<div class="csw">${all.map((c) => `<button type="button" data-sw="${k}" data-c="${c}" style="background:${c}" title="${c}"></button>`).join("")}</div>`;
}
function fieldHtml([k, label, kind, o], obj) {
  const v = obj[k];
  if (kind === "range") return `<div class="field"><label>${label}<span data-out="${k}">${Math.round(v * 100) / 100}${o[3]}</span></label><input type="range" data-k="${k}" min="${o[0]}" max="${o[1]}" step="${o[2]}" value="${v}"></div>`;
  if (kind === "color") return `<div class="field"><label>${label}</label><input type="color" list="cSwatches" data-k="${k}" value="${v || "#ffffff"}">${swatches(k)}</div>`;
  if (kind === "colorOpt") return `<div class="field"><label>${label}<span><input type="checkbox" data-on="${k}" ${v ? "checked" : ""}> usar</span></label><input type="color" list="cSwatches" data-k="${k}" value="${v || "#E412C2"}">${swatches(k)}</div>`;
  if (kind === "select") return `<div class="field"><label>${label}</label><select data-k="${k}">${o.map(([val, t]) => `<option value="${val}"${String(val) === String(v) ? " selected" : ""}>${t}</option>`).join("")}</select></div>`;
  if (kind === "textarea") return `<div class="field"><label>${label}</label><textarea data-k="${k}">${esc(v)}</textarea></div>`;
  if (kind === "text") return `<div class="field"><label>${label}</label><input type="text" data-k="${k}" value="${esc(v)}"></div>`;
  if (kind === "check") return `<div class="field"><label><span><input type="checkbox" data-k="${k}" ${v ? "checked" : ""}> ${label}</span></label></div>`;
  if (kind === "upload") return `<div class="field"><label>${label}</label><div class="row2"><button class="btn btn-soft" data-up="${k}" type="button"><span class="icon">upload</span>Elegir imagen</button>${v ? `<button class="btn btn-soft" data-clear="${k}" type="button"><span class="icon">close</span>Quitar</button>` : ""}</div></div>`;
  return "";
}

function panel() {
  const el = byIdEl(sel);
  const obj = el || doc.bg;
  const fields = el ? fieldsFor(el) : BG_FIELDS;
  $("cPropsTitle").textContent = el ? (el.name || NAMES[el.type]) : "Fondo";
  $("cProps").innerHTML = (el ? `<div class="row2" style="margin-bottom:12px">
      <button class="btn btn-soft" id="cDup" type="button" title="Duplicar (Ctrl+D)"><span class="icon">content_copy</span></button>
      <button class="btn btn-soft" id="cCenter" type="button" title="Centrar en la pieza"><span class="icon">center_focus_strong</span></button>
      <button class="btn btn-soft" id="cDel" type="button" title="Eliminar (Supr)"><span class="icon">delete</span></button>
      <button class="btn btn-soft" id="cDesel" type="button" title="Editar el fondo"><span class="icon">wallpaper</span></button></div>
    <div class="align" id="cAlign">
      <button data-al="l" title="A la izquierda"><span class="icon">align_horizontal_left</span></button>
      <button data-al="cx" title="Al centro (horizontal)"><span class="icon">align_horizontal_center</span></button>
      <button data-al="r" title="A la derecha"><span class="icon">align_horizontal_right</span></button>
      <button data-al="t" title="Arriba"><span class="icon">align_vertical_top</span></button>
      <button data-al="cy" title="Al centro (vertical)"><span class="icon">align_vertical_center</span></button>
      <button data-al="b" title="Abajo"><span class="icon">align_vertical_bottom</span></button>
      <button data-al="safe" title="Llevar dentro de la zona segura"><span class="icon">shield</span></button>
    </div>` : (safeZones().length ? `<button class="btn btn-soft" id="cFitSafe" type="button" style="width:100%;margin-bottom:12px" title="Achica y acomoda todo junto para que los botones de la red no tapen nada"><span class="icon">shield</span>Acomodar todo en la zona segura</button>` : "")) +
    fields.map((f) => fieldHtml(f, obj)).join("");
  const box = $("cProps");
  box.querySelectorAll("[data-k]").forEach((inp) => {
    const k = inp.dataset.k;
    const f = fields.find((x) => x[0] === k);
    const ev = inp.tagName === "SELECT" || inp.type === "checkbox" ? "change" : "input";
    inp.addEventListener(ev, () => {
      let v = inp.type === "checkbox" ? inp.checked : inp.value;
      if (inp.type === "range" || (f[2] === "select" && /^-?\d+(\.\d+)?$/.test(v))) v = +v;
      if (f[2] === "colorOpt") { const on = box.querySelector(`[data-on="${k}"]`); on.checked = true; }
      obj[k] = v;
      if (inp.type === "color") rememberColorSoon(v);
      const out = box.querySelector(`[data-out="${k}"]`);
      if (out) out.textContent = Math.round(v * 100) / 100 + f[3][3];
      if (el?.type === "qr") images.forEach((_, key) => { if (key.startsWith("qr|")) images.delete(key); });
      if (k === "font") document.fonts.load(`${obj.weight || 700} 40px "${v}"`).then(redraw);
      redraw(); commitSoon();
    });
  });
  box.querySelectorAll("[data-on]").forEach((c) => c.addEventListener("change", () => {
    const k = c.dataset.on;
    obj[k] = c.checked ? box.querySelector(`[data-k="${k}"]`).value : "";
    redraw(); commitSoon();
  }));
  box.querySelectorAll("[data-up]").forEach((b) => (b.onclick = () => pickImage((src) => { obj[b.dataset.up] = src; if (el && (el.type === "image") && !el.keepRatio) { const im = images.get(src); if (im) el.h = el.w * (im.height / im.width); } panel(); commit(); })));
  box.querySelectorAll("[data-clear]").forEach((b) => (b.onclick = () => { obj[b.dataset.clear] = null; panel(); commit(); }));
  box.querySelectorAll("[data-sw]").forEach((b) => (b.onclick = () => {
    const k = b.dataset.sw, inp = box.querySelector(`[data-k="${k}"]`);
    obj[k] = b.dataset.c; if (inp) inp.value = b.dataset.c.toLowerCase();
    const on = box.querySelector(`[data-on="${k}"]`); if (on) on.checked = true;
    redraw(); commit();
  }));
  if ($("cFitSafe")) $("cFitSafe").onclick = () => { if (fitSafe()) { commit(); toast("Listo: nada queda tapado"); } else toast("Ya está todo en la zona segura"); if (!safeOn) { safeOn = true; footState(); } };
  box.querySelectorAll("[data-al]").forEach((b) => (b.onclick = () => { alignEl(el, b.dataset.al); commit(); panelValues(); }));
  if (el) {
    $("cDup").onclick = () => duplicate(el);
    $("cDel").onclick = () => removeEl(el.id);
    $("cCenter").onclick = () => { el.x = doc.w / 2; el.y = doc.h / 2; commit(); };
    $("cDesel").onclick = () => { sel = null; panel(); redraw(); };
  }
  layers();
}
let colorTimer = 0;
function rememberColorSoon(c) { clearTimeout(colorTimer); colorTimer = setTimeout(() => rememberColor(c.toUpperCase()), 900); }
// Alinear con la pieza, dejando un margen del 6 % (como lo piden las redes).
function alignEl(el, how, quiet = false) {
  const m = Math.round(Math.min(doc.w, doc.h) * 0.06), b = bounds(el), hw = (b.r - b.l) / 2, hh = (b.b - b.t) / 2;
  if (how === "l") el.x = m + hw;
  if (how === "r") el.x = doc.w - m - hw;
  if (how === "cx") el.x = doc.w / 2;
  if (how === "t") el.y = m + hh;
  if (how === "b") el.y = doc.h - m - hh;
  if (how === "cy") el.y = doc.h / 2;
  if (how === "safe") {
    // Lo mueve lo mínimo para que no lo tape ninguna zona de la red.
    const R = safeRect();
    el.x = Math.min(Math.max(el.x, R.l + hw), R.r - hw);
    el.y = Math.min(Math.max(el.y, R.t + hh), R.b - hh);
    if (!safeOn && !quiet) { safeOn = true; footState(); }
  }
  redraw();
}
// Achica y acomoda TODA la composición junta (sin encimar nada) para que ninguna red la tape.
function safeRect() {
  const m = Math.round(Math.min(doc.w, doc.h) * 0.06);
  const z = safeZones().map((q) => ({ l: q.x / 100 * doc.w, r: (q.x + q.w) / 100 * doc.w, t: q.y / 100 * doc.h, b: (q.y + q.h) / 100 * doc.h }));
  return {
    t: Math.max(m, ...z.filter((q) => q.t === 0 && q.r - q.l > doc.w * 0.5).map((q) => q.b)),
    b: Math.min(doc.h - m, ...z.filter((q) => q.b >= doc.h - 1 && q.r - q.l > doc.w * 0.5).map((q) => q.t)),
    l: m,
    r: Math.min(doc.w - m, ...z.filter((q) => q.r >= doc.w - 1 && q.r - q.l < doc.w * 0.5 && q.l > 0).map((q) => q.l)),
  };
}
function fitSafe() {
  const els = doc.els.filter((e) => !e.hidden);
  if (!safeZones().length || !els.some(unsafe)) return false;
  const bs = els.map(bounds), u = { l: Math.min(...bs.map((b) => b.l)), r: Math.max(...bs.map((b) => b.r)), t: Math.min(...bs.map((b) => b.t)), b: Math.max(...bs.map((b) => b.b)) };
  const R = safeRect();
  const k = Math.min(1, (R.r - R.l) / (u.r - u.l), (R.b - R.t) / (u.b - u.t));
  const ucx = (u.l + u.r) / 2, ucy = (u.t + u.b) / 2;
  // Centro nuevo: lo más cerca posible del de antes, pero dentro de la zona segura.
  const hw = (u.r - u.l) * k / 2, hh = (u.b - u.t) * k / 2;
  const cx = Math.min(Math.max(ucx, R.l + hw), R.r - hw), cy = Math.min(Math.max(ucy, R.t + hh), R.b - hh);
  for (const e of els) {
    e.x = cx + (e.x - ucx) * k; e.y = cy + (e.y - ucy) * k;
    e.w *= k; if (e.h) e.h *= k; if (e.size) e.size *= k;
  }
  return true;
}
// Actualiza los valores sin rehacer el panel (después de arrastrar).
function panelValues() {
  const el = byIdEl(sel); if (!el) return;
  $("cProps").querySelectorAll("input[type=range][data-k]").forEach((inp) => {
    const k = inp.dataset.k; inp.value = el[k];
    const out = $("cProps").querySelector(`[data-out="${k}"]`);
    if (out) out.textContent = Math.round(el[k] * 100) / 100 + out.textContent.replace(/^[-\d.]+/, "");
  });
}

function layers() {
  const icon = { text: "title", image: "image", qr: "qr_code_2", phone: "smartphone", lyric: "lyrics", shape: "category" };
  $("cLayers").innerHTML = [...doc.els].reverse().map((e) => `<div class="layer${e.id === sel ? " on" : ""}" data-id="${e.id}">
      <span class="icon">${icon[e.type]}</span><span class="n">${esc(e.name || (e.type === "text" || e.type === "lyric" ? e.text.split("\n")[0] : NAMES[e.type]))}</span>
      <button data-a="up" title="Subir"><span class="icon">arrow_upward</span></button>
      <button data-a="down" title="Bajar"><span class="icon">arrow_downward</span></button>
      <button data-a="hide" title="Ocultar"><span class="icon">${e.hidden ? "visibility_off" : "visibility"}</span></button>
      <button data-a="lock" title="Bloquear"><span class="icon">${e.locked ? "lock" : "lock_open"}</span></button></div>`).join("") ||
    `<p class="hint">Todavía no hay nada. Agrega un texto, una foto o elige una plantilla.</p>`;
  $("cLayers").querySelectorAll(".layer").forEach((row) => (row.onclick = (ev) => {
    const id = +row.dataset.id, a = ev.target.closest("[data-a]")?.dataset.a, el = byIdEl(id);
    if (a === "up") return move(id, 1);
    if (a === "down") return move(id, -1);
    if (a === "hide") { el.hidden = !el.hidden; return commit(); }
    if (a === "lock") { el.locked = !el.locked; return commit(); }
    sel = id; panel(); redraw();
  }));
}

function videoPanel() {
  $("cVideo").innerHTML = `
    <div class="field"><label>Duración<span id="cDurOut">${doc.duration} s</span></label><input type="range" id="cDur" min="3" max="60" step="1" value="${doc.duration}"></div>
    <div class="field"><label>Canción (opcional)</label><div class="row2"><button class="btn btn-soft" id="cAudioBtn" type="button"><span class="icon">music_note</span>${audioKey ? "Cambiar" : "Elegir audio"}</button>${audioKey ? `<button class="btn btn-soft" id="cAudioClear" type="button"><span class="icon">close</span></button>` : ""}</div></div>
    ${audioKey ? `<div class="field"><label>Empieza en el segundo<span id="cAsOut">${doc.audioStart} s</span></label><input type="range" id="cAs" min="0" max="${Math.max(10, Math.floor(audioDur || 300))}" step="0.5" value="${doc.audioStart}"></div>` : ""}
    <p class="hint">El video se arma con las animaciones de cada elemento y la letra se pinta al ritmo. Si la letra tiene tiempos [mm:ss], se sincroniza con la canción.</p>`;
  $("cDur").oninput = () => { doc.duration = +$("cDur").value; $("cDurOut").textContent = doc.duration + " s"; commitSoon(); };
  $("cAudioBtn").onclick = () => $("cAudio").click();
  if ($("cAudioClear")) $("cAudioClear").onclick = () => { audioKey = null; videoPanel(); };
  if ($("cAs")) $("cAs").oninput = () => { doc.audioStart = +$("cAs").value; $("cAsOut").textContent = doc.audioStart + " s"; commitSoon(); };
}
let audioDur = 0;
$("cAudio").onchange = () => {
  const f = $("cAudio").files[0]; $("cAudio").value = "";
  if (!f) return;
  audioKey = URL.createObjectURL(f);
  const a = new Audio(audioKey);
  a.onloadedmetadata = () => { audioDur = a.duration; videoPanel(); };
  videoPanel();
};

// ------------------------------------------------------------------ subir imágenes
let pickCb = null;
function pickImage(cb) { pickCb = cb; $("cUpload").click(); }
function readImage(file, cb) {
  if (!file || !/^image\//.test(file.type)) return;
  const r = new FileReader();
  r.onload = () => loadImage(r.result).then((im) => im && cb(r.result));
  r.readAsDataURL(file);
}
$("cUpload").onchange = () => { const f = $("cUpload").files[0]; $("cUpload").value = ""; readImage(f, (src) => pickCb?.(src)); };
function addImageFile(file) { readImage(file, (src) => { const im = images.get(src); const w = Math.min(doc.w * 0.6, im.width); add(make("image", { src, w, h: w * (im.height / im.width) })); panel(); }); }
$("cWrap").addEventListener("dragover", (e) => { e.preventDefault(); });
$("cWrap").addEventListener("drop", (e) => { e.preventDefault(); addImageFile(e.dataTransfer.files[0]); });
document.addEventListener("paste", (e) => {
  if (!document.body.classList.contains("creating") || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  const f = [...(e.clipboardData?.files || [])][0];
  if (f) { e.preventDefault(); addImageFile(f); }
});

// ------------------------------------------------------------------ herramientas
document.querySelectorAll("[data-add]").forEach((b) => (b.onclick = async () => {
  const t = b.dataset.add;
  if (t === "image") return pickImage((src) => { const im = images.get(src); const w = Math.min(doc.w * 0.6, im.width); add(make("image", { src, w, h: w * (im.height / im.width) })); panel(); });
  if (t === "phone3d") {
    const st = window.saokoStudio;
    if (!st || !st.phones?.length) return modal("Teléfono del Editor 3D", `<p>Primero arma tu teléfono en <b>Editor 3D</b> (elige el modelo, pon tu captura y gíralo como quieras). Después vuelve aquí y tócalo otra vez: se trae con fondo transparente.</p><div class="row2"><button class="btn btn-soft" data-close type="button">Entendido</button></div>`);
    const blob = await st.export("png", 2, true);
    if (!blob) return;
    const src = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    const im = await loadImage(src);
    const w = doc.w * 0.7;
    add(make("image", { src, w, h: w * (im.height / im.width), name: "Teléfono 3D" }));
    return panel();
  }
  if (t === "logo" || t === "wordmark") { await loadImage(DEF[t]().src); add(make(t)); return panel(); }
  if (t === "phone") { const h = doc.h * 0.6; add(make("phone", { h, w: h * 0.48 })); return panel(); }
  add(make(t));
  panel();
}));

// ------------------------------------------------------------------ plantillas
const SHOTS = ["/img/renders/feat-ia.webp", "/img/renders/feat-karaoke.webp", "/img/renders/feat-radio.webp", "/img/renders/new-mix.webp"];
function template(id) {
  const fmt = FORMATS.find((f) => f.id === (id === "cover" ? "cover" : doc.fmt)) || FORMATS[0];
  const keep = { w: doc.w, h: doc.h, fmt: doc.fmt };
  doc = newDoc(fmt);
  if (id !== "cover" && keep.fmt) Object.assign(doc, keep);
  canvas.width = doc.w; canvas.height = doc.h;
  const W = doc.w, H = doc.h, u = Math.min(W, H) / 1080, tall = H > W * 1.2;
  const T = (text, y, o = {}) => make("text", { text, y, size: 110 * u, w: W * 0.86, ...o });
  const els = [];
  if (id === "app") {
    doc.bg = { ...doc.bg, type: "gradient", c1: "#14062B", c2: "#E412C2", angle: 165 };
    els.push(make("image", { src: "/img/saoko-wordmark-white.png", keepRatio: true, w: 460 * u, h: 130 * u, y: H * 0.07, name: "Nombre SAOKO", anim: "fade" }));
    els.push(T("Tu música,\na tu manera", tall ? H * 0.19 : H * 0.2, { size: (tall ? 120 : 96) * u }));
    els.push(T("Radio · Karaoke · IA · MIX · Gana dinero", tall ? H * 0.3 : H * 0.32, { size: 40 * u, weight: 600, effect: "none", color: "#F3EEFF" }));
    els.push(make("image", { src: SHOTS[0], keepRatio: true, w: (tall ? W * 0.62 : W * 0.38), h: 100, y: tall ? H * 0.6 : H * 0.66, name: "Captura", anim: "zoom" }));
    els.push(make("qr", { w: 230 * u, x: W - 170 * u, y: H - 200 * u, anim: "pop" }));
    els.push(T("Gratis para Android", H - 130 * u, { size: 46 * u, w: W * 0.5, x: W * 0.32, align: "left", weight: 800, pill: "#C6FF3D", color: "#0F0A1A", effect: "none" }));
  } else if (id === "release") {
    doc.bg = { ...doc.bg, type: "radial", c1: "#3B1170", c2: "#07030F" };
    els.push(T("NUEVO EN SAOKO", H * 0.12, { size: 56 * u, font: "Bebas Neue", weight: 400, color: "#C6FF3D", effect: "neon", fx: "#C6FF3D" }));
    els.push(T("MIX", H * 0.24, { size: 260 * u, font: "Anton", weight: 400, effect: "gradient", color: "#FFFFFF", fx: "#E412C2" }));
    els.push(T("Mezcla tus canciones como un DJ", H * 0.34, { size: 52 * u, weight: 700, effect: "none" }));
    els.push(make("phone", { src: SHOTS[3], h: H * 0.48, w: H * 0.48 * 0.48, y: H * 0.66, anim: "up" }));
    els.push(make("image", { src: "/img/saoko-star.webp", w: 150 * u, h: 150 * u, x: W * 0.84, y: H * 0.92, name: "Logo SAOKO", anim: "pop" }));
  } else if (id === "money") {
    doc.bg = { ...doc.bg, type: "gradient", c1: "#06301F", c2: "#0F0A1A", angle: 180 };
    els.push(make("image", { src: "/img/saoko-star.webp", w: 170 * u, h: 170 * u, y: H * 0.1, name: "Logo SAOKO", anim: "pop" }));
    els.push(T("Escucha música\ny GANA DINERO", H * 0.27, { size: 104 * u, font: "Montserrat", color: "#FFFFFF", effect: "shadow" }));
    els.push(T("Videos · Minijuegos · Encuestas · Amigos", H * 0.41, { size: 40 * u, weight: 700, effect: "none", color: "#C6FF3D" }));
    els.push(make("shape", { shape: "pill", w: W * 0.7, h: 150 * u, y: H * 0.58, fill: "#C6FF3D", anim: "zoom" }));
    els.push(T("Retira a PayPal", H * 0.58, { size: 64 * u, color: "#0F0A1A", effect: "none", w: W * 0.66 }));
    els.push(make("qr", { w: 260 * u, y: H * 0.8, anim: "pop" }));
  } else if (id === "lyricclip") {
    doc.bg = { ...doc.bg, type: "gradient", c1: "#120626", c2: "#5B1A8C", angle: 200, dim: 20 };
    els.push(make("image", { src: "/img/saoko-wordmark-white.png", keepRatio: true, w: 300 * u, h: 90 * u, y: H * 0.06, name: "Nombre SAOKO", anim: "fade" }));
    els.push(make("image", { src: null, w: 620 * u, h: 620 * u, y: H * 0.3, radius: 8, name: "Portada", anim: "zoom" }));
    els.push(T("Nombre de la canción", H * 0.52, { size: 64 * u, weight: 800, effect: "none" }));
    els.push(T("Artista", H * 0.57, { size: 44 * u, weight: 600, effect: "none", color: "#C9BCE8" }));
    els.push(make("lyric", { y: H * 0.75, w: W * 0.88, h: 420 * u, size: 70 * u, anim: "fade" }));
  } else if (id === "cover") {
    doc.bg = { ...doc.bg, type: "gradient", c1: "#E412C2", c2: "#2A0F4A", angle: 135 };
    els.push(T("TÍTULO", H * 0.42, { size: 520, font: "Anton", weight: 400, effect: "3d", fx: "#2A0F4A", w: W * 0.9 }));
    els.push(T("Artista", H * 0.62, { size: 180, weight: 800, effect: "none" }));
    els.push(make("image", { src: "/img/saoko-star.webp", w: 260, h: 260, x: W * 0.9, y: H * 0.9, name: "Logo SAOKO", anim: "none" }));
  }
  for (const e of els) { if (e.src) loadImage(e.src); doc.els.push(e); }
  doc.els.forEach((e, i) => (e.delay = Math.min(i * 0.3, 3)));
  sel = null;
  formatsBar(); layout(); panel(); videoPanel(); commit();
  // Las fuentes llegan un instante después: se vuelve a dibujar y se saca de las zonas que tapan las redes.
  Promise.all([document.fonts.ready, ...doc.els.filter((e) => e.src).map((e) => loadImage(e.src))]).then(() => {
    draw(ctx, null, false);
    if (fitSafe()) commit();
    redraw();
  });
}
document.querySelectorAll("[data-tpl]").forEach((b) => (b.onclick = () => {
  if (doc.els.length && !confirm("¿Reemplazar lo que tienes por la plantilla? (Puedes deshacer)")) return;
  template(b.dataset.tpl);
}));

// ------------------------------------------------------------------ vista previa
$("cPlay").onclick = () => {
  if (playing) return stopPlay();
  const a = audioKey ? new Audio(audioKey) : null;
  if (a) { a.currentTime = doc.audioStart; a.play().catch(() => {}); }
  playing = { start: performance.now(), audio: a };
  $("cPlay").innerHTML = '<span class="icon">stop</span>Detener';
  const loop = () => {
    if (!playing) return;
    const t = (performance.now() - playing.start) / 1000;
    if (t > doc.duration) return stopPlay();
    draw(ctx, t, false);
    playing.raf = requestAnimationFrame(loop);
  };
  loop();
};
function stopPlay() {
  if (!playing) return;
  cancelAnimationFrame(playing.raf);
  playing.audio?.pause();
  playing = null;
  $("cPlay").innerHTML = '<span class="icon">play_arrow</span>Vista previa';
  redraw();
}

// ------------------------------------------------------------------ exportar
function modal(title, html) {
  $("cModalTitle").textContent = title;
  $("cModalBody").innerHTML = html;
  $("cModal").classList.add("on");
  $("cModalBody").querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => $("cModal").classList.remove("on")));
}
function download(blob, ext) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `saoko-${doc.fmt}-${Date.now()}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

$("cExportImg").onclick = () => {
  modal("Exportar imagen", `
    <div class="field"><label>Formato</label><div class="opts" id="cFmt"><button data-v="png" class="on">PNG</button><button data-v="jpeg">JPG</button><button data-v="webp">WebP</button></div></div>
    <div class="field"><label>Resolución</label><div class="opts" id="cScale"><button data-v="1" class="on">${doc.w} × ${doc.h}</button>${doc.w * 2 <= 8000 && doc.h * 2 <= 8000 ? `<button data-v="2">${doc.w * 2} × ${doc.h * 2}</button>` : ""}</div></div>
    <div class="field"><label><span><input type="checkbox" id="cAllFmt"> También en Historia, Post, Retrato y YouTube (adapta la misma pieza a cada red)</span></label></div>
    <div class="row2"><button class="btn btn-soft" data-close type="button">Cancelar</button><button class="btn btn-accent" id="cGoImg" type="button"><span class="icon">download</span>Descargar</button></div>`);
  let fmt = "png", sc = 1;
  const opt = (id, fn) => $(id).querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { $(id).querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); fn(b.dataset.v); }));
  opt("cFmt", (v) => (fmt = v)); opt("cScale", (v) => (sc = +v));
  $("cGoImg").onclick = async () => {
    await document.fonts.ready;
    const all = $("cAllFmt").checked;
    const list = [doc, ...(all ? FORMATS.filter((f) => ["story", "post", "portrait", "youtube"].includes(f.id) && f.id !== doc.fmt).map((f) => resized(doc, f.w, f.h, f.id)) : [])];
    const keep = doc;
    for (const d of list) {
      doc = d;
      const c = document.createElement("canvas");
      c.width = doc.w * sc; c.height = doc.h * sc;
      const x = c.getContext("2d");
      if (fmt === "jpeg") { x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); }
      x.scale(sc, sc);
      draw(x, null, false);
      const b = await new Promise((ok) => c.toBlob(ok, "image/" + fmt, 0.95));
      if (b) download(b, fmt === "jpeg" ? "jpg" : fmt);
      await new Promise((ok) => setTimeout(ok, 350)); // el navegador baja uno por uno
    }
    doc = keep;
    $("cModal").classList.remove("on");
  };
};

function videoType() {
  const list = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return list.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || null;
}
$("cExportVid").onclick = () => {
  const type = videoType();
  if (!type) return modal("Exportar video", `<p>Tu navegador no puede grabar video. Usa Chrome o Edge en la computadora.</p><div class="row2"><button class="btn btn-soft" data-close type="button">Cerrar</button></div>`);
  const mp4 = type.startsWith("video/mp4");
  modal("Exportar video", `
    <p class="hint">Se graba en tiempo real: ${doc.duration} s${audioKey ? ", con la canción" : ""}. Deja esta pestaña abierta mientras tanto.</p>
    <div class="field"><label>Calidad</label><div class="opts" id="cVq"><button data-v="720">720p</button><button data-v="1080" class="on">1080p</button></div></div>
    <p class="hint">Formato: <b>${mp4 ? "MP4" : "WebM"}</b>${mp4 ? " (sirve para Instagram, TikTok, WhatsApp y YouTube)." : ". Tu navegador no graba MP4: WebM sirve en YouTube y TikTok web; para Instagram conviértelo a MP4 o usa Chrome actualizado."}</p>
    <div class="progress"><i id="cVp"></i></div>
    <div class="row2"><button class="btn btn-soft" data-close type="button">Cancelar</button><button class="btn btn-accent" id="cGoVid" type="button"><span class="icon">movie</span>Grabar</button></div>`);
  let q = 1080;
  $("cVq").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { $("cVq").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); q = +b.dataset.v; }));
  $("cGoVid").onclick = async () => {
    $("cGoVid").disabled = true;
    await document.fonts.ready;
    // El lado corto queda en 720 o 1080 (los videos de 3000 px no los aceptan las redes).
    const k = Math.min(1, q / Math.min(doc.w, doc.h));
    const c = document.createElement("canvas");
    c.width = Math.round(doc.w * k / 2) * 2; c.height = Math.round(doc.h * k / 2) * 2;
    const x = c.getContext("2d");
    const stream = c.captureStream(30);
    let audio = null, actx = null;
    if (audioKey) {
      audio = new Audio(audioKey);
      actx = new AudioContext();
      const src = actx.createMediaElementSource(audio);
      const dest = actx.createMediaStreamDestination();
      src.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      audio.currentTime = doc.audioStart;
    }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: q >= 1080 ? 10_000_000 : 6_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((ok) => (rec.onstop = ok));
    const paint = (t) => { x.setTransform(c.width / doc.w, 0, 0, c.height / doc.h, 0, 0); if (doc.bg.type === "transparent") { x.fillStyle = "#000"; x.fillRect(0, 0, doc.w, doc.h); } draw(x, t, false); };
    paint(0);
    rec.start(250);
    if (audio) await audio.play().catch(() => {});
    const t0 = performance.now();
    await new Promise((ok) => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        paint(Math.min(t, doc.duration));
        const bar = $("cVp"); if (bar) bar.style.width = Math.min(100, (t / doc.duration) * 100) + "%";
        if (t >= doc.duration) return ok();
        requestAnimationFrame(tick);
      };
      tick();
    });
    rec.stop();
    await done;
    audio?.pause(); actx?.close();
    download(new Blob(chunks, { type: type.split(";")[0] }), mp4 ? "mp4" : "webm");
    $("cModal").classList.remove("on");
  };
};

// ------------------------------------------------------------------ proyectos guardados
// Se guardan en este navegador (IndexedDB aguanta fotos grandes; el almacenamiento normal no).
function idb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open("saoko-studio", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("projects", { keyPath: "id" });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
async function store(mode, fn) {
  const db = await idb();
  return new Promise((ok, no) => {
    const tx = db.transaction("projects", mode), st = tx.objectStore("projects");
    const req = fn(st);
    tx.oncomplete = () => ok(req?.result); tx.onerror = () => no(tx.error);
  });
}
let projectId = null, projectName = "";
function thumb() {
  const c = document.createElement("canvas"), k = 240 / Math.max(doc.w, doc.h);
  c.width = Math.round(doc.w * k); c.height = Math.round(doc.h * k);
  const x = c.getContext("2d"); x.scale(k, k); draw(x, null, false);
  return c.toDataURL("image/jpeg", 0.7);
}
async function saveProject(asNew = false) {
  if (!projectId || asNew) {
    const n = prompt("Nombre del proyecto", projectName || (doc.els.find((e) => e.type === "text")?.text.split("\n")[0] || "Mi pieza").slice(0, 40));
    if (n === null) return;
    projectName = n.trim() || "Mi pieza"; projectId = "p" + Date.now();
  }
  try {
    await store("readwrite", (st) => st.put({ id: projectId, name: projectName, at: Date.now(), thumb: thumb(), doc }));
    toast("Guardado: " + projectName);
  } catch (e) { toast("No se pudo guardar (¿el navegador está en modo incógnito?)"); }
}
async function openProjects() {
  let list = [];
  try { list = (await store("readonly", (st) => st.getAll())) || []; } catch (e) {}
  list.sort((a, b) => b.at - a.at);
  modal("Mis proyectos", (list.length ? `<div class="plist">${list.map((p) => `<div class="pitem" data-id="${p.id}"><img src="${p.thumb}" alt=""><b>${esc(p.name)}</b><small>${new Date(p.at).toLocaleString("es")} · ${p.doc.w}×${p.doc.h}</small><div class="row2"><button class="btn btn-accent" data-open type="button">Abrir</button><button class="btn btn-soft" data-del type="button" title="Borrar"><span class="icon">delete</span></button></div></div>`).join("")}</div>` : `<p class="hint">Todavía no guardaste ningún proyecto. Usa «Guardar» (o Ctrl+S) y aparece aquí.</p>`) +
    `<p class="hint">Se guardan en este navegador, con fotos y todo. La canción no se guarda: vuelve a elegirla al abrir.</p><div class="row2"><button class="btn btn-soft" data-close type="button">Cerrar</button>${projectId ? `<button class="btn btn-soft" id="cSaveAs" type="button">Guardar como copia</button>` : ""}</div>`);
  if ($("cSaveAs")) $("cSaveAs").onclick = () => { $("cModal").classList.remove("on"); saveProject(true); };
  $("cModalBody").querySelectorAll(".pitem").forEach((row) => {
    const p = list.find((x) => x.id === row.dataset.id);
    row.querySelector("[data-open]").onclick = () => {
      stopPlay(); undoStack = []; redoStack = [];
      projectId = p.id; projectName = p.name;
      restore(JSON.stringify({ doc: p.doc, sel: null }));
      videoPanel(); $("cModal").classList.remove("on");
    };
    row.querySelector("[data-del]").onclick = async () => {
      if (!confirm("¿Borrar «" + p.name + "»? No se puede deshacer.")) return;
      await store("readwrite", (st) => st.delete(p.id));
      if (projectId === p.id) projectId = null;
      openProjects();
    };
  });
}
function toast(t) {
  let el = $("cToast");
  if (!el) { el = document.createElement("div"); el.id = "cToast"; el.className = "ctoast"; document.body.appendChild(el); }
  el.textContent = t; el.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 2200);
}

// Botones nuevos de la barra de abajo.
function footState() {
  $("cSafe").classList.toggle("on", safeOn);
  $("cSafe").title = safeZones().length ? "Muestra lo que tapan los botones de Instagram, TikTok y YouTube" : "Este formato no tiene zonas tapadas";
  redraw();
}
(function foot() {
  const f = document.querySelector(".cfoot");
  const b = (id, icon, text, title) => `<button id="${id}" type="button" title="${title}"><span class="icon">${icon}</span>${text}</button>`;
  f.insertAdjacentHTML("afterbegin", b("cProjects", "folder_open", "Proyectos", "Mis proyectos guardados") + b("cSave", "save", "Guardar", "Guardar (Ctrl+S)"));
  $("cPlay").insertAdjacentHTML("beforebegin", b("cSafe", "shield", "Zonas seguras", "") + `<span class="zoom"><button id="cZoomOut" type="button" title="Alejar"><span class="icon">zoom_out</span></button><button id="cZoomFit" type="button" title="Ajustar a la pantalla">Ajustar</button><button id="cZoomIn" type="button" title="Acercar (Ctrl + rueda)"><span class="icon">zoom_in</span></button></span>`);
  $("cProjects").onclick = openProjects;
  $("cSave").onclick = () => saveProject();
  $("cSafe").onclick = () => { safeOn = !safeOn; footState(); };
  $("cZoomIn").onclick = () => setZoom(zoom * 1.25);
  $("cZoomOut").onclick = () => setZoom(zoom / 1.25);
  $("cZoomFit").onclick = () => setZoom(1);
  $("cWrap").addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
  const dl = document.createElement("datalist"); dl.id = "cSwatches";
  dl.innerHTML = BRAND_SW.map((c) => `<option value="${c.toLowerCase()}">`).join("");
  document.body.appendChild(dl);
})();
var zoom = 1;
function setZoom(z) {
  zoom = Math.min(6, Math.max(0.5, z));
  $("cWrap").classList.toggle("zoomed", zoom > 1.001);
  $("cZoomFit").textContent = zoom === 1 ? "Ajustar" : Math.round(zoom * 100) + " %";
  layout();
}

// ------------------------------------------------------------------ pestañas
function showCreator() {
  document.body.classList.remove("editing");
  document.body.classList.add("creating");
  $("tabCreator").classList.add("on");
  $("tabGallery").classList.remove("on"); $("tabEditor").classList.remove("on");
  layout();
}
$("tabCreator").onclick = showCreator;
for (const id of ["tabGallery", "tabEditor"]) $(id).addEventListener("click", () => { stopPlay(); document.body.classList.remove("creating"); $("tabCreator").classList.remove("on"); });

// ------------------------------------------------------------------ arranque
(function start() {
  let saved = null;
  try { saved = sessionStorage.getItem("saoko-creator"); } catch (e) {}
  if (saved) { try { restore(saved); } catch (e) { saved = null; } }
  if (!saved) { doc = newDoc(); template("app"); undoStack = []; }
  formatsBar(); panel(); videoPanel(); layers();
  // SAOKO Studio abre en el Creador, salvo que el enlace pida un teléfono 3D (#modelo=…).
  if (!document.body.classList.contains("editing")) showCreator();
  document.fonts.ready.then(redraw);
})();
