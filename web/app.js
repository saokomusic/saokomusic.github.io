// SAOKO Web. Seguridad: nada de lo que llega de internet se escribe como HTML (todo pasa por h(),
// que crea texto), los enlaces de imágenes solo pueden ser https y la página no se puede meter en otra.
(function () {
  "use strict";
  if (window.top !== window.self) { document.documentElement.textContent = ""; try { window.top.location = window.self.location.href; } catch (e) { /* otra página nos encerró */ } return; }

  // ---------------------------------------------------------------- Base
  const $ = (id) => document.getElementById(id), body = document.body, main = $("main");
  const meta = (n) => document.querySelector(`meta[name="${n}"]`).content;
  const API = meta("saoko-url"), KEY = meta("saoko-key"), ready = !API.startsWith("__");
  // PKCE: al volver de Google la sesión nunca viaja escrita en la dirección.
  const sb = ready && window.supabase ? window.supabase.createClient(API, KEY, { auth: { flowType: "pkce" } }) : null;

  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem("saoko_" + k)); return v ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("saoko_" + k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } },
    del(k) { try { localStorage.removeItem("saoko_" + k); } catch (e) { /* bloqueado */ } },
  };
  const locale = (navigator.language || "es-EC").split("-");
  const DEF = { accent: "lime", motion: true, glow: true, autoplay: true, history: true, remember: true, lyr: 21, off: 0, hl: "es", gl: /^[A-Za-z]{2}$/.test(locale[1] || "") ? locale[1].toUpperCase() : "EC", start: "home", fade: 4, skipFade: true, mini: "cristal" };
  const set = { ...DEF, ...store.get("set", {}) };
  const S = { user: null, session: null, lib: null, ops: [], liked: new Set(), queue: [], i: -1, repeat: 0, shuffle: false, tab: "lyr", lyr: null, rel: null, nav: 0 };

  const safe = (u) => typeof u === "string" && /^https:\/\//.test(u) ? u : "";
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "css") for (const c in v) e.style.setProperty(c, v[c]);
      else if (k === "value" || k === "checked" || k === "muted") e[k] = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...kids.flat(9).filter((x) => x != null && x !== false));
    return e;
  }
  const P = {
    wave: "M4 10v4M8 6.5v11M12 3v18M16 7v10M20 10v4", home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L21 21", radio: "M4 9h16v11H4zM7 9l10-6M8 12.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM14 13h3M14 16h3",
    ai: "M12 3l2.2 6.3L21 12l-6.8 2.7L12 21l-2.2-6.3L3 12l6.8-2.7z", lib: "M4 4v16M9 4v16M14 5l5 15", heart: "M12 20.5S3.5 15.6 3.5 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.4c0 6.2-8.5 11.1-8.5 11.1z", clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2", chart: "M5 20v-7M12 20V4M19 20v-11", disc: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
    gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12a7 7 0 0 0-.1-1.3l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.3-1.3L14 3h-4l-.3 2.5a7 7 0 0 0-2.3 1.3l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.6l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.3 1.3L10 21h4l.3-2.5a7 7 0 0 0 2.3-1.3l2.3 1 2-3.4-2-1.5c.1-.4.1-.9.1-1.3z",
    play: "M8 5v14l11-7z", pause: "M8 5v14M16 5v14", next: "M6 5l9 7-9 7zM18 5v14", prev: "M18 5l-9 7 9 7zM6 5v14", shuf: "M3 6h4l10 12h4M3 18h4l3-3.6M14 9.600l3-3.600h4M18 3l3 3-3 3M18 15l3 3-3 3", rep: "M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3", vol: "M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6", mute: "M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4",
    more: "M12 5h.01M12 12h.01M12 19h.01", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6L6 18", up: "M6 15l6-6 6 6", share: "M12 15V3M8 7l4-4 4 4M5 12v8h14v-8", chat: "M4 5h16v11H10l-5 4v-4H4z", mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4", user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0", shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5", brush: "M14 4l6 6-8 8H6v-6zM11 7l6 6", key: "M3 7h18v11H3zM7 11h.01M11 11h.01M15 11h.01M8 15h8", moon: "M20 14A8.500 8.500 0 0 1 10 4a8.500 8.500 0 1 0 10 10z", flag: "M5 21V4h12l-2 4 2 4H5", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13", send: "M4 12L20 4l-5 16-3-7z", list: "M4 6h16M4 12h10M4 18h10M18 14v6M15 17h6", img: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9h.01", info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01",
  };
  function icon(n, fill) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", fill ? "i f" : "i"); s.setAttribute("aria-hidden", "true");
    p.setAttribute("d", P[n]); if (n === "more" || n === "pause") p.setAttribute("stroke-width", "3.4"); s.append(p); return s;
  }
  const art = (n) => h("img", { class: "art3", src: `img/${n}.webp`, alt: "" });
  const pic = (u, cls) => { const e = h("img", { src: safe(u) || "img/nota.webp", alt: "", loading: "lazy", class: cls, referrerpolicy: "no-referrer" }); e.addEventListener("error", () => { e.src = "img/nota.webp"; }, { once: true }); return e; };
  const btn = (t, f, o = {}) => h("button", { class: "btn " + (o.cls || ""), type: "button", onclick: f }, o.icon && icon(o.icon, o.fill), t);
  const round = (n, label, f, cls) => h("button", { class: "round " + (cls || ""), type: "button", "aria-label": label, title: label, onclick: f }, icon(n, n === "play" || n === "next" || n === "prev"));
  const time = (s) => { s = Math.max(0, Math.floor(s || 0)); const m = Math.floor(s / 60); return (m > 59 ? Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
  const ago = (d) => { const m = Math.max(0, (Date.now() - Date.parse(d)) / 60000); return m < 1 ? "ahora" : m < 60 ? `hace ${Math.floor(m)} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : `hace ${Math.floor(m / 1440)} d`; };
  function toast(t) { const e = h("div", null, t); $("toasts").append(e); setTimeout(() => e.remove(), 3200); }

  async function call(fn, data) {
    if (!ready) throw new Error("SAOKO Web aún no está conectada.");
    let r;
    try {
      r = await fetch(`${API}/functions/v1/${fn}`, { method: "POST", headers: { "content-type": "application/json", apikey: KEY, authorization: "Bearer " + (S.session?.access_token || KEY) }, body: JSON.stringify(data), signal: AbortSignal.timeout(20000) });
    } catch (e) { throw new Error("No hay conexión. Revisa tu internet e intenta otra vez."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.code === "NOT_FOUND" ? "Esta parte se está actualizando. Vuelve en un rato." : j.message || "No se pudo conectar"), { status: r.status });
    return j;
  }
  const cat = (data) => call("web", { hl: set.hl, gl: set.gl, ...data });

  // ---------------------------------------------------------------- Ventanas y menús
  function win(title, ...kids) {
    const last = document.activeElement;
    const close = () => { v.remove(); document.removeEventListener("keydown", esc); last?.focus?.(); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    const v = h("div", { class: "veil", onclick: (e) => { if (e.target === v) close(); } }, h("div", { class: "win", role: "dialog", "aria-modal": true, "aria-label": title }, h("h2", null, title), ...kids));
    body.append(v); document.addEventListener("keydown", esc);
    v.querySelector("input, textarea, button")?.focus();
    return close;
  }
  function sure(title, text, yes, f) { const c = win(title, h("p", { class: "muted" }, text), h("div", { class: "chips" }, btn(yes, () => { c(); f(); }, { cls: "bad" }), btn("Cancelar", () => c()))); }
  let menuEl = null;
  function closeMenu() { menuEl?.remove(); menuEl = null; }
  function menu(ev, items) {
    closeMenu();
    const r = ev.currentTarget.getBoundingClientRect(), x = ev.clientX || r.left, y = ev.clientY || r.bottom;
    menuEl = h("div", { class: "menu", role: "menu" }, items.filter(Boolean).map(([ic, t, f]) => h("button", { role: "menuitem", type: "button", onclick: () => { closeMenu(); f(); } }, icon(ic), h("span", { class: "cut" }, t))));
    body.append(menuEl);
    menuEl.style.left = Math.max(8, Math.min(x, innerWidth - menuEl.offsetWidth - 8)) + "px";
    menuEl.style.top = Math.max(8, Math.min(y, innerHeight - menuEl.offsetHeight - 8)) + "px";
    ev.stopPropagation();
  }
  document.addEventListener("click", (e) => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); });

  // ---------------------------------------------------------------- Cuenta
  function login(why) {
    if (!sb) return toast("SAOKO Web aún no está conectada.");
    const err = h("div", { class: "err", role: "alert" });
    const mail = h("input", { class: "field", type: "email", placeholder: "Correo", autocomplete: "email", "aria-label": "Correo" }), pass = h("input", { class: "field", type: "password", placeholder: "Contraseña", autocomplete: "current-password", "aria-label": "Contraseña" });
    const social = (p, t, cls) => btn(t, async () => { const r = await sb.auth.signInWithOAuth({ provider: p, options: { redirectTo: location.origin + "/web/" } }); if (r.error) err.textContent = "No se pudo abrir. Intenta otra vez."; }, { cls });
    const go = btn("Entrar", async () => {
      if (!mail.value.trim() || !pass.value) { err.textContent = "Escribe tu correo y tu contraseña."; return; }
      go.disabled = true; const r = await sb.auth.signInWithPassword({ email: mail.value.trim(), password: pass.value }); go.disabled = false; pass.value = "";
      if (r.error) { err.textContent = r.error.status === 429 ? "Demasiados intentos. Espera unos minutos." : "Correo o contraseña incorrectos."; return; }
      close();
    });
    pass.addEventListener("keydown", (e) => { if (e.key === "Enter") go.click(); });
    const close = win("Tu Cuenta SAOKO", h("p", { class: "muted" }, why || "La misma de la app: tus favoritas y tus listas aparecen aquí. Si no tienes, se crea sola al entrar con Google."), social("google", "Continuar con Google", "go"), social("spotify", "Continuar con Spotify"), h("p", { class: "muted" }, "o con tu correo"), mail, pass, err, go, h("button", { class: "link", type: "button", onclick: () => close() }, "Ahora no"));
  }
  const need = (why) => { if (S.user) return true; login(why); return false; };
  const myName = () => { const m = S.user?.user_metadata || {}; return String(m.display_name || m.full_name || m.name || S.user?.email?.split("@")[0] || "SAOKO"); };
  const face = (name, url) => safe(url) ? pic(url, "avatar") : h("span", { class: "avatar" }, (name || "S").charAt(0).toUpperCase());

  async function loadLib() {
    S.lib = null; S.ops = []; S.liked = new Set();
    if (S.user) try {
      const r = await call("web", { action: "library_get" });
      S.lib = r.library; S.ops = r.pending || [];
      (S.lib?.liked || []).forEach((x) => S.liked.add(x.id));
      S.ops.forEach((o) => o.type === "like" ? S.liked.add(o.song.id) : o.type === "unlike" && S.liked.delete(o.song.id));
    } catch (e) { toast(e.message); }
    drawBar();
  }
  const likedList = () => {
    let l = (S.lib?.liked || []).slice();
    S.ops.forEach((o) => { if (o.type === "like" && !l.some((x) => x.id === o.song.id)) l.unshift(o.song); if (o.type === "unlike") l = l.filter((x) => x.id !== o.song.id); });
    return l;
  };
  const slim = (s) => ({ id: s.id, title: s.title, artist: s.artist || "", thumb: s.thumb || "", dur: s.dur || 0 });
  async function like(s) {
    if (s.src) return toast("Las radios aún no se guardan desde la web.");
    if (!need("Inicia sesión para guardar tus favoritas.")) return;
    const on = !S.liked.has(s.id), type = on ? "like" : "unlike", o = { type, song: slim(s) }, paint = (x) => { x ? S.liked.add(s.id) : S.liked.delete(s.id); drawBar(); };
    paint(on); S.ops.push(o); // se marca al instante; si no se pudo guardar, vuelve atrás
    try { await call("web", { action: "op", op: o }); toast(on ? "En tus favoritas. Llega a tu teléfono al abrir SAOKO." : "Quitada de favoritas"); } catch (e) { S.ops = S.ops.filter((x) => x !== o); paint(!on); toast("No se guardó: " + e.message); }
  }
  function addTo(s) {
    if (s.src || !need("Inicia sesión para usar tus listas.")) return;
    const ls = S.lib?.playlists || [];
    const close = win("Agregar a una lista", ls.length ? ls.map((p) => btn(p.name, async () => { try { await call("web", { action: "op", op: { type: "playlist_add", song: slim(s), playlist: p.id } }); if (!p.songs.some((x) => x.id === s.id)) p.songs.push(slim(s)); close(); toast("Agregada a " + p.name); } catch (e) { toast(e.message); } })) : h("p", { class: "muted" }, "Crea una lista en la app y ábrela una vez con internet: aparecerá aquí."), h("button", { class: "link", type: "button", onclick: () => close() }, "Cerrar"));
  }
  async function share(s) {
    const url = `https://saokomusic.com/web/#v=${s.id}&t=${encodeURIComponent(s.title)}&a=${encodeURIComponent(s.artist || "")}`;
    try { if (navigator.share) await navigator.share({ title: s.title, text: `${s.title} · ${s.artist}`, url }); else { await navigator.clipboard.writeText(url); toast("Enlace copiado"); } } catch (e) { /* cancelado */ }
  }
  const songMenu = (ev, s) => menu(ev, [
    ["play", "Reproducir a continuación", () => insert(s, true)], ["list", "Agregar a la cola", () => insert(s, false)],
    !s.src && ["radio", "Iniciar radio", () => playRadio(s)], !s.src && ["heart", S.liked.has(s.id) ? "Quitar de favoritas" : "Agregar a favoritas", () => like(s)], !s.src && ["plus", "Agregar a una lista", () => addTo(s)],
    s.artists?.[0]?.id && ["user", "Ir a " + s.artists[0].name, () => go("browse/" + s.artists[0].id)], s.album?.id && ["disc", "Ir al álbum", () => go("browse/" + s.album.id)], !s.src && ["share", "Compartir", () => share(s)],
  ]);

  // ---------------------------------------------------------------- Reproductor
  // Canciones: el reproductor oficial de YouTube, dentro del panel. Radios: audio propio.
  let yt = null, ytOk = false, waiting = null, playing = false, vol = store.get("vol", 80), muted = false, lost = 0, sleepAt = 0, sleepT = 0;
  const audio = new Audio(); audio.preload = "none";
  const cur = () => S.queue[S.i], own = () => !!cur()?.src;
  // Dos reproductores oficiales que se turnan: uno suena y el otro espera callado con la siguiente ya preparada.
  // Nunca suenan los dos a la vez (lo prohíben las reglas de YouTube): el que sale se para en cuanto el otro arranca.
  let other = null, otherOk = false, cued = "", incoming = null, pick = null;
  const wait = store.get("wait", { cue: .5, load: 1 }); // segundos que tarda en arrancar una canción aquí (ya descargada o sin descargar)
  const player = (id, ready) => {
    const p = new window.YT.Player(id, { host: "https://www.youtube-nocookie.com", width: "100%", height: "100%", playerVars: { playsinline: 1, rel: 0, controls: 0, disablekb: 1, iv_load_policy: 3, hl: set.hl, origin: location.origin }, events: {
      onReady() { ready(); },
      onStateChange(e) {
        if (p !== yt) { // el que espera: descarga y se queda en pausa antes de sonar
          if (incoming?.sent) { if (e.data === 1) arrive(); } else if (e.data === 3 || e.data === 1) cued ? p.pauseVideo() : p.stopVideo();
          return;
        }
        if (e.data === 3 && playing && !loading && pos() > 3 && Date.now() - sought > 4000) setTimeout(() => { if (p === yt && p.getPlayerState() === 3 && Date.now() - sought > 4000) stalls.push(Date.now()); }, 700);
        if (own()) return; if (e.data === 1) { lost = 0; loading = false; state(true); } else if (e.data === 2) state(false); else if (e.data === 0) ended();
      },
      onError() { if (p !== yt) { cued = ""; if (incoming?.sent) giveUp(); } else if (!own()) skipBad(); },
    } });
    return p;
  };
  window.onYouTubeIframeAPIReady = () => {
    yt = player("yt", () => { ytOk = true; setVol(); if (waiting) { yt.loadVideoById(waiting); waiting = null; } other = player("yt2", () => { otherOk = true; }); other.getIframe().classList.add("idle"); });
  };
  // Detector de internet lento: lo que dice el navegador, lo que tardan aquí las canciones y los cortes recientes.
  let sought = 0; const stalls = [];
  const NET = [{ t: "Buena", s: 20 }, { t: "Justa", s: 45 }, { t: "Lenta", s: 90 }];
  function net() {
    const c = navigator.connection || {}, cuts = stalls.filter((x) => Date.now() - x < 240000).length;
    if (/2g/.test(c.effectiveType || "") || (c.downlink > 0 && c.downlink < .7) || wait.load > 4 || cuts > 1) return NET[2];
    return c.effectiveType === "3g" || (c.downlink > 0 && c.downlink < 1.6) || c.saveData || wait.load > 2 || cuts ? NET[1] : NET[0];
  }
  function prepare(id) { cued = id; other.setVolume(0); other.loadVideoById(id); }
  function swap() { const p = yt; yt = other; other = p; yt.getIframe().classList.remove("idle"); p.getIframe().classList.add("idle"); p.stopVideo(); cued = ""; }
  /** Cambia a [s] con el otro reproductor: la que suena baja mientras la nueva carga. false = no se puede así. */
  function handOver(s, left, queue) {
    if (!otherOk || !s || s.src || own() || !playing || loading || leaving || incoming || !set.fade) return false;
    const auto = left != null, need = cued === s.id ? wait.cue : wait.load, dur = auto ? Math.max(.1, left) : Math.max(.7, need);
    incoming = { s, queue, auto, len: dur, ramp: auto ? Math.min(set.fade, len() / 3) : dur, from: auto ? 1 : gain, t: 0, at: auto ? 0 : dur - need, sent: 0 };
    if (!auto) drawBar(); // se ve la elegida al instante, aunque aún esté cargando
    return true;
  }
  function request() { const n = incoming; n.sent = performance.now(); n.cue = cued === n.s.id; other.setVolume(0); n.cue ? other.playVideo() : other.loadVideoById(n.s.id); }
  function arrive() {
    const n = incoming, k = n.cue ? "cue" : "load"; incoming = null;
    wait[k] = Math.max(.2, Math.min(6, wait[k] * .5 + (performance.now() - n.sent) / 2000)); store.set("wait", wait);
    gain = 0; swap(); if (n.queue) S.queue = n.queue; S.i = Math.max(0, S.queue.indexOf(n.s)); lost = 0; start(n.auto ? true : "skip", true);
  }
  function giveUp() { const n = incoming; incoming = null; other.stopVideo(); if (n.queue) S.queue = n.queue; S.i = Math.max(0, S.queue.indexOf(n.s)); start(true); }
  function cancel() { if (!incoming) return; const s = incoming.sent; incoming = null; if (s) { cued = ""; other.stopVideo(); } drawBar(); }
  function loadYt() { if (loadYt.on) return; loadYt.on = true; document.head.append(h("script", { src: "https://www.youtube.com/iframe_api" })); }
  audio.addEventListener("playing", () => { lost = 0; loading = false; state(true); }); audio.addEventListener("pause", () => { if (own()) state(false); }); audio.addEventListener("ended", () => { if (own()) ended(); }); audio.addEventListener("error", () => { if (own() && audio.getAttribute("src")) { if (cur().live) { state(false); toast("Esta radio no responde ahora. Prueba otra."); } else skipBad(); } });
  function skipBad() { if (++lost > 3 || S.i >= S.queue.length - 1) { state(false); toast("Esta canción no se puede reproducir aquí."); return; } toast("No se puede reproducir aquí. Pasamos a la siguiente."); setTimeout(() => next(true), 900); }
  function state(on) { playing = on; const b = $("pp"); if (b) { b.replaceChildren(icon(on ? "pause" : "play", !on)); b.setAttribute("aria-label", on ? "Pausar" : "Reproducir"); } if ("mediaSession" in navigator) navigator.mediaSession.playbackState = on ? "playing" : "paused"; }
  // Fundido normal: la que termina pierde volumen y la siguiente entra subiendo, con los mismos segundos.
  // Hay un solo reproductor de YouTube (sus reglas no permiten dos a la vez): una sale y luego entra la otra.
  // La subida se cuenta con el reloj, no con el tiempo de la canción: mientras carga, YouTube aún da el de la anterior.
  let gain = 1, rise = 0, riseLen = 0, loading = false, leaving = null, last = 0;
  function setVol() { const v = muted ? 0 : vol * Math.pow(gain, .55); audio.volume = v / 100; if (ytOk) yt.setVolume(Math.round(v)); }
  function enter(secs) { riseLen = secs; rise = 0; gain = secs ? 0 : 1; setVol(); }
  function fade() {
    const now = performance.now(), dt = Math.min(1.5, (now - last) / 1000); last = now;
    let g = 1; const s = cur();
    if (incoming) {
      const n = incoming; n.t += dt; if (!n.sent && n.t >= n.at) request();
      if (n.t > n.len + (other.getPlayerState?.() === 3 ? 15 : 6)) return giveUp(); // el otro reproductor no arrancó
      g = Math.max(0, Math.min(n.from, (n.len - n.t) / n.ramp * n.from));
    } else if (leaving) { leaving.t += dt; g = Math.max(0, leaving.from * (1 - leaving.t / leaving.len)); if (!g) return leave(); } else {
      if (loading) return;
      if (riseLen) { rise += dt; if (rise < riseLen && set.fade > 0) g = rise / riseLen; else riseLen = 0; }
      if (s && !s.live && set.fade > 0) { const d = len(), f = Math.min(set.fade, d / 3), left = d - tail() - pos(); if (d > 0 && left < f) g = Math.min(g, Math.max(0, left) / f); }
      if (s && !own() && otherOk && S.repeat !== 2) ahead(s);
    }
    if (g !== gain) { gain = g; setVol(); }
  }
  /** Segundos del final que se saltan: la siguiente entra antes, sin esperar el silencio con que acaban muchas canciones. */
  function tail() { const n = S.queue[nextIndex()]; return set.fade && otherOk && S.repeat !== 2 && !own() && n && !n.src ? Math.min(4, set.fade / 2, len() / 10) : 0; }
  /** Descarga la siguiente 20 s antes (45 o 90 con internet justo o lento) y la arranca con el tiempo justo para que entre al acabar esta. */
  function ahead(s) {
    const d = len(), left = d - tail() - pos(); if (!(d > 0) || left > Math.min(net().s, Math.max(20, d - 12))) return;
    const j = nextIndex(), n = S.queue[j];
    if (j < 0) { if (set.autoplay && (more.of !== s.id || Date.now() - more.at > 9000)) more(s).catch(() => {}); return; }
    if (n.src) return;
    if (left <= (cued === n.id ? wait.cue : wait.load) + .1) return void handOver(n, left);
    if (cued !== n.id && left > 1) { prepare(n.id); }
  }
  // Al cambiar de canción a mano: la que suena baja en menos de un segundo y después entra la otra.
  function leave(then) {
    const p = leaving; leaving = null; if (p) { gain = 0; setVol(); p.then(true); }
    if (!then) return;
    if (p || !playing || loading || !set.skipFade || !set.fade) return then(false);
    leaving = { then, t: 0, from: gain, len: Math.min(.9, set.fade) }; last = performance.now();
  }
  setInterval(() => { if (playing) fade(); }, 100);
  const pos = () => own() ? audio.currentTime || 0 : ytOk && yt.getCurrentTime ? yt.getCurrentTime() || 0 : 0;
  const len = () => own() ? (isFinite(audio.duration) ? audio.duration : cur().dur || 0) : ytOk && yt.getDuration ? yt.getDuration() || cur()?.dur || 0 : cur()?.dur || 0;
  function toggle() { if (!cur()) return; cancel(); if (own()) { if (audio.paused) audio.play().catch(() => {}); else if (cur().live) { audio.pause(); } else audio.pause(); } else if (ytOk) playing ? yt.pauseVideo() : yt.playVideo(); }
  function seek(t) { if (cur()?.live) return; sought = Date.now(); cancel(); t = Math.max(0, Math.min(t, len() || t)); own() ? audio.currentTime = t : ytOk && yt.seekTo(t, true); }
  function play(list, i) {
    const l = list.filter((x) => x.src || x.kind === "song" || x.kind === "video" || !x.kind).slice(0, 500);
    if (incoming) cancel(); else if (handOver(l[Math.max(0, i || 0)], null, l)) return;
    leave((soft) => play_(list, i, soft));
  }
  function play_(list, i, soft) { const l = list.filter((x) => x.src || x.kind === "song" || x.kind === "video" || !x.kind); S.queue = l.slice(0, 500); S.i = Math.max(0, i || 0); start(soft && "skip"); }
  function insert(s, nextUp) { if (!cur()) return play([s], 0); nextUp ? S.queue.splice(S.i + 1, 0, s) : S.queue.push(s); toast(nextUp ? "Va después de la actual" : "Agregada a la cola"); if (S.tab === "queue") pane(); }
  function start(soft, ready) {
    const s = cur(); if (!s) return;
    loading = !ready; if (!ready) cancel(); pick = null; enter(soft ? (soft === "skip" ? Math.min(3, set.fade) : set.fade) : 0);
    body.classList.add("has-song"); body.classList.toggle("own", !!s.src);
    if (s.src) { waiting = null; if (ytOk) yt.stopVideo(); audio.src = s.src; audio.play().catch(() => state(false)); $("stageArt").src = safe(s.thumb) || "img/altavoz.webp"; } else { audio.pause(); audio.removeAttribute("src"); loadYt(); if (ready) state(true); else if (ytOk && otherOk && cued === s.id) { swap(); setVol(); yt.playVideo(); } else if (ytOk) yt.loadVideoById(s.id); else waiting = s.id; }
    document.title = `${s.title} · SAOKO Web`;
    $("glow").style.backgroundImage = set.glow && safe(s.thumb) ? `url(${JSON.stringify(s.thumb)})` : "";
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.artist || "", artwork: safe(s.thumb) ? [{ src: s.thumb, sizes: "544x544" }] : [] });
    if (!s.live) { remember(s); if (heard[0]?.id !== s.id) heard.unshift({ id: s.id, title: s.title, artist: s.artist }); heard.length = Math.min(heard.length, 150); }
    S.lyr = null; S.rel = null; if (!s.live) lyrics(s); else S.lyr = { text: "Estás escuchando una radio en vivo." };
    drawBar(); pane(); mark();
  }
  function remember(s) {
    if (!set.history) return;
    const l = store.get("hist", []), old = l.find((x) => x.id === s.id);
    store.set("hist", [{ ...slim(s), src: s.src, n: (old?.n || 0) + 1, at: Date.now() }, ...l.filter((x) => x.id !== s.id)].slice(0, 300));
  }
  function ended() { if (incoming) return; if (leaving) return leave(); if (S.repeat === 2) { enter(set.fade); seek(0); own() ? audio.play() : yt.playVideo(); } else next(true); }
  function nextIndex() {
    if (S.shuffle && S.queue.length > 2) { if (!pick || pick.of !== cur() || !S.queue[pick.j]) { let j; do j = Math.floor(Math.random() * S.queue.length); while (j === S.i); pick = { of: cur(), j }; } return pick.j; }
    return S.i < S.queue.length - 1 ? S.i + 1 : S.repeat === 1 ? 0 : -1;
  }
  const alike = (s) => cat({ action: "radio", id: s.id, artist: s.artists?.find((a) => a.id)?.id || "" });
  // La misma canción con otro id o en otra versión cuenta como repetida.
  const plain = (t) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[([].*?[)\]]/g, "").replace(/\b(remaster(ed)?|en vivo|live|audio|video|oficial|official)\b.*$/, "").replace(/[^a-z0-9]/g, "");
  const same = (s) => plain(s.title) + "|" + plain((s.artist || "").split(/, | & | y /)[0]);
  const heard = []; // lo que ya sonó desde que se abrió la página
  /** De [items], lo que no está en la cola ni se escuchó hace poco. Si queda muy poco, lo ya escuchado va al final. */
  function fresh(items) {
    const seen = new Set(S.queue.flatMap((x) => [x.id, same(x)])), old = new Set([...heard, ...store.get("hist", []).slice(0, 80)].flatMap((x) => [x.id, same(x)]));
    const l = items.filter((x) => { const k = same(x); if (seen.has(x.id) || seen.has(k)) return false; seen.add(x.id); seen.add(k); return true; });
    const n = l.filter((x) => !old.has(x.id) && !old.has(same(x)));
    return n.length > 7 ? n : [...n, ...l.filter((x) => !n.includes(x))];
  }
  /** Agrega música del mismo estilo al final de la cola. */
  function more(s) {
    if (more.job && more.of === s.id) return more.job;
    more.of = s.id; more.at = Date.now();
    return more.job = alike(s).then((r) => {
      const put = () => { if (cur() === s) { S.queue.push(...fresh(r.items)); if (S.tab === "queue") pane(); } else if (incoming?.s === s || leaving) setTimeout(put, 150); };
      put();
    }).finally(() => { more.job = null; });
  }
  /** Una canción suelta (Inicio, búsqueda, historial…): suena ella y detrás solo música de su estilo. */
  function playMix(s) { if (s.src) return play([s], 0); play([s], 0); more(s).catch(() => {}); }
  function next(auto) {
    if (!cur()) return;
    if (auto === true) return step(true, true);
    if (incoming?.auto) return; // ya está entrando
    if (incoming) {
      const q = incoming.queue || S.queue, at = Math.max(0, q.indexOf(incoming.s)); if (at >= q.length - 1) return; // aún no hay otra: que termine de cargar
      S.queue = q; S.i = at;
      cancel(); return step(false, false);
    }
    const j = nextIndex(); if (j >= 0 && handOver(S.queue[j])) return;
    leave((soft) => step(false, soft && "skip"));
  }
  async function step(auto, soft) {
    const s = cur(); if (!s) return; let j = nextIndex();
    if (j < 0 && set.autoplay && !s.src) { try { await more(s); } catch (e) { toast(e.message); } if (cur() !== s) return; j = nextIndex(); }
    if (j >= 0) { S.i = j; return start(soft); }
    if (auto === true) state(false); else toast("Es la última de la cola");
  }
  function prev() { if (pos() > 4 || S.i < 1) return seek(0); if (incoming) cancel(); else if (handOver(S.queue[S.i - 1])) return; leave((soft) => { S.i--; start(soft && "skip"); }); }
  async function playRadio(s) { if (cur()?.id === s.id) { S.queue.splice(S.i + 1); more.of = ""; } else play([s], 0); try { await more(cur()?.id === s.id ? cur() : s); toast("Radio de " + s.title); } catch (e) { toast(e.message); } }
  function sleep(min) { clearTimeout(sleepT); sleepAt = min ? Date.now() + min * 60000 : 0; if (min) sleepT = setTimeout(() => { sleepAt = 0; if (playing) toggle(); toast("Temporizador: música apagada. Buenas noches."); }, min * 60000); toast(min ? `La música se apaga en ${min} minutos` : "Temporizador cancelado"); }
  if ("mediaSession" in navigator) for (const [a, f] of [["play", toggle], ["pause", toggle], ["nexttrack", () => next()], ["previoustrack", prev]]) navigator.mediaSession.setActionHandler(a, f);

  const heart = (s) => { const on = S.liked.has(s.id); return h("button", { class: "round" + (on ? " loved" : ""), type: "button", "aria-label": on ? "Quitar de favoritas" : "Agregar a favoritas", "aria-pressed": String(on), title: on ? "Quitar de favoritas" : "Agregar a favoritas", onclick: () => like(s) }, icon("heart", on)); };
  const shown = () => incoming && !incoming.auto ? incoming.s : cur();
  function drawBar() {
    const s = shown(), box = $("bar"), ctl = (n, l, f, on, c) => round(n, l, f, (on ? "on " : "") + (c || ""));
    const range = (v, label, f, max = 100) => { const e = h("input", { type: "range", min: 0, max, value: v, "aria-label": label }); const paint = () => e.style.setProperty("--p", (e.value / max * 100) + "%"); e.addEventListener("input", () => { paint(); f(Number(e.value)); }); paint(); return e; };
    box.replaceChildren(
      h("div", { class: "now" }, pic(s?.thumb), h("div", null, h("b", { class: "cut" }, s ? s.title : "Elige algo para escuchar"), s?.artists?.[0]?.id ? h("button", { class: "link cut", type: "button", onclick: () => go("browse/" + s.artists[0].id) }, s.artist) : h("small", { class: "cut" }, s ? s.artist : "SAOKO Web")), s && !s.src && heart(s)),
      h("div", { class: "ctl" }, h("div", null, ctl("shuf", "Aleatorio", () => { S.shuffle = !S.shuffle; drawBar(); }, S.shuffle, "opt"), ctl("prev", "Anterior", prev, false, "opt"), h("button", { id: "pp", class: "round go", type: "button", onclick: toggle }), ctl("next", "Siguiente", () => next()), ctl("rep", ["Repetir", "Repitiendo la cola", "Repitiendo esta canción"][S.repeat], () => { S.repeat = (S.repeat + 1) % 3; drawBar(); toast(["Sin repetir", "Repetir la cola", "Repetir esta canción"][S.repeat]); }, S.repeat > 0, "opt"), s && ctl("up", "Abrir", () => { body.classList.toggle("np-open"); }, body.classList.contains("np-open"), "openNp")),
        h("div", { class: "seek" }, h("span", { id: "t0" }, "0:00"), Object.assign(range(0, "Avance de la canción", (v) => { dragging = Date.now(); clearTimeout(dragT); dragT = setTimeout(() => seek(v / 1000 * len()), 120); }, 1000), { id: "sk" }), h("span", { id: "t1" }, s?.live ? "En vivo" : time(s?.dur)))),
      h("div", { class: "right" }, ctl("mic", "Modo karaoke", karaoke), ctl("moon", "Temporizador", (e) => menu(e, [...[15, 30, 45, 60, 90].map((m) => ["moon", `Apagar en ${m} minutos`, () => sleep(m)]), sleepAt && ["x", "Cancelar temporizador", () => sleep(0)]]), !!sleepAt), ctl(muted ? "mute" : "vol", muted ? "Activar sonido" : "Silenciar", () => { muted = !muted; setVol(); drawBar(); }), range(muted ? 0 : vol, "Volumen", (v) => { vol = v; muted = false; store.set("vol", v); setVol(); })),
    );
    state(playing);
  }
  let dragging = 0, dragT = 0;
  setInterval(() => {
    const s = shown(); if (!s || document.hidden) return;
    const wait4 = s !== cur(), t = wait4 ? 0 : pos(), d = wait4 ? s.dur || 0 : len(), k = $("sk"); if (!k) return;
    $("bar").style.setProperty("--pr", d && !s.live ? t / d : 0); $("t0").textContent = time(t); $("t1").textContent = s.live ? "En vivo" : time(d);
    if (Date.now() - dragging > 700) { k.value = d && !s.live ? t / d * 1000 : 0; k.style.setProperty("--p", (d && !s.live ? t / d * 100 : 0) + "%"); }
    if (!wait4) follow(t + set.off);
  }, 250);

  // ---------------------------------------------------------------- Letra, cola y parecidas
  async function lyrics(s) {
    let out = { text: "No encontramos la letra de esta canción." };
    try {
      const clean = s.title.replace(/\s*[([](official|video|audio|lyric|letra|feat|ft|con ).*?[)\]]/gi, "").trim();
      const l = await (await fetch(`https://lrclib.net/api/search?track_name=${encodeURIComponent(clean)}&artist_name=${encodeURIComponent((s.artist || "").split(/,| y | & /)[0])}`, { referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000) })).json();
      const near = (x) => s.dur ? Math.abs((x.duration || 0) - s.dur) : 0, hits = (Array.isArray(l) ? l : []).filter((x) => near(x) < 12).sort((a, b) => near(a) - near(b)), best = hits.find((x) => x.syncedLyrics) || hits[0] || (l || [])[0];
      if (best?.syncedLyrics) out = { lines: best.syncedLyrics.split("\n").map((x) => x.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/)).filter(Boolean).map((m) => ({ t: m[1] * 60 + Number(m[2]), x: m[3] })) };
      else if (best?.plainLyrics) out = { text: best.plainLyrics };
    } catch (e) { out = { text: "No se pudo cargar la letra." }; }
    if (cur() !== s) return; S.lyr = out; if (S.tab === "lyr") pane(); if ($("kara")) { karaoke(); karaoke(); }
  }
  const lyrView = () => h("div", { class: "lyr" }, !S.lyr ? h("p", { class: "muted" }, "Buscando la letra…") : S.lyr.lines ? S.lyr.lines.map((l) => h("button", { type: "button", onclick: () => seek(l.t - set.off) }, l.x || "♪")) : h("pre", null, S.lyr.text));
  let line = -1;
  function follow(t) {
    const L = S.lyr?.lines; if (!L) return;
    let i = -1; for (let k = 0; k < L.length && L[k].t <= t + .2; k++) i = k;
    if (i === line) return; line = i;
    document.querySelectorAll(".lyr").forEach((b) => { b.querySelector(".cur")?.classList.remove("cur"); const c = b.children[i]; if (!c || c.tagName !== "BUTTON") return; c.classList.add("cur"); const p = b.closest(".pane"), big = p.closest("#kara");
      // Karaoke: la línea que suena queda arriba y las que ya pasaron se ocultan (no ocupan la vista).
      [...b.children].forEach((x, k) => x.classList.toggle("past", k < i));
      const top = c.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop;
      p.scrollTo({ top: top - (big ? Math.max(24, p.clientHeight * .5 - c.offsetHeight / 2 - p.clientHeight * .2) : p.clientHeight * .4), behavior: set.motion && !big ? "smooth" : "auto" }); });
  }
  window.addEventListener("resize", () => { line = -2; }); // al girar o cambiar el tamaño, la línea vuelve a su sitio
  function karaoke() {
    const k = $("kara"); if (k) { k.remove(); body.classList.remove("sing"); return; }
    if (!cur()) return toast("Pon una canción primero");
    line = -2; body.classList.add("sing");
    body.append(h("div", { id: "kara" }, h("div", { class: "head" }, h("div", null, h("h2", null, cur().title), h("p", { class: "muted" }, "Modo karaoke · " + cur().artist)), round("x", "Cerrar karaoke", karaoke)), h("div", { class: "pane" }, lyrView())));
  }
  function pane() {
    const s = cur(); if (!s) return;
    const tab = (id, t) => h("button", { class: "chip" + (S.tab === id ? " on" : ""), type: "button", onclick: () => { S.tab = id; pane(); } }, t);
    const box = h("div", { class: "pane" }); line = -2;
    $("npBody").replaceChildren(h("div", null, h("b", { class: "cut" }, s.title), h("div", { class: "muted cut" }, s.artist)), h("div", { class: "chips" }, tab("lyr", "Letra"), tab("queue", "Cola"), !s.src && tab("rel", "Parecidas")), box);
    if (S.tab === "lyr" || (S.tab === "rel" && s.src)) box.append(lyrView());
    else if (S.tab === "queue") { const up = S.queue.slice(S.i + 1, S.i + 80); box.append(up.length ? rows(up, { base: S.i + 1 }) : h("p", { class: "muted" }, set.autoplay ? "No hay más en la cola: al terminar seguimos con música parecida." : "No hay más canciones en la cola.")); }
    else if (S.rel) box.append(rows(S.rel, { mix: true }));
    else { box.append(skel("rows", 6)); alike(s).then((r) => { S.rel = r.items.filter((x) => x.id !== s.id && same(x) !== same(s)).slice(0, 30); if (cur() === s && S.tab === "rel") pane(); }).catch((e) => box.replaceChildren(h("p", { class: "muted" }, e.message))); }
  }
  const mark = () => document.querySelectorAll("[data-song]").forEach((e) => e.classList.toggle("on", e.dataset.song === cur()?.id));

  // ---------------------------------------------------------------- Piezas
  const skel = (cls, n) => h("div", { class: cls, "aria-hidden": "true" }, Array.from({ length: n }, () => h("div", { class: "sk" })));
  const empty = (img, t, p, b) => h("div", { class: "empty" }, h("img", { src: `img/${img}.webp`, alt: "" }), h("h2", null, t), p && h("p", null, p), b);
  function rows(list, o = {}) {
    return h("div", { class: "rows" }, list.map((s, i) => {
      const run = () => { if (o.base != null) { S.i = o.base + i; start(); } else if (o.mix) playMix(s); else play(list, i); };
      return h("div", { class: "row" + (cur()?.id === s.id ? " on" : ""), "data-song": s.id, tabindex: 0, role: "button", "aria-label": `Reproducir ${s.title}`, onclick: run, onkeydown: (e) => { if (e.key === "Enter" && e.target === e.currentTarget) run(); } },
        h("span", { class: "n" }, i + 1), pic(s.thumb), h("div", { class: "cut" }, h("b", { class: "cut" }, s.title), h("small", { class: "cut" }, s.artist || s.sub || "")), h("span", { class: "al cut" }, s.album?.name || o.extra?.(s) || ""), h("span", { class: "t" }, s.dur ? time(s.dur) : ""), round("more", "Más opciones de " + s.title, (e) => songMenu(e, s)));
    }));
  }
  function tile(x, list) {
    const song = x.kind === "song" || x.kind === "video" || x.src || !x.kind, open = () => song ? (x.src ? play(list.filter((y) => y.src), list.filter((y) => y.src).indexOf(x)) : playMix(x)) : go("browse/" + x.id);
    return h("div", { class: "tile" + (x.round ? " round-pic" : "") }, h("div", { class: "pic" }, h("button", { type: "button", tabindex: -1, "aria-hidden": "true", onclick: open, css: { display: "block", width: "100%", height: "100%", "border-radius": "inherit" } }, pic(x.thumb)), x.kind !== "artist" && round("play", "Reproducir " + x.title, () => song ? open() : playPage(x.id), "go")), h("button", { class: "name", type: "button", onclick: open }, h("b", { class: "cut" }, x.title), h("small", { class: "cut" }, x.sub || x.artist || "")));
  }
  const mood = (x) => h("button", { class: "mood", type: "button", css: { "--c": x.color }, onclick: () => go(`browse/${x.id}/${x.params}`) }, x.title);
  function section(s, o = {}) {
    const songs = s.items.every((x) => x.kind === "song"), moods = s.items[0]?.kind === "mood";
    return h("section", null, (s.title || o.title) && h("div", { class: "head" }, h("h2", null, s.title || o.title), s.more && h("button", { class: "link", type: "button", onclick: () => go(`browse/${s.more.id}${s.more.params ? "/" + s.more.params : ""}`) }, "Ver todo")),
      songs ? (o.shelf ? h("div", { class: "shelf" }, s.items.map((x) => tile(x, s.items))) : rows(s.items, o)) : h("div", { class: moods || o.grid ? "grid" : "shelf" }, s.items.map((x) => x.kind === "mood" ? mood(x) : tile(x, s.items))));
  }
  const hero = (cls, t, p, img, ...b) => h("section", { class: "hero " + cls }, art(img), h("h1", null, t), p && h("p", null, p), b.length ? h("div", { class: "chips" }, ...b) : null);
  async function playPage(id) { try { const p = await cat({ action: "browse", id }), l = p.sections.flatMap((s) => s.items).filter((x) => x.kind === "song" || x.kind === "video"); if (l.length) play(l, 0); else toast("No hay canciones aquí"); } catch (e) { toast(e.message); } }
  const uniq = (l) => { const seen = new Set(); return l.filter((x) => { const k = (x.title + x.artist).toLowerCase(); return !seen.has(k) && seen.add(k); }); };

  // ---------------------------------------------------------------- Páginas
  const V = {
    async home(box, live) {
      const hr = new Date().getHours(), hi = hr < 6 ? "Buenas noches" : hr < 12 ? "Buenos días" : hr < 19 ? "Buenas tardes" : "Buenas noches", hist = store.get("hist", []);
      const top = h("div"), news = h("div");
      box.append(hero("", S.user ? `${hi}, ${myName().split(" ")[0]}` : hi, "Tu música y radios de todo el mundo, ahora también en tu navegador.", "audifonos", btn("Descubrir música", () => go("explore"), { cls: "go", icon: "play", fill: true }), btn("¿Qué canción suena?", () => listen(), { icon: "wave" })));
      if (hist.length) box.append(section({ title: "Sigue escuchando", items: hist.slice(0, 20).map((x) => ({ ...x, kind: "song" })) }, { shelf: true }));
      if (S.lib?.playlists?.length) box.append(h("section", null, h("div", { class: "head" }, h("h2", null, "Tus listas"), h("button", { class: "link", type: "button", onclick: () => go("library") }, "Ver todo")), h("div", { class: "shelf" }, S.lib.playlists.slice(0, 15).map(listTile))));
      // SAOKO Web es una muestra: lo completo está en la app.
      const app = hero("pink", "Hay más en la app", "Descargas, SAOKARAOKE con tu voz, Escuchar Juntos, juegos, DJ, ecualizador y música con la pantalla apagada.", "micro", btn("Ver todo lo que hay", () => go("app"), { cls: "go" }), h("a", { class: "btn", href: "/#instalar" }, "Descargar gratis"));
      const wait = skel("shelf", 7); box.append(wait, top, app, news);
      const fill = (el, p) => p.then((x) => { if (live() && x) el.replaceChildren(...[x].flat()); }).catch((e) => console.warn(e.message)).finally(() => wait.remove());
      const jobs = [
        fill(top, call("web", { action: "home", cc: set.gl.toLowerCase() }).then((r) => r.top?.length && section({ title: "Lo más escuchado en SAOKO en tu país", items: uniq(r.top.map((x) => ({ ...x, kind: "song", sub: x.artist }))) }, { shelf: true }))),
        fill(news, Promise.all([cat({ action: "browse", id: "FEmusic_home" }), cat({ action: "browse", id: "FEmusic_new_releases" })]).then(([a, b]) => [...a.sections, ...b.sections.filter((s) => s.title)].map((s) => h("div", { css: { "margin-bottom": "30px" } }, section(s, { shelf: true }))))),
      ];
      await Promise.all(jobs);
      if (live() && ![top, news].some((x) => x.childNodes.length)) box.append(empty("luna", "No pudimos cargar la música", "Revisa tu internet e intenta otra vez.", btn("Reintentar", route, { cls: "go" })));
    },
    async explore(box, live) {
      box.append(hero("blue", "Explorar", "Géneros, momentos, estrenos y lo que más suena.", "cohete")); const w = skel("grid", 12); box.append(w);
      const [m, c, n] = await Promise.all(["FEmusic_moods_and_genres", "FEmusic_charts", "FEmusic_new_releases"].map((id) => cat({ action: "browse", id }).catch(() => ({ sections: [] }))));
      if (!live()) return; w.remove(); const all = [...m.sections, ...c.sections, ...n.sections];
      if (!all.length) throw new Error("No se pudo cargar el catálogo."); box.append(...all.map((s) => section(s, { shelf: true })));
    },
    async search(box, live, q, type) {
      q = decodeURIComponent(q || ""); type = type || "song";
      if (!q) { box.append(hero("pink", "Buscar", "Escribe, dilo en voz alta o deja que SAOKO escuche qué canción suena.", "esfera", canTalk && btn("Hablar", () => talk(), { cls: "go", icon: "mic" }), btn("¿Qué canción suena?", () => listen(), { icon: "wave" }))); $("q").focus(); const m = await cat({ action: "browse", id: "FEmusic_moods_and_genres" }); if (live()) box.append(...m.sections.map((s) => section(s))); return; }
      const T = [["song", "Canciones"], ["video", "Videos"], ["artist", "Artistas"], ["album", "Álbumes"], ["playlist", "Listas"]], w = skel("rows", 9);
      box.append(h("h1", null, q), h("div", { class: "chips" }, T.map(([k, t]) => h("button", { class: "chip" + (k === type ? " on" : ""), type: "button", onclick: () => go(`search/${encodeURIComponent(q)}/${k}`) }, t))), w);
      const r = await cat({ action: "search", q, type }); if (!live()) return; w.remove();
      box.append(r.items?.length ? type === "song" ? rows(r.items, { mix: true }) : h("div", { class: "grid" }, r.items.map((x) => tile(x, r.items))) : empty("esfera", "No encontramos nada", "Prueba con otro nombre o revisa cómo está escrito."));
    },
    async browse(box, live, id, params) {
      const w = [skel("shelf", 1), skel("rows", 7)]; box.append(...w);
      const p = await cat({ action: "browse", id, params }); if (!live()) return; w.forEach((x) => x.remove());
      const songs = p.sections.flatMap((s) => s.items).filter((x) => x.kind === "song"), artist = id.startsWith("UC"), t = p.title || "";
      if (p.thumb && t) box.append(h("section", { class: "album" + (artist ? " artist" : "") }, pic(p.thumb), h("div", null, h("h1", null, t), p.artists?.length ? h("div", { class: "chips" }, p.artists.slice(0, 4).map((a) => h("button", { class: "chip", type: "button", onclick: () => go("browse/" + a.id) }, a.name))) : null, p.sub && h("p", { class: "muted" }, p.sub), p.about && h("p", { class: "muted about", title: p.about }, p.about), songs.length ? h("div", { class: "chips" }, btn("Reproducir", () => play(songs, 0), { cls: "go", icon: "play", fill: true }), btn("Aleatorio", () => { S.shuffle = true; play(songs, Math.floor(Math.random() * songs.length)); }, { icon: "shuf" }), btn("Radio", () => playRadio(songs[0]), { icon: "radio" })) : null)));
      else if (t) box.append(h("h1", null, t));
      if (!p.sections.length) box.append(empty("casete", "Aquí no hay nada todavía")); box.append(...p.sections.map((s) => section(s, { grid: p.sections.length === 1, mix: id.startsWith("FEmusic_") })));
    },
    async radio(box, live, cc) {
      cc = /^[a-z]{2}$/.test(cc || "") ? cc : set.gl.toLowerCase(); const names = new Intl.DisplayNames(["es"], { type: "region" }), name = (c) => { try { return names.of(c.toUpperCase()); } catch (e) { return c.toUpperCase(); } };
      box.append(hero("lime", "Radios del mundo", "Emisoras en vivo de más de 200 países, con el reproductor de SAOKO.", "altavoz")); const w = skel("grid", 12); box.append(w);
      const get = (f) => fetch(`/radio/${f}.json`).then((r) => { if (!r.ok) throw new Error("No hay radios de ese país todavía."); return r.json(); });
      const cs = await get("countries"), all = await get(cc).catch(() => []); if (!live()) return; w.remove();
      // Una página segura (https) solo puede sonar emisoras https.
      const l = all.filter((x) => safe(x.u)).map((x) => ({ id: "r:" + x.u, title: x.n, artist: (x.g || []).slice(0, 3).join(" · ") || name(cc), thumb: safe(x.l), src: x.u, live: true })), grid = h("div", { class: "grid" });
      let shown = 0; const more = btn("Ver más radios", () => add()), add = () => { l.filter((x) => x.title.toLowerCase().includes(f.value.trim().toLowerCase())).slice(shown, shown + 48).forEach((x) => grid.append(tile(x, [x]))); shown += 48; more.hidden = shown >= l.length; }, f = h("input", { class: "field", placeholder: "Filtrar por nombre", "aria-label": "Filtrar radios", css: { "max-width": "280px" }, oninput: () => { grid.replaceChildren(); shown = 0; add(); } });
      const pick = h("select", { "aria-label": "País", onchange: (e) => go("radio/" + e.target.value) }, cs.map((c) => ({ cc: c.cc, n: name(c.cc) })).sort((a, b) => a.n.localeCompare(b.n, "es")).map((c) => h("option", { value: c.cc, selected: c.cc === cc }, c.n)));
      box.append(h("div", { class: "chips" }, pick, f)); if (l.length) { box.append(grid, more); add(); } else box.append(empty("altavoz", "Sin radios para la web", "Las emisoras de este país no ofrecen conexión segura. En la app sí puedes oírlas."));
    },
    library(box) {
      const ls = S.lib?.playlists || []; box.append(hero("", "Tu biblioteca", "Se sincroniza con la app: lo que guardas aquí llega a tu teléfono.", "casete", btn("Favoritas", () => go("liked"), { cls: "go", icon: "heart" }), btn("Historial", () => go("history"), { icon: "clock" }), btn("Tu resumen", () => go("stats"), { icon: "chart" })));
      if (!S.user) return box.append(empty("casete", "Inicia sesión para ver tus listas", "Usa la misma cuenta de la app.", btn("Iniciar sesión", () => login(), { cls: "go" })));
      box.append(ls.length ? h("div", { class: "grid" }, ls.map(listTile)) : empty("casete", "Aún no hay listas aquí", "Abre SAOKO en tu teléfono con internet y se copiarán solas."));
    },
    list(box, live, id) { const p = (S.lib?.playlists || []).find((x) => x.id === decodeURIComponent(id || "")); if (!p) return box.append(empty("casete", "Esa lista ya no está")); songPage(box, p.name, p.songs, p.thumb || p.songs[0]?.thumb, "Lista"); },
    liked(box) { if (!S.user) return box.append(empty("corazon", "Tus favoritas te esperan", "Inicia sesión con tu Cuenta SAOKO.", btn("Iniciar sesión", () => login(), { cls: "go" }))); const l = likedList(); l.length ? songPage(box, "Favoritas", l, null, "Tu música", "corazon") : box.append(empty("corazon", "Aún no tienes favoritas", "Toca el corazón de cualquier canción.")); },
    history(box) { const l = store.get("hist", []); if (!l.length) return box.append(empty("luna", "Tu historial está vacío", set.history ? "Lo que escuches aquí se guarda solo en este navegador." : "Apagaste el historial en Configuración.")); songPage(box, "Historial", l, null, "Solo en este navegador", "luna"); box.append(btn("Borrar historial", () => sure("¿Borrar el historial?", "Se borra lo que escuchaste en este navegador. No se puede deshacer.", "Borrar", () => { store.del("hist"); route(); }), { cls: "bad", icon: "trash" })); },
    stats(box) {
      const web = store.get("hist", []), l = web.length ? web : (S.lib?.history || []).map((x, i, a) => ({ ...x, n: a.length - i })), by = {}; if (!l.length) return box.append(empty("corona", "Escucha un poco y vuelve", "Aquí verás tus canciones y artistas más escuchados."));
      l.forEach((x) => { const a = (x.artist || "").split(/,| y | & /)[0].trim(); if (a) { by[a] = by[a] || { n: 0, thumb: x.thumb }; by[a].n += x.n || 1; } }); const top = l.slice().sort((a, b) => (b.n || 1) - (a.n || 1)).slice(0, 10), ar = Object.entries(by).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
      box.append(hero("pink", ar[0] ? `Lo tuyo es ${ar[0][0]}` : "Tu resumen", web.length ? `${l.reduce((a, x) => a + (x.n || 1), 0)} reproducciones de ${l.length} canciones en este navegador.` : "Según el historial de tu app.", "corona"), h("section", null, h("div", { class: "head" }, h("h2", null, "Tus artistas")), h("div", { class: "shelf" }, ar.map(([n, v]) => h("div", { class: "tile round-pic" }, h("button", { class: "name", type: "button", onclick: () => go("search/" + encodeURIComponent(n) + "/artist") }, h("div", { class: "pic" }, pic(v.thumb)), h("b", { class: "cut" }, n)))))), h("section", null, h("div", { class: "head" }, h("h2", null, "Tus canciones")), rows(top, { extra: (x) => web.length ? `${x.n} veces` : "" })));
    },
    app(box) {
      const c = (ic, t, p) => h("div", { class: "card" }, icon(ic), h("b", null, t), h("p", null, p)), get = () => h("a", { class: "btn go", href: "/#instalar" }, "Descargar SAOKO gratis");
      const part = (t, p, ...k) => h("section", null, h("div", { class: "head" }, h("div", null, h("h2", null, t), h("p", { class: "muted" }, p))), ...k), img = (n, alt) => h("img", { src: `img/${n}.webp`, alt, loading: "lazy" });
      box.append(hero("", "SAOKO completo está en la app", "SAOKO Web es una muestra. En tu teléfono Android suena mejor, se ve como tú quieras y hace mucho más.", "corona", get()),
        part("Mezclas de verdad", "En la web hay un fundido normal: una canción baja y la otra sube. En la app las dos suenan a la vez y encajan.", h("div", { class: "duo" },
          c("shuf", "Mezcla Perfecta", "Une cada canción con la siguiente como un DJ: tempo, golpes, graves y voces."), c("ai", "Transiciones Estrellas", "Cambios casi imperceptibles. Iguala el tempo y salta los silencios del inicio."), c("disc", "Transición DJ", "Más de 15 efectos: eco, bajo el agua, teléfono, radio antigua, barridos y más."), c("chart", "Desvanecidos", "Automático, rápido y manual, con muchas curvas para que cada cambio suene a tu gusto."))),
        part("10 reproductores grandes", "Aquí hay un solo panel. En la app eliges el que más te guste.", h("div", { class: "phones" }, ["Cristal", "Aurora", "Neón", "Vinilo", "Casete", "Cómic", "Onda", "Amiguito", "Holográfico", "Píxel"].map((n, i) => img("app-big-" + (i + 1), "Reproductor " + n)))),
        part("10 minirreproductores", "En la web tienes tres: Cristal, Aurora y Neón.", h("div", { class: "duo" }, img("app-mini-1", "Minis Cristal, Aurora, Neón, Vinilo y Casete"), img("app-mini-2", "Minis Cómic, Onda, Amiguito, Holográfico y Píxel"))),
        part("Consola de DJ", "Mezcla dos canciones con tus manos.", h("div", { class: "duo" }, img("app-dj", "Consola de DJ de SAOKO"))),
        part("Compara", "Lo que cambia al pasar a la app.", h("div", { class: "card" }, h("table", { class: "vs" }, h("thead", null, h("tr", null, ["", "SAOKO Web", "App de SAOKO"].map((x) => h("th", null, x)))), h("tbody", null, [["Paso entre canciones", "Fundido normal, de 0 a 12 s", "Mezcla Perfecta, transiciones, desvanecidos y DJ"], ["Diseños", "3 minis", "10 minis y 10 grandes"], ["Apariencia", "Color, fondo y animaciones", "Temas, letras de la app, logos, portadas y más"], ["Karaoke", "Letra en grande", "SAOKARAOKE con tu voz"], ["Sin internet", "No", "Descargas"], ["Con la pantalla apagada", "Según tu navegador", "Sí"], ["Con tus amigos", "No", "Feed, Escuchar Juntos y SAOKO Chat"], ["Asistente", "Buscar con la voz", "SAOKO IA, que habla y controla la app"], ["Sonido", "Volumen", "Ecualizador"], ["Juegos", "No", "Sobres, cartas y retos"]].map((x) => h("tr", null, x.map((y) => h("td", null, y)))))))), h("div", { class: "chips" }, get()));
    },
    settings: (box) => settings(box),
  };
  const listTile = (p) => { const x = { id: p.id, title: p.name, sub: `${p.songs.length} canciones`, thumb: p.thumb || p.songs[0]?.thumb }, open = () => go("list/" + encodeURIComponent(p.id)); return h("div", { class: "tile" }, h("div", { class: "pic" }, pic(x.thumb), p.songs.length ? round("play", "Reproducir " + p.name, () => play(p.songs, 0), "go") : null), h("button", { class: "name", type: "button", onclick: open }, h("b", { class: "cut" }, x.title), h("small", null, x.sub))); };
  function songPage(box, t, l, img, sub, a3) { const acts = [btn("Reproducir", () => play(l, 0), { cls: "go", icon: "play", fill: true }), btn("Aleatorio", () => { S.shuffle = true; play(l, Math.floor(Math.random() * l.length)); }, { icon: "shuf" })]; box.append(a3 ? hero(a3 === "corazon" ? "pink" : "", t, `${sub} · ${l.length} canciones`, a3, ...acts) : h("section", { class: "album" }, pic(img), h("div", null, h("p", { class: "muted" }, sub), h("h1", null, t), h("p", { class: "muted" }, `${l.length} canciones`), h("div", { class: "chips" }, acts))), rows(l.slice(0, 600), { mix: a3 === "luna" })); }

  // ---------------------------------------------------------------- Voz y reconocer canciones
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition, canTalk = !!Speech;
  /** Pausa la música mientras escucha el micrófono; devuelve cómo reanudarla. */
  function hush() { const was = playing; if (was) toggle(); return () => { if (was && !playing) toggle(); }; }
  const micError = (e) => /not-allowed|NotAllowed|service-not/.test(e) ? "Permite el micrófono en tu navegador para usar esto." : /NotFound|audio-capture/.test(e) ? "No encontramos ningún micrófono." : /network/.test(e) ? "Tu navegador no pudo conectar su servicio de voz. Prueba en Chrome o Edge." : "No te escuchamos. Intenta otra vez.";
  let mic = null;
  /** Voz a texto: escribe mientras hablas y busca en cuanto haces una pausa corta. */
  function talk() {
    if (mic) return mic.stop();
    const q = $("q"), b = document.querySelector(".find [aria-label='Buscar con la voz']"), back = hush(), rec = new Speech(), before = q.value; let said = "", t = 0, fail = "";
    rec.lang = set.hl === "es" ? "es-" + set.gl : navigator.language.startsWith(set.hl) ? navigator.language : set.hl; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
    const stop = () => rec.stop();
    rec.onresult = (e) => { said = [...e.results].map((r) => r[0].transcript).join("").trim(); q.value = said; clearTimeout(t); t = setTimeout(stop, e.results[e.results.length - 1].isFinal ? 0 : 750); };
    rec.onerror = (e) => { fail = e.error; };
    rec.onend = () => {
      clearTimeout(t); mic = null; b?.classList.remove("live"); q.placeholder = hint; back();
      const text = said.replace(/^(oye saoko|ok saoko|pon(me|er)?|reproduce|busca(me|r)?|quiero (escuchar|oír))\s+/i, "").replace(/[.?!]+$/, "").trim();
      if (text) { q.value = text; q.blur(); go("search/" + encodeURIComponent(text)); } else { q.value = before; if (fail !== "aborted") toast(micError(fail)); }
    };
    try { rec.start(); mic = rec; b?.classList.add("live"); q.value = ""; q.placeholder = "Te escucho…"; } catch (e) { back(); toast(micError(e.name)); }
  }
  const hint = "Busca canciones, artistas o álbumes";

  const loadScript = (src) => new Promise((ok, no) => document.head.append(h("script", { src, onload: ok, onerror: () => no(new Error("No se pudo cargar. Revisa tu internet.")) })));
  /** ¿Qué canción suena? La huella se calcula aquí, con el mismo motor de la app. */
  async function listen() {
    if (listen.on) return; listen.on = true;
    const back = hush(), ring = h("div", { class: "ear" }, h("i"), h("i"), h("i"), h("span", null, icon("wave"))), say = h("p", { class: "muted", role: "status" }, "Acerca el micrófono a la música"), out = h("div", { class: "found" });
    let stream, ctx, over = false; const end = () => { over = true; stream?.getTracks().forEach((t) => t.stop()); ctx?.close().catch(() => {}); stream = ctx = null; ring.classList.remove("live"); };
    const close = win("¿Qué canción suena?", ring, say, out), veil = [...document.querySelectorAll(".veil")].pop();
    const watch = new MutationObserver(() => { if (!veil.isConnected) { watch.disconnect(); end(); listen.on = false; if (!listen.keep) back(); listen.keep = false; } }); watch.observe(body, { childList: true });
    const again = (t) => { end(); say.textContent = t; out.replaceChildren(btn("Escuchar otra vez", () => { listen.keep = true; close(); setTimeout(listen, 60); }, { cls: "go", icon: "wave" })); };
    try {
      if (!navigator.mediaDevices) throw new Error("Tu navegador no permite usar el micrófono aquí.");
      const [st] = await Promise.all([navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }), window.saokoHuella || loadScript("oir.js")]);
      stream = st; if (over) return end();
      ctx = new AudioContext(); await ctx.audioWorklet.addModule("mic.js"); await ctx.resume(); const node = new AudioWorkletNode(ctx, "mic"), parts = []; let have = 0;
      node.port.onmessage = (e) => { parts.push(e.data); have += e.data.length; }; ctx.createMediaStreamSource(stream).connect(node); ring.classList.add("live"); say.textContent = "Escuchando…";
      const rate = ctx.sampleRate; let bad = null;
      for (const secs of [3.2, 5.5, 8.5, 12]) {
        while (!over && have < secs * rate) await new Promise((ok) => setTimeout(ok, 80)); if (over) return;
        const raw = new Float32Array(have); let o = 0; for (const x of parts.slice()) { if (o + x.length > have) break; raw.set(x, o); o += x.length; }
        const pcm = await to16k(raw, rate); if (!pcm.some((x) => Math.abs(x) > 60)) { say.textContent = "No llega sonido. Sube el volumen o acércate."; continue; }
        try { bad = null; const { match } = await cat({ action: "shazam", sig: window.saokoHuella(pcm), ms: Math.round(pcm.length / 16) }); if (over) return; if (match) return found(match); } catch (e) { bad = e; }
        say.textContent = "Escuchando un poco más…";
      }
      again(bad ? bad.message : "No la reconocimos. Prueba en otra parte de la canción.");
    } catch (e) { if (!over) again(e.name && e.name !== "Error" ? micError(e.name) : e.message); }
    async function found(m) {
      end(); ring.remove(); say.textContent = "Es esta:"; const card = h("div", { class: "hit" }, pic(m.cover), h("div", { class: "cut" }, h("b", { class: "cut" }, m.title), h("small", { class: "cut" }, m.artist)));
      const b = btn("Reproducir", async () => { b.disabled = true; try { const l = (await cat({ action: "search", q: `${m.title} ${m.artist}`, type: "song" })).items; if (!l?.length) throw new Error("No está disponible para reproducir."); listen.keep = true; close(); playMix(l.find((x) => plain(x.title) === plain(m.title)) || l[0]); } catch (e) { b.disabled = false; toast(e.message); } }, { cls: "go", icon: "play", fill: true });
      out.replaceChildren(card, h("div", { class: "chips" }, b, btn("Buscar", () => { close(); go("search/" + encodeURIComponent(`${m.title} ${m.artist}`)); }, { icon: "search" })));
    }
  }
  async function to16k(raw, rate) {
    const off = new OfflineAudioContext(1, Math.floor(raw.length * 16000 / rate), 16000), buf = off.createBuffer(1, raw.length, rate), src = off.createBufferSource(); buf.copyToChannel(raw, 0); src.buffer = buf; src.connect(off.destination); src.start();
    return Int16Array.from((await off.startRendering()).getChannelData(0), (x) => Math.max(-32768, Math.min(32767, Math.round(x * 32767))));
  }

  // ---------------------------------------------------------------- Configuración
  const save = () => { store.set("set", set); apply(); };
  function apply() { body.dataset.accent = set.accent; body.dataset.mini = set.mini; body.classList.toggle("calm", !set.motion); body.style.setProperty("--lyr", set.lyr + "px"); document.documentElement.lang = set.hl; if (!set.glow) $("glow").style.backgroundImage = ""; }
  function settings(box) {
    const line_ = (t, d, c) => h("div", { class: "set" }, h("div", null, t, d && h("small", null, d)), c), sw = (k, t, d, f) => { const b = h("button", { class: "sw", type: "button", role: "switch", "aria-checked": String(!!set[k]), "aria-label": t, onclick: () => { set[k] = !set[k]; b.setAttribute("aria-checked", String(set[k])); save(); f?.(); } }); return line_(t, d, b); };
    const sel = (k, t, d, opts, f) => line_(t, d, h("select", { "aria-label": t, onchange: (e) => { set[k] = typeof DEF[k] === "number" ? Number(e.target.value) : e.target.value; save(); f?.(); } }, opts.map(([v, n]) => h("option", { value: v, selected: String(v) === String(set[k]) }, n)))), card = (ic, t, ...k) => h("section", { class: "card" }, h("h2", null, icon(ic), t), ...k), names = new Intl.DisplayNames(["es"], { type: "region" });
    const only = (t, d) => h("div", { class: "only" }, h("div", null, h("b", null, t), h("small", null, d)), btn("Ver más", () => go("app"), { cls: "go" }));
    const secs = () => set.fade ? `${set.fade} s` : "Apagado", now = h("b", null, secs()), fader = h("input", { type: "range", min: 0, max: 12, step: 1, value: set.fade, "aria-label": "Segundos del fundido", oninput: () => { set.fade = Number(fader.value); now.textContent = secs(); fader.style.setProperty("--p", (set.fade / 12 * 100) + "%"); save(); } }); fader.style.setProperty("--p", (set.fade / 12 * 100) + "%");
    const minis = h("div", { class: "minis" }, [["cristal", "Cristal"], ["aurora", "Aurora"], ["neon", "Neón"]].map(([k, t]) => h("button", { type: "button", "aria-pressed": String(set.mini === k), onclick: (e) => { set.mini = k; save(); minis.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); } }, h("i", { class: k }), t)));
    box.append(hero("", "Configuración", "Estos ajustes se guardan en este navegador.", "estrella"), h("div", { class: "sets" },
      card("user", "Cuenta", S.user ? [line_(myName(), S.user.email, face(myName(), S.user.user_metadata?.avatar_url)), line_("Sincronizar", S.lib?.updated_at ? "Tu app envió su biblioteca " + ago(S.lib.updated_at) : "Abre SAOKO en tu teléfono para enviar tu biblioteca", btn("Actualizar", async () => { await loadLib(); toast("Biblioteca actualizada"); route(); })), line_("Cerrar sesión", "Solo en este navegador", btn("Salir", () => sb.auth.signOut({ scope: "local" }))), line_("Cerrar sesión en todas partes", "Úsalo si perdiste un aparato o entraste en una computadora ajena", btn("Cerrar todas", () => sure("¿Cerrar todas tus sesiones?", "Tendrás que volver a entrar en tu teléfono y en todos tus aparatos.", "Cerrar todas", async () => { const r = await sb.auth.signOut({ scope: "global" }); toast(r.error ? "No se pudo. Intenta otra vez." : "Listo: se cerraron todas"); }), { cls: "bad" }))] : line_("Sin sesión", "Entra para ver tus favoritas y listas", btn("Iniciar sesión", () => login(), { cls: "go" }))),
      card("brush", "Apariencia", sel("accent", "Color de SAOKO", "Botones, barras y selección", [["lime", "Lila SAOKO"], ["pink", "Rosa"], ["cyan", "Celeste"]]), sw("glow", "Fondo con los colores de la canción", "La portada ilumina la página"), sw("motion", "Animaciones", "Apágalas si te marean o tu equipo es lento"), sel("start", "Página de inicio", "Lo primero que ves al entrar", [["home", "Inicio"], ["explore", "Explorar"], ["radio", "Radio"], ["library", "Biblioteca"]])),
      card("disc", "Reproductor de abajo", minis, only("En la app hay 10 minis y 10 reproductores grandes", "Vinilo, casete, cómic, onda, amiguito, holográfico, píxel y más, cada uno con su animación.")),
      card("shuf", "Fundido entre canciones", line_("Duración", "La que termina pierde volumen y la siguiente entra subiendo", h("div", { class: "slide" }, fader, now)), sw("skipFade", "También al cambiar de canción", "Al pulsar siguiente, anterior u otra canción, la que suena baja antes de irse"), line_("Tu conexión", `SAOKO descarga la siguiente canción ${net().s} segundos antes para que entre a tiempo`, h("b", null, net().t)), only("En la app las canciones se mezclan de verdad", "Mezcla Perfecta, Transiciones Estrellas, Transición DJ con más de 15 efectos y desvanecidos con muchas curvas.")),
      card("play", "Reproducción", sw("autoplay", "Seguir con música parecida", "Cuando se acaba la cola, SAOKO continúa solo"), sw("remember", "Recordar la cola", "Al volver encuentras lo que estabas escuchando"), line_("Temporizador", sleepAt ? `Se apaga en ${Math.max(1, Math.round((sleepAt - Date.now()) / 60000))} minutos` : "Apaga la música sola", btn("Elegir", (e) => menu(e, [...[15, 30, 60, 90].map((m) => ["moon", `En ${m} minutos`, () => { sleep(m); route(); }]), sleepAt && ["x", "Cancelar", () => { sleep(0); route(); }]])))),
      card("mic", "Letra", sel("lyr", "Tamaño", "En el panel de la derecha", [[17, "Pequeña"], [21, "Normal"], [26, "Grande"], [32, "Muy grande"]]), sel("off", "Ajuste de tiempo", "Si la letra va tarde, adelántala", [[-1, "1 s más tarde"], [-.5, "0,5 s más tarde"], [0, "Exacta"], [.5, "0,5 s antes"], [1, "1 s antes"], [2, "2 s antes"]])),
      card("home", "Contenido", sel("gl", "País", "Cambia estrenos, tendencias y radios", ["EC", "CO", "PE", "MX", "AR", "CL", "VE", "BO", "UY", "PY", "PA", "CR", "GT", "HN", "SV", "NI", "DO", "CU", "PR", "ES", "US", "BR", "IT", "FR", "DE", "GB", "PT", "CA", "JP", "KR", ...([DEF.gl])].filter((x, i, a) => a.indexOf(x) === i).map((c) => [c, names.of(c)]).sort((a, b) => a[1].localeCompare(b[1], "es"))), sel("hl", "Idioma del catálogo", "Nombres de géneros y secciones", [["es", "Español"], ["en", "Inglés"], ["pt", "Portugués"], ["it", "Italiano"], ["fr", "Francés"], ["de", "Alemán"]])),
      card("shield", "Privacidad y seguridad", sw("history", "Guardar historial", "Se queda en este navegador y no se envía a SAOKO"), line_("Borrar datos de este navegador", "Historial, cola y ajustes. Tu cuenta no se toca", btn("Borrar", () => sure("¿Borrar los datos de este navegador?", "Se borran el historial, la cola y los ajustes. No se puede deshacer.", "Borrar", () => { ["hist", "queue", "set", "vol"].forEach(store.del); Object.assign(set, DEF); apply(); route(); toast("Datos borrados"); }), { cls: "bad" })), line_("Las canciones usan el reproductor de YouTube", "YouTube recibe lo que reproduces, en su modo de privacidad mejorada", h("a", { class: "btn", href: "/privacidad.html", target: "_blank", rel: "noopener" }, "Privacidad")), line_("Micrófono", "Solo se usa cuando tú lo tocas. Para reconocer una canción sale una huella, nunca el sonido. Tu voz la pasa a texto tu navegador")),
      card("key", "Atajos del teclado", [["Espacio", "Reproducir o pausar"], ["Shift + →", "Siguiente canción"], ["Shift + ←", "Canción anterior"], ["← →", "Retroceder o avanzar 5 segundos"], ["↑ ↓", "Volumen"], ["M", "Silenciar"], ["K", "Modo karaoke"], ["/", "Buscar"], ["V", "Buscar con la voz"], ["O", "¿Qué canción suena?"]].map(([k, t]) => line_(t, null, h("kbd", null, k)))),
      card("info", "Ayuda", line_("SAOKO en tu teléfono", "Descargas, SAOKARAOKE con tu voz, juegos, DJ y Escuchar Juntos están en la app", h("a", { class: "btn go", href: "/#instalar" }, "Descargar")), line_("Servicio al cliente", "Escríbenos desde la página principal", h("a", { class: "btn", href: "/#soporte" }, "Abrir")), line_("Términos", null, h("a", { class: "btn", href: "/terminos.html", target: "_blank", rel: "noopener" }, "Leer")))));
  }

  // ---------------------------------------------------------------- Marco y rutas
  const NAV = [["home", "home", "Inicio"], ["search", "search", "Buscar"], ["explore", "disc", "Explorar"], ["radio", "radio", "Radio"], ["library", "lib", "Biblioteca"], null, ["liked", "heart", "Favoritas", 1], ["history", "clock", "Historial", 1], ["stats", "chart", "Tu resumen", 1], ["settings", "gear", "Configuración", 1], ["app", "ai", "Solo en la app", 1]];
  function frame() {
    $("nav").replaceChildren(h("a", { class: "brand", href: "/" }, h("img", { src: "/img/favicon.svg", alt: "" }), "SAOKO", h("small", null, "Web")), ...NAV.map((n) => n ? h("button", { class: "nav" + (n[3] ? " more-only" : ""), type: "button", "data-v": n[0], "aria-label": n[2], onclick: () => go(n[0]) }, icon(n[1]), h("span", null, n[2])) : h("div", { class: "navsep" }, "Tu espacio")));
    const q = h("input", { id: "q", type: "search", placeholder: "Busca canciones, artistas o álbumes", autocomplete: "off", maxlength: 120, "aria-label": "Buscar" }), box = h("div", { class: "sug", hidden: true }), hide = () => { box.hidden = true; }; let t = 0, n = 0;
    const run = (v) => { hide(); clearTimeout(t); n++; q.value = v; q.blur(); if (v.trim()) go("search/" + encodeURIComponent(v.trim())); };
    q.addEventListener("input", () => { clearTimeout(t); const v = q.value.trim(), me = ++n; if (!v) return hide(); t = setTimeout(async () => { try { const r = await cat({ action: "suggest", q: v }); if (me !== n || !r.list?.length) return; box.replaceChildren(...r.list.map((x) => h("button", { type: "button", onmousedown: (e) => e.preventDefault(), onclick: () => run(x) }, icon("search"), x))); box.hidden = false; } catch (e) { hide(); } }, 220); });
    q.addEventListener("keydown", (e) => { const l = [...box.children], i = l.findIndex((x) => x.classList.contains("on")); if (e.key === "Enter") run(i >= 0 && !box.hidden ? l[i].textContent : q.value); else if (e.key === "Escape") hide(); else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); l[i]?.classList.remove("on"); l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length]?.classList.add("on"); } });
    q.addEventListener("blur", () => setTimeout(hide, 150));
    $("top").replaceChildren(h("div", { class: "find" }, h("label", null, icon("search"), q), canTalk && round("mic", "Buscar con la voz", () => talk()), round("wave", "¿Qué canción suena?", () => listen()), box), h("span", { class: "space" }), h("span", { id: "acct" })); acct();
  }
  function acct() { $("acct")?.replaceChildren(S.user ? h("button", { type: "button", "aria-label": "Tu cuenta", onclick: (e) => menu(e, [["lib", "Biblioteca", () => go("library")], ["chart", "Tu resumen", () => go("stats")], ["gear", "Configuración", () => go("settings")], ["x", "Cerrar sesión", () => sb.auth.signOut({ scope: "local" })]]) }, face(myName(), S.user.user_metadata?.avatar_url)) : h("span", { class: "chips" }, round("gear", "Configuración", () => go("settings")), btn("Entrar", () => login(), { cls: "go" }))); }
  function go(to) { const n = "#/" + to; if (location.hash === n) route(); else location.hash = n; }
  async function route() {
    const parts = location.hash.startsWith("#/") ? location.hash.slice(2).split("/") : [set.start], v = Object.hasOwn(V, parts[0]) ? parts[0] : "home", me = ++S.nav, live = () => me === S.nav;
    closeMenu(); body.classList.remove("np-open"); if ($("kara")) karaoke();
    document.querySelectorAll(".nav").forEach((n) => { const on = n.dataset.v === v; n.classList.toggle("on", on); on ? n.setAttribute("aria-current", "page") : n.removeAttribute("aria-current"); });
    main.replaceChildren(); main.scrollTop = 0;
    try { await V[v](main, live, ...parts.slice(1)); } catch (e) { if (live()) { main.querySelectorAll(".sk").forEach((x) => x.remove()); main.append(empty("luna", "No se pudo cargar", e.message, btn("Reintentar", route, { cls: "go" }))); } }
    if (live()) mark();
  }
  addEventListener("hashchange", () => { shared() || route(); });
  function shared() { const m = location.hash.match(/^#v=([A-Za-z0-9_-]{6,20})(?:&|$)/); if (!m) return false; const p = new URLSearchParams(location.hash.slice(1)); history.replaceState(null, "", "#/home"); play([{ id: m[1], title: (p.get("t") || "Canción compartida").slice(0, 200), artist: (p.get("a") || "SAOKO").slice(0, 200), thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`, dur: 0 }], 0); route(); return true; }
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector(".veil")) return;
    const v = (d) => { vol = Math.max(0, Math.min(100, vol + d)); muted = false; store.set("vol", vol); setVol(); drawBar(); }, K = { " ": () => e.target.tagName !== "BUTTON" && !e.target.closest(".row") && toggle(), ArrowRight: () => e.shiftKey ? next() : seek(pos() + 5), ArrowLeft: () => e.shiftKey ? prev() : seek(pos() - 5), ArrowUp: () => v(5), ArrowDown: () => v(-5), m: () => { muted = !muted; setVol(); drawBar(); }, k: karaoke, "/": () => $("q").focus(), v: () => canTalk && talk(), o: () => listen(), Escape: () => { closeMenu(); if ($("kara")) karaoke(); body.classList.remove("np-open"); } }[e.key];
    if (K) { if (e.key !== "Escape" && !(e.key === " " && e.target.tagName === "BUTTON")) e.preventDefault(); K(); }
  });
  addEventListener("pagehide", () => { if (set.remember && cur()) store.set("queue", { q: S.queue.slice(0, 100), i: Math.min(S.i, 99) }); else store.del("queue"); });

  // ---------------------------------------------------------------- Arranque
  // El anillo de ecualizador de la app (SaokoLoading.kt): una ola da la vuelta y las barras crecen a su paso.
  const t0 = performance.now(), ring = document.querySelector("#splash canvas"), pen = ring.getContext("2d");
  (function draw(now) {
    if (!ring.isConnected) return;
    const t = set.motion ? ((now - t0) % 1250) / 1250 : .12, n = 44, W = 600, R = W * .335, w = 2 * Math.PI * W * .37 / n * .5; pen.clearRect(0, 0, W, W); pen.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const k = i / n, a = k * 2 * Math.PI - Math.PI / 2, d = ((k - t) % 1 + 1) % 1, near = Math.min(d, 1 - d), wave = Math.exp(-near * near * 34) + .38 * Math.exp(-((.5 - near) ** 2) * 60), beat = .1 * (.5 + .5 * Math.sin(2 * Math.PI * (t * 3 + k * 5))), L = W * (.02 + .12 * Math.min(1, wave + beat));
      const x = Math.cos(a), y = Math.sin(a), line = (width, alpha, color) => { pen.globalAlpha = alpha; pen.strokeStyle = color; pen.lineWidth = width; pen.beginPath(); pen.moveTo(W / 2 + x * R, W / 2 + y * R); pen.lineTo(W / 2 + x * (R + L), W / 2 + y * (R + L)); pen.stroke(); };
      if (wave > .35) line(w * 2.4, .2 * wave, "#A6A3FF"); const g = pen.createLinearGradient(W / 2 + x * R, W / 2 + y * R, W / 2 + x * (R + L), W / 2 + y * (R + L)); g.addColorStop(0, "#A6A3FF"); g.addColorStop(1, "#DAD9FF"); line(w, Math.min(1, .3 + .7 * wave), g);
    }
    if (set.motion) requestAnimationFrame(draw);
  })(t0);

  apply(); frame(); drawBar();
  const old = set.remember && store.get("queue", null);
  let begun = false;
  const begin = () => { if (begun) return; begun = true; shared() || route(); setTimeout(() => { body.classList.remove("boot"); setTimeout(() => $("splash").remove(), 500); }, Math.max(0, 1100 - (performance.now() - t0))); };
  if (sb) sb.auth.onAuthStateChange((_e, session) => { const was = S.user?.id; S.session = session; S.user = session?.user || null; acct(); if (!begun || was !== S.user?.id) setTimeout(async () => { if (S.user) { await loadLib(); if (begun) return route(); } else if (begun) { S.lib = null; S.ops = []; S.liked.clear(); drawBar(); return route(); } begin(); }, 0); });
  setTimeout(begin, sb ? 1500 : 0);
  if (old?.q?.length && !location.hash.startsWith("#v=")) { S.queue = old.q; S.i = Math.max(0, Math.min(old.i, old.q.length - 1)); const s = cur(); body.classList.add("has-song"); body.classList.toggle("own", !!s.src); if (s.src) { audio.src = s.src; $("stageArt").src = safe(s.thumb) || "img/altavoz.webp"; } else { window.addEventListener("load", loadYt); const ok = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { ok(); yt.addEventListener("onReady", () => { if (!waiting && !playing && cur() === s) yt.cueVideoById(s.id); }); }; } if (!s.live) lyrics(s); drawBar(); pane(); }
})();
