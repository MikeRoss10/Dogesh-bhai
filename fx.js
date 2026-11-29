// Shared motion for every Dogesh Bhai page: word-by-word headlines, reveal on
// scroll, the scroll-progress dog, the sticky nav border, and (for mouse users
// who haven't asked for reduced motion) a paw-print trail and click hearts.
window.DB_FX = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const fancy = matchMedia("(pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  // reveal elements with .reveal as they scroll into view (also for ones added later)
  const io = "IntersectionObserver" in window ? new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  }), { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }) : null;
  function reveal(root = document) {
    root.querySelectorAll(".reveal:not(.in)").forEach((el) => (io ? io.observe(el) : el.classList.add("in")));
  }

  function countUp(el, to) {
    if (!fancy) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 1200;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function init() {
    $$(".words").forEach(splitWords);
    reveal();

    const sp = $(".scroll-progress"), nav = $("#nav");
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      if (sp) {
        sp.style.setProperty("--p", `${Math.min(100, (scrollY / Math.max(1, h)) * 100)}%`);
        sp.style.setProperty("--show", scrollY > 120 ? 1 : 0);
      }
      if (nav) nav.classList.toggle("scrolled", scrollY > 8);
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    if (!fancy) return;
    // paw-print trail behind the cursor
    let last = null, side = 1, prints = 0;
    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      if (!last) { last = { x: e.clientX, y: e.clientY }; return; }
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      if (dx * dx + dy * dy < 46 * 46 || prints > 14) return;
      const ang = Math.atan2(dy, dx), off = 7 * (side *= -1), deg = (ang * 180) / Math.PI + 90;
      const p = document.createElement("span");
      p.className = "paw-print";
      p.style.left = `${e.clientX - Math.sin(ang) * off}px`;
      p.style.top = `${e.clientY + Math.cos(ang) * off + 14}px`;
      p.style.setProperty("--rot", `${deg}deg`);
      p.style.transform = `translate(-50%, -50%) rotate(${deg}deg)`;
      document.body.append(p);
      prints++;
      p.addEventListener("animationend", () => { p.remove(); prints--; });
      last = { x: e.clientX, y: e.clientY };
    }, { passive: true });
    // little hearts on click
    addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      for (let i = 0; i < 3; i++) {
        const h = Object.assign(document.createElement("span"), { className: "heart-pop", textContent: ["🧡", "💜", "💛"][i] });
        h.style.left = `${e.clientX}px`;
        h.style.top = `${e.clientY}px`;
        h.style.setProperty("--dx", `${(i - 1) * 18 + (Math.random() * 10 - 5)}px`);
        h.style.animationDelay = `${i * 40}ms`;
        document.body.append(h);
        h.addEventListener("animationend", () => h.remove());
      }
    });
  }

  init();
  return { fancy, reveal, countUp };
})();
