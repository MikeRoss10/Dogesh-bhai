// Shared effects for every Dogesh Bhai page: line icons, the paw cursor,
// word-by-word headlines, reveal on scroll, the scroll progress bar, a
// spotlight that follows the mouse across cards, and magnetic buttons.
// Mouse-only flourishes switch off for touch screens and reduced motion.
window.DB_FX = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const fine = matchMedia("(pointer: fine)").matches;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fancy = fine && !calm;

  // ---------- line icons (24px, stroke = currentColor) ----------
  const P = {
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    nav: '<path d="M3 11 22 2l-9 19-2-8-8-2z"/>',
    out: '<path d="M7 17 17 7M8 7h9v9"/>',
    right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    map: '<path d="M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3zM9 3v15M15 6v15"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    star: '<path fill="currentColor" stroke="none" d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/>',
    home: '<path d="m3 10.5 9-7 9 7V20a1.5 1.5 0 0 1-1.5 1.5H15V15H9v6.5H4.5A1.5 1.5 0 0 1 3 20z"/>',
    vet: '<path d="M6 3v5a4 4 0 0 0 8 0V3M6 3H4.5M14 3h1.5M10 12v2.5a5 5 0 0 0 10 0V12"/><circle cx="20" cy="10" r="2"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 1 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/>',
    siren: '<path d="M7 18v-5a5 5 0 0 1 10 0v5M4 18h16v3H4zM12 2v2M4.6 5.6l1.4 1.4M19.4 5.6 18 7M2 12h2M20 12h2"/>',
    shield: '<path d="M12 21.5s8-3.8 8-10V5.2L12 2.5 4 5.2v6.3c0 6.2 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    pin: '<path d="M12 21.5s7-6 7-11.5a7 7 0 0 0-14 0c0 5.5 7 11.5 7 11.5z"/><circle cx="12" cy="10" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    luggage: '<rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V4h6v3M9 20v1.5M15 20v1.5M9 11v5M15 11v5"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    paw: '<g fill="currentColor" stroke="none"><path d="M12 12.2c3.7 0 6.6 2.9 6.6 6 0 2.4-1.9 3.7-3.9 3.3-1.1-.2-1.8-.7-2.7-.7s-1.6.5-2.7.7c-2 .4-3.9-.9-3.9-3.3 0-3.1 2.9-6 6.6-6z"/><ellipse cx="5.4" cy="9.9" rx="2.2" ry="2.8" transform="rotate(-20 5.4 9.9)"/><ellipse cx="9.3" cy="5.6" rx="2.2" ry="2.9" transform="rotate(-8 9.3 5.6)"/><ellipse cx="14.7" cy="5.6" rx="2.2" ry="2.9" transform="rotate(8 14.7 5.6)"/><ellipse cx="18.6" cy="9.9" rx="2.2" ry="2.8" transform="rotate(20 18.6 9.9)"/></g>',
    share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  };
  const icon = (name, cls = "") => `<svg class="ic${cls ? " " + cls : ""}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ""}</svg>`;
  function hydrateIcons(root = document) {
    root.querySelectorAll("i[data-icon]").forEach((el) => { el.outerHTML = icon(el.dataset.icon, el.className); });
  }

  // ---------- headlines, reveals, counters ----------
  function splitWords(el) {
    let i = 0;
    const walk = (node) => {
      for (const n of [...node.childNodes]) {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(part); return; }
            const s = Object.assign(document.createElement("span"), { className: "w", textContent: part });
            s.style.setProperty("--i", i++);
            s.setAttribute("aria-hidden", "true");
            frag.append(s);
          });
          n.replaceWith(frag);
        } else walk(n);
      }
    };
    walk(el);
  }
  const io = "IntersectionObserver" in window ? new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  }), { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }) : null;
  function reveal(root = document) {
    root.querySelectorAll(".reveal:not(.in)").forEach((el) => (io ? io.observe(el) : el.classList.add("in")));
  }
  function countUp(el, to) {
    if (!fancy) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 1400;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 4)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- the paw cursor ----------
  const CLICKABLE = 'a, button, [role="button"], label, select, summary, .qchip, .chip, [data-hot="1"]';
  const TEXTY = 'input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]';
  function pawCursor() {
    if (!fine) return;
    document.documentElement.classList.add("has-paw");
    const c = document.createElement("div");
    c.className = "paw-cursor";
    c.innerHTML = `<span class="pc-glow"></span>${icon("paw", "pc-paw")}`;
    document.body.append(c);
    let tx = -100, ty = -100, x = tx, y = ty, rot = 0, lastX = tx, shown = false, raf = 0, down = false;
    const ease = calm ? 1 : 0.32;
    const tick = () => {
      x += (tx - x) * ease;
      y += (ty - y) * ease;
      const vx = tx - lastX; lastX = tx;
      rot += ((calm ? 0 : Math.max(-28, Math.min(28, vx * 1.6))) - rot) * 0.18;
      c.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(rot) > 0.2 ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX; ty = e.clientY;
      if (!shown) { x = tx; y = ty; shown = true; c.classList.add("on"); }
      const t = e.target;
      c.classList.toggle("is-text", !!(t.closest && t.closest(TEXTY)));
      c.classList.toggle("is-link", !!(t.closest && t.closest(CLICKABLE)));
      kick();
    }, { passive: true });
    document.addEventListener("pointerleave", () => { c.classList.remove("on"); shown = false; });
    addEventListener("blur", () => { c.classList.remove("on"); shown = false; });
    addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      down = true;
      c.classList.add("is-down");
      if (!calm) stamp(e.clientX, e.clientY, rot);
    });
    addEventListener("pointerup", () => { if (down) { down = false; c.classList.remove("is-down"); } });
  }
  // a fading paw print where you click
  function stamp(x, y, rot) {
    const s = document.createElement("span");
    s.className = "paw-stamp";
    s.innerHTML = icon("paw");
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.setProperty("--r", `${rot}deg`);
    document.body.append(s);
    s.addEventListener("animationend", () => s.remove());
  }

  // ---------- spotlight on cards + magnetic buttons ----------
  function spotlight() {
    document.addEventListener("pointermove", (e) => {
      const el = e.target.closest && e.target.closest(".spot");
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--sx", `${e.clientX - r.left}px`);
      el.style.setProperty("--sy", `${e.clientY - r.top}px`);
    }, { passive: true });
  }
  function magnetic(root = document) {
    root.querySelectorAll(".magnetic").forEach((b) => {
      if (b.dataset.mag) return;
      b.dataset.mag = 1;
      b.addEventListener("pointermove", (e) => {
        const r = b.getBoundingClientRect();
        b.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.22}px ${(e.clientY - r.top - r.height / 2) * 0.3}px`;
      });
      b.addEventListener("pointerleave", () => { b.style.translate = ""; });
    });
  }

  // ---------- morning / night theme ----------
  // "auto" follows the visitor's local clock (morning 6am–7pm); the toggle
  // cycles auto → morning → night and remembers the choice on this device.
  const MODES = ["auto", "light", "dark"];
  const LABELS = { auto: "Auto: follows your clock", light: "Morning mode", dark: "Night mode" };
  const byClock = () => { const h = new Date().getHours(); return h >= 6 && h < 19 ? "light" : "dark"; };
  function getMode() { try { const m = localStorage.getItem("db-theme"); return MODES.includes(m) ? m : "auto"; } catch { return "auto"; } }
  function applyTheme(mode = getMode()) {
    const theme = mode === "auto" ? byClock() : mode;
    const root = document.documentElement;
    const changed = root.dataset.theme !== theme;
    root.dataset.theme = theme;
    root.dataset.themeMode = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "light" ? "#FFF6E9" : "#0A0910";
    const btn = document.getElementById("themeBtn");
    if (btn) {
      btn.innerHTML = icon(mode === "auto" ? "clock" : theme === "light" ? "sun" : "moon") + `<span>${mode === "auto" ? "Auto" : theme === "light" ? "Morning" : "Night"}</span>`;
      btn.title = `${LABELS[mode]}. Click to switch.`;
      btn.setAttribute("aria-label", `${LABELS[mode]}. Click to switch.`);
    }
    if (changed) dispatchEvent(new CustomEvent("db-theme", { detail: { theme } }));
    return theme;
  }
  function themeToggle() {
    const btn = document.getElementById("themeBtn");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const next = MODES[(MODES.indexOf(getMode()) + 1) % MODES.length];
      try { localStorage.setItem("db-theme", next); } catch { /* storage unavailable */ }
      document.documentElement.classList.add("theme-anim");
      applyTheme(next);
      setTimeout(() => document.documentElement.classList.remove("theme-anim"), 700);
      const t = document.getElementById("toast");
      if (t) {
        t.textContent = next === "auto" ? `Auto mode: ${byClock() === "light" ? "morning" : "night"} colours for your time of day` : next === "light" ? "Morning mode ☀️" : "Night mode 🌙";
        t.classList.add("show");
        clearTimeout(t._h);
        t._h = setTimeout(() => t.classList.remove("show"), 2400);
      }
    });
    // keep auto mode in step with the clock while the page stays open
    setInterval(() => { if (getMode() === "auto") applyTheme("auto"); }, 5 * 60 * 1000);
  }

  function init() {
    applyTheme();
    themeToggle();
    hydrateIcons();
    $$(".words").forEach(splitWords);
    reveal();
    const sp = $(".scroll-progress"), nav = $("#nav");
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      if (sp) sp.style.setProperty("--p", `${Math.min(100, (scrollY / Math.max(1, h)) * 100)}%`);
      if (nav) nav.classList.toggle("scrolled", scrollY > 8);
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    pawCursor();
    if (fancy) { spotlight(); magnetic(); }
  }

  init();
  return { fancy, reveal, countUp, icon, hydrateIcons, theme: () => document.documentElement.dataset.theme };
})();
