(() => {
  "use strict";

  const DATA = (window.LISTINGS || []).slice();
  const PINS = window.PINCODES || {};
  const PAGE = 30;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const desktop = () => window.matchMedia("(min-width: 1081px)").matches;
  const fancy = window.matchMedia("(pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const DEFAULTS = { type: "all", city: "all", q: "", min: 0, open24: false, hasPhone: false, daycare: false, sort: "best" };
  const DAYCARE = /daycare|day care|creche|crèche|day out|play/i;
  const state = { ...DEFAULTS, shown: PAGE, me: null };
  const LABEL = { vet: "Vet", boarding: "Boarding", shelter: "Shelter" };
  const ICON = { vet: "🩺", boarding: "🏡", shelter: "🐾" };

  // ---------- Google Maps links (no API key needed) ----------
  const placeQuery = (p) => `${p.name}, ${p.address}`;
  const gDir = (p) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(placeQuery(p))}` +
    (p.placeId ? `&destination_place_id=${p.placeId}` : "");
  const gOpen = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(placeQuery(p))}` +
    (p.placeId ? `&query_place_id=${p.placeId}` : "");
  const gEmbed = (p) => `https://maps.google.com/maps?q=${encodeURIComponent(placeQuery(p))}&z=15&output=embed`;
  const telHref = (ph) => "tel:" + ph.replace(/[^\d+]/g, "");
  // Indian mobile numbers (10 digits starting 6-9) can be reached on WhatsApp
  function waHref(p) {
    const d = (p.phone || "").replace(/\D/g, "").replace(/^0/, "").replace(/^91(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(d)) return "";
    const ask = { vet: "an appointment for my pet", boarding: "boarding for my dog", shelter: "adopting or helping out" }[p.type];
    return `https://wa.me/91${d}?text=${encodeURIComponent(`Hi! I found ${p.name} on Dogesh Bhai and wanted to ask about ${ask}.`)}`;
  }
  const photoUrl = (ph, w = 600) => `/api/photo?name=${encodeURIComponent(ph.name)}&w=${w}`;

  // ---------- helpers ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const fmt = (n) => n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n);
  const fmtKm = (d) => d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`;
  function km(a, b) {
    const R = 6371, r = Math.PI / 180;
    const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("show"), 2600);
  }
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };

  // avatar: initials on a colour picked from the id
  const COLORS = ["#FFE1D1", "#EDE6FF", "#EEFBD3", "#DDF3FF", "#FFE3F0", "#FFF3C4"];
  const SKIP = new Set(["the", "dr", "dr.", "pet", "pets", "and", "&", "-", "a"]);
  function initials(name) {
    const w = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((x) => x && !SKIP.has(x.toLowerCase()));
    return ((w[0] || name)[0] + (w[1] ? w[1][0] : "")).toUpperCase();
  }
  function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
  function avatar(p, big) {
    const ph = p.photos && p.photos[0];
    return `<div class="av${big ? " big" : ""}" style="--c:${COLORS[hash(p.id) % COLORS.length]}">
      ${esc(initials(p.name))}
      ${ph ? `<img src="${photoUrl(ph, 200)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
      <span class="av-ico" aria-hidden="true">${ICON[p.type]}</span></div>`;
  }
  function rateHtml(p) {
    if (p.rating == null) return `<span class="new">New listing</span>`;
    return `<span class="rate"><span class="star" aria-hidden="true">★</span>${p.rating.toFixed(1)}
      ${p.reviews ? `<small>(${fmt(p.reviews)})</small>` : ""}</span>
      ${p.ratingSource && p.ratingSource !== "Google" ? `<span class="src">${esc(p.ratingSource)}</span>` : ""}`;
  }
  const kindHtml = (p) => `<span class="kind ${p.type}">${LABEL[p.type]}</span>${p.open24 ? `<span class="kind h24">24×7</span>` : ""}<span class="kind city">${esc(p.city || "Gurugram")}</span>`;

  // search index
  DATA.forEach((p) => {
    p.city = p.city || "Gurugram";
    p._hay = norm([p.name, p.area, p.address, p.pincode, p.city, (p.tags || []).join(" "),
      { vet: "vet veterinary clinic hospital doctor", boarding: "boarding daycare hostel kennel resort", shelter: "shelter rescue adopt adoption ngo stray welfare" }[p.type]].join(" "));
  });

  // ---------- pincode search ----------
  // A 6-digit search resolves to that pincode's centre, so every Delhi/Gurugram
  // pincode shows the places in it plus the nearest ones around it.
  function pinCtx() {
    const d = state.q.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(d)) return null;
    const p = PINS[d];
    return p ? { pin: d, lat: p[0], lng: p[1], label: p[2] } : { pin: d, unknown: true };
  }

  // ---------- filtering & sorting ----------
  function matches(p, ignoreQuery) {
    if (state.type !== "all" && p.type !== state.type) return false;
    if (state.city !== "all" && p.city !== state.city) return false;
    if (state.min > 0 && !(p.rating >= state.min)) return false;
    if (state.open24 && !p.open24) return false;
    if (state.hasPhone && !p.phone) return false;
    if (state.daycare && !(p.type === "boarding" && DAYCARE.test(p.name + " " + (p.tags || []).join(" ")))) return false;
    const q = norm(state.q);
    if (q && !ignoreQuery) {
      if (/^\d{3,5}$/.test(q)) return (p.pincode || "").startsWith(q);
      return q.split(" ").every((w) => p._hay.includes(w));
    }
    return true;
  }
  // favour high ratings backed by real review volume
  const score = (p) => p.rating == null ? 0 : (p.rating * (p.reviews || 5) + 4 * 20) / ((p.reviews || 5) + 20);
  const SORTS = {
    best: (a, b) => score(b) - score(a) || a.name.localeCompare(b.name),
    rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.reviews ?? 0) - (a.reviews ?? 0),
    reviews: (a, b) => (b.reviews ?? -1) - (a.reviews ?? -1),
    name: (a, b) => a.name.localeCompare(b.name),
    near: (a, b) => (a._d ?? 1e9) - (b._d ?? 1e9),
  };

  let current = [], pc = null;
  function compute() {
    if (state.me) DATA.forEach((p) => { p._d = km(state.me, p); });
    pc = pinCtx();
    if (pc && pc.unknown) return [];
    if (pc) {
      const base = DATA.filter((p) => matches(p, true));
      base.forEach((p) => { p._pd = km(pc, p); });
      let near = base.filter((p) => p.pincode === pc.pin || p._pd <= 5);
      if (near.length < 15) near = base.sort((a, b) => a._pd - b._pd).slice(0, Math.max(15, near.length));
      if (state.sort === "best" || state.sort === "near") {
        return near.sort((a, b) => (b.pincode === pc.pin) - (a.pincode === pc.pin) || a._pd - b._pd);
      }
      return near.sort(SORTS[state.sort]);
    }
    return DATA.filter((p) => matches(p)).sort(SORTS[state.sort] || SORTS.best);
  }

  // ---------- cards ----------
  function card(p, i) {
    const call = p.phone
      ? `<a class="btn btn-call" href="${telHref(p.phone)}">📞 Call</a>`
      : `<a class="btn btn-line" href="${gOpen(p)}" target="_blank" rel="noopener" title="Phone number is on the Google Maps listing">📞 Get number</a>`;
    const dist = pc && !pc.unknown ? `${fmtKm(p._pd)} from ${pc.pin}` : p._d != null && state.me ? `${fmtKm(p._d)} away` : "";
    return `<article class="card" data-id="${p.id}" style="animation-delay:${Math.min(i % PAGE, 10) * 35}ms">
      ${avatar(p)}
      <div class="c-main">
        <div class="c-top">${kindHtml(p)}${dist ? `<span class="dist">${dist}</span>` : ""}</div>
        <h3 data-open="${p.id}" tabindex="0" role="button">${esc(p.name)}</h3>
        <div class="c-meta">${rateHtml(p)}<span class="sep"></span><span>${esc(p.area)}</span>${p.pincode ? `<span class="sep"></span><span>${esc(p.pincode)}</span>` : ""}</div>
        <p class="addr">${esc(p.address)}</p>
        ${p.tags && p.tags.length ? `<div class="tags">${p.tags.slice(0, 4).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}
        ${p.price ? `<div class="price">${esc(p.price)}</div>` : ""}
        <div class="c-actions">
          ${call}
          <a class="btn btn-ink" href="${gDir(p)}" target="_blank" rel="noopener">🧭 Directions</a>
          <button class="btn ghost" data-open="${p.id}">Details</button>
          <button class="btn ghost icon" data-share="${p.id}" aria-label="Share ${esc(p.name)}">↗</button>
        </div>
      </div>
    </article>`;
  }

  function render() {
    current = compute();
    const noun = state.type === "all" ? "places" : { vet: "vets", boarding: state.daycare ? "daycares" : "boardings", shelter: "shelters" }[state.type];
    $("#resultsCount").innerHTML = `<b>${current.length}</b> ${noun}${state.q && !pc ? ` for “${esc(state.q)}”` : ""}`;

    const note = $("#pinNote");
    if (pc && !pc.unknown) {
      const inPin = current.filter((p) => p.pincode === pc.pin).length;
      note.innerHTML = `<span class="pn-ico">📮</span><div><b>${pc.pin}</b> · ${esc(pc.label)}<br><span>${inPin ? `${inPin} in this pincode, plus the nearest around it.` : "Nothing listed in this exact pincode yet, so here are the nearest places."}</span></div>`;
      note.hidden = false;
    } else note.hidden = true;

    $("#list").innerHTML = current.slice(0, state.shown).map(card).join("");
    $("#empty").hidden = current.length > 0;
    if (pc && pc.unknown) {
      $("#emptyTitle").textContent = `We don't know ${pc.pin} yet.`;
      $("#emptyText").textContent = "We cover every Delhi and Gurugram pincode. Double-check the number or try a nearby one.";
    } else {
      $("#emptyTitle").textContent = "Ruff, nothing here.";
      $("#emptyText").textContent = "Try a nearby pincode or area, or loosen a filter.";
    }
    const left = current.length - state.shown;
    $("#moreBtn").hidden = left <= 0;
    $("#moreBtn").textContent = `Show ${Math.min(left, PAGE)} more`;
    $("#resetBtn").hidden = JSON.stringify(pick(state)) === JSON.stringify(pick(DEFAULTS));
    updateMap();
    syncUrl();
  }
  const pick = (s) => ({ type: s.type, city: s.city, q: s.q, min: s.min, open24: s.open24, hasPhone: s.hasPhone, daycare: s.daycare });

  // ---------- map: MapLibre + OpenFreeMap, restyled in brand colours ----------
  const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
  let map = null, mapState = "idle", fitKey = "", meMarker = null, hlId = "";
  const mapVisible = () => desktop() || document.body.classList.contains("show-map");

  function loadMap() {
    if (mapState !== "idle") return;
    mapState = "loading";
    const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "vendor/maplibre/maplibre-gl.css" });
    const js = Object.assign(document.createElement("script"), { src: "vendor/maplibre/maplibre-gl.js" });
    js.onload = initMap;
    js.onerror = mapFail;
    document.head.append(css, js);
  }
  function mapFail() {
    mapState = "error";
    const m = $("#mapMsg");
    m.textContent = "The map couldn't load right now. The list still works, and every place has Google Maps directions.";
    m.hidden = false;
  }
  function brandStyle(style) {
    for (const l of style.layers) {
      const id = l.id, p = (l.paint = l.paint || {});
      if (id === "background") p["background-color"] = "#FFF3E2";
      else if (l.type === "fill" && /water/.test(id)) p["fill-color"] = "#D9CCFF";
      else if (l.type === "line" && /waterway/.test(id)) p["line-color"] = "#C4B2FF";
      else if (l.type === "fill" && /park|wood|grass/.test(id)) p["fill-color"] = "#E2F3C6";
      else if (l.type === "fill" && /residential/.test(id)) p["fill-color"] = "#FCEBD4";
      else if (id === "building") { p["fill-color"] = "#F6E1C6"; p["fill-outline-color"] = "#EBD2B0"; }
      else if (l.type === "line" && /casing/.test(id)) p["line-color"] = "#EBD3B4";
      else if (l.type === "line" && /highway|road|aeroway/.test(id)) p["line-color"] = "#FFFFFF";
      else if (l.type === "line" && /rail/.test(id)) p["line-color"] = "#E8D6C0";
      else if (l.type === "line" && /boundary/.test(id)) p["line-color"] = "#B69CFF";
      else if (l.type === "raster") p["raster-opacity"] = 0.2;
      else if (l.type === "symbol" && l.layout && l.layout["text-field"]) {
        p["text-color"] = /city|town|village/.test(id) ? "#1B1B1F" : "#6B6475";
        p["text-halo-color"] = "#FFF6E9";
        p["text-halo-width"] = 1.6;
      }
    }
    return style;
  }
  // teardrop pin with a hard shadow and an emoji, drawn once per type
  function pinImage(fill, emoji, big) {
    const s = big ? 1.3 : 1, dpr = 2, w = 40 * s, h = 52 * s;
    const c = document.createElement("canvas");
    c.width = w * dpr; c.height = h * dpr;
    const x = c.getContext("2d");
    x.scale(dpr, dpr);
    const drop = (ox, oy) => {
      x.beginPath();
      x.arc(w / 2 + ox, 18 * s + oy, 15 * s, Math.PI * 0.8, Math.PI * 0.2);
      x.lineTo(w / 2 + ox, 46 * s + oy);
      x.closePath();
    };
    x.fillStyle = "#1B1B1F"; drop(2.5, 2.5); x.fill();
    x.fillStyle = fill; drop(0, 0); x.fill();
    x.lineWidth = 2.5; x.strokeStyle = "#1B1B1F"; x.stroke();
    x.font = `${15 * s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(emoji, w / 2, 18.5 * s);
    return { width: c.width, height: c.height, data: x.getImageData(0, 0, c.width, c.height).data };
  }
  async function initMap() {
    try {
      const res = await fetch(STYLE_URL);
      if (!res.ok) throw new Error(res.status);
      const style = brandStyle(await res.json());
      map = new maplibregl.Map({
        container: "map", style, center: [77.13, 28.58], zoom: 9.4, minZoom: 8, maxZoom: 18,
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      map.on("load", () => {
        const fills = { boarding: "#FF7A3D", vet: "#B69CFF", shelter: "#FF9EC7" };
        for (const t of Object.keys(fills)) {
          map.addImage(`pin-${t}`, pinImage(fills[t], ICON[t]), { pixelRatio: 2 });
          map.addImage(`pin-${t}-hl`, pinImage("#C6F36B", ICON[t], true), { pixelRatio: 2 });
        }
        map.addSource("places", { type: "geojson", data: { type: "FeatureCollection", features: [] }, cluster: true, clusterRadius: 46, clusterMaxZoom: 13 });
        const isCluster = ["has", "point_count"];
        map.addLayer({ id: "cluster-shadow", type: "circle", source: "places", filter: isCluster,
          paint: { "circle-color": "#1B1B1F", "circle-radius": ["step", ["get", "point_count"], 17, 10, 21, 40, 26], "circle-translate": [3, 3] } });
        map.addLayer({ id: "clusters", type: "circle", source: "places", filter: isCluster,
          paint: { "circle-color": ["step", ["get", "point_count"], "#C6F36B", 10, "#FFE066", 40, "#FF7A3D"],
            "circle-radius": ["step", ["get", "point_count"], 17, 10, 21, 40, 26], "circle-stroke-width": 2.5, "circle-stroke-color": "#1B1B1F" } });
        map.addLayer({ id: "cluster-count", type: "symbol", source: "places", filter: isCluster,
          layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-allow-overlap": true },
          paint: { "text-color": "#1B1B1F" } });
        map.addLayer({ id: "pins", type: "symbol", source: "places", filter: ["!", isCluster],
          layout: { "icon-image": ["concat", "pin-", ["get", "type"]], "icon-anchor": "bottom", "icon-allow-overlap": true } });

        map.on("click", "clusters", async (e) => {
          const f = e.features[0];
          const z = await map.getSource("places").getClusterExpansionZoom(f.properties.cluster_id);
          map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.3, duration: 600 });
        });
        map.on("click", "pins", (e) => {
          const p = DATA.find((x) => x.id === e.features[0].properties.id);
          if (!p) return;
          new maplibregl.Popup({ offset: [0, -40], maxWidth: "260px" }).setLngLat([p.lng, p.lat]).setHTML(
            `<div class="pop"><b>${esc(p.name)}</b><small>${p.rating != null ? `★ ${p.rating.toFixed(1)} · ` : ""}${esc(p.area)}</small>
            <div class="row">${p.phone ? `<a class="call" href="${telHref(p.phone)}">Call</a>` : ""}<a class="go" href="${gDir(p)}" target="_blank" rel="noopener">Directions</a><a href="#" data-open="${p.id}">Details</a></div></div>`).addTo(map);
          highlightCard(p.id);
        });
        const paw = "url(assets/cursor/paw.svg) 15 5, pointer";
        for (const l of ["clusters", "pins"]) {
          map.on("mouseenter", l, () => { map.getCanvas().style.cursor = paw; });
          map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; });
        }
        mapState = "ready";
        fitKey = "";
        updateMap();
      });
      map.on("error", (e) => { if (mapState === "loading") mapFail(); console.warn("map", e.error || e); });
    } catch (e) {
      console.warn("map", e);
      mapFail();
    }
  }
  function updateMap() {
    if (!mapVisible()) return;
    if (mapState === "idle") { loadMap(); return; }
    if (mapState !== "ready") return;
    map.resize();
    map.getSource("places").setData({
      type: "FeatureCollection",
      features: current.map((p) => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] }, properties: { id: p.id, type: p.type } })),
    });
    if (state.me) {
      if (!meMarker) {
        const el = Object.assign(document.createElement("div"), { title: "You" });
        el.style.cssText = "width:18px;height:18px;border-radius:50%;background:#C6F36B;border:3px solid #1B1B1F;box-shadow:0 0 0 6px rgba(198,243,107,.45)";
        meMarker = new maplibregl.Marker({ element: el });
      }
      meMarker.setLngLat([state.me.lng, state.me.lat]).addTo(map);
    }
    const key = current.map((p) => p.id).join(",");
    if (key === fitKey || !current.length) return;
    fitKey = key;
    if (current.length === 1) { map.flyTo({ center: [current[0].lng, current[0].lat], zoom: 14, duration: 800 }); return; }
    const b = new maplibregl.LngLatBounds();
    current.forEach((p) => b.extend([p.lng, p.lat]));
    if (pc && !pc.unknown) b.extend([pc.lng, pc.lat]);
    map.fitBounds(b, { padding: 50, maxZoom: 14, duration: 800 });
  }
  function lightPin(id) {
    if (mapState !== "ready" || id === hlId) return;
    hlId = id || "";
    map.setLayoutProperty("pins", "icon-image", ["case", ["==", ["get", "id"], hlId],
      ["concat", "pin-", ["get", "type"], "-hl"], ["concat", "pin-", ["get", "type"]]]);
    map.setLayoutProperty("pins", "symbol-sort-key", ["case", ["==", ["get", "id"], hlId], 1, 0]);
  }
  function highlightCard(id) {
    $$(".card.hl").forEach((c) => c.classList.remove("hl"));
    const el = $(`.card[data-id="${id}"]`);
    if (el && desktop()) { el.classList.add("hl"); el.scrollIntoView({ behavior: "smooth", block: "center" }); }
  }

  // ---------- detail drawer ----------
  const dlg = $("#detail");
  function openDetail(id) {
    const p = DATA.find((x) => x.id === id);
    if (!p) return;
    $("#dAv").outerHTML = avatar(p, true).replace('class="av', 'id="dAv" class="av');
    $("#dKind").innerHTML = kindHtml(p);
    $("#dTitle").textContent = p.name;
    $("#dRating").innerHTML = `<div class="c-meta">${rateHtml(p)}<span class="sep"></span><span>${esc(p.area)}</span></div>`;
    $("#dAddr").textContent = [p.address, p.pincode && !(p.address || "").includes(p.pincode) ? p.pincode : ""].filter(Boolean).join(" · ");
    const call = $("#dCall");
    if (p.phone) {
      $("#dPhone").innerHTML = `<a href="${telHref(p.phone)}">${esc(p.phone)}</a>`;
      call.href = telHref(p.phone); call.textContent = "📞 Call"; call.removeAttribute("target");
    } else {
      $("#dPhone").textContent = "Not listed yet. Check the Google Maps listing.";
      call.href = gOpen(p); call.textContent = "📞 Get number"; call.target = "_blank";
    }
    const wa = waHref(p);
    $("#dWa").hidden = !wa; if (wa) $("#dWa").href = wa;
    $("#dDir").href = gDir(p);
    $("#dOpen").href = gOpen(p);
    $("#dShare").dataset.share = p.id;
    $("#dWebRow").hidden = !p.website;
    if (p.website) { $("#dWeb").href = p.website; $("#dWeb").textContent = p.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""); }
    $("#dPriceRow").hidden = !p.price;
    $("#dPrice").textContent = p.price || "";
    $("#dTags").innerHTML = (p.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join("");
    const gal = $("#dGallery");
    gal.innerHTML = (p.photos || []).map((ph) => `<figure><img src="${photoUrl(ph, 800)}" alt="Photo of ${esc(p.name)}" loading="lazy" onerror="this.parentNode.remove()">
      ${ph.author ? `<figcaption>📷 ${ph.authorUri ? `<a href="${esc(ph.authorUri)}" target="_blank" rel="noopener">${esc(ph.author)}</a>` : esc(ph.author)}</figcaption>` : ""}</figure>`).join("");
    gal.hidden = !(p.photos && p.photos.length);
    $("#dFrame").src = gEmbed(p);
    openDialog(dlg);
    dlg.scrollTop = 0;
    history.replaceState(null, "", setParam(location.href, "place", p.id));
  }
  function openDialog(d) { if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); }
  function closeDialog(d) { d.close ? d.close() : d.removeAttribute("open"); }
  dlg.addEventListener("close", () => {
    $("#dFrame").src = "about:blank";
    history.replaceState(null, "", setParam(location.href, "place", ""));
  });
  $("#dClose").addEventListener("click", () => closeDialog(dlg));
  [dlg, $("#sos")].forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); }));

  // ---------- emergency sheet ----------
  const sos = $("#sos");
  function renderSos() {
    const vets = DATA.filter((p) => p.type === "vet" && p.open24);
    if (state.me) vets.forEach((p) => { p._d = km(state.me, p); });
    vets.sort(state.me ? (a, b) => a._d - b._d : (a, b) => score(b) - score(a));
    $("#sosSub").textContent = state.me
      ? "Nearest vets listed as open 24×7. Call before you leave so they're ready for you."
      : "Vets listed as open 24×7, best rated first. Call before you leave so they're ready for you.";
    $("#sosLocate").hidden = !!state.me;
    $("#sosList").innerHTML = vets.slice(0, 15).map((p, i) => `<li style="animation-delay:${i * 40}ms">
      <b>${esc(p.name)}</b>
      <small>${state.me ? `${fmtKm(p._d)} · ` : ""}${p.rating != null ? `★ ${p.rating.toFixed(1)} · ` : ""}${esc(p.area)}, ${esc(p.city)}</small>
      ${p.phone ? `<a class="btn btn-call" href="${telHref(p.phone)}">📞 Call</a>` : `<a class="btn btn-ink" href="${gDir(p)}" target="_blank" rel="noopener">🧭 Go</a>`}
    </li>`).join("");
  }
  $("#sosClose").addEventListener("click", () => closeDialog(sos));
  $("#sosLocate").addEventListener("click", () => locate(renderSos));

  async function share(id) {
    const p = DATA.find((x) => x.id === id);
    const url = setParam(location.origin + location.pathname, "place", id);
    const text = `${p.name}${p.phone ? ` (${p.phone})` : ""}: found on Dogesh Bhai`;
    try {
      if (navigator.share) { await navigator.share({ title: p.name, text, url }); return; }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast("Link copied 🐾");
    } catch { /* share cancelled */ }
  }

  // ---------- URL state ----------
  function setParam(href, k, v) {
    const u = new URL(href);
    if (v) u.searchParams.set(k, v); else u.searchParams.delete(k);
    return u.toString();
  }
  function syncUrl() {
    const u = new URL(location.href);
    const set = (k, v) => (v ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    set("type", state.type !== "all" && state.type);
    set("city", state.city !== "all" && state.city);
    set("q", state.q);
    set("min", state.min || "");
    set("open24", state.open24 ? "1" : "");
    set("phone", state.hasPhone ? "1" : "");
    set("daycare", state.daycare ? "1" : "");
    set("sort", !["best", "near"].includes(state.sort) && state.sort);
    history.replaceState(null, "", u);
  }
  function readUrl() {
    const sp = new URLSearchParams(location.search);
    state.type = ["boarding", "vet", "shelter"].includes(sp.get("type")) ? sp.get("type") : "all";
    state.city = ["Delhi", "Gurugram"].includes(sp.get("city")) ? sp.get("city") : "all";
    state.q = sp.get("q") || "";
    state.min = +sp.get("min") || 0;
    state.open24 = sp.get("open24") === "1";
    state.hasPhone = sp.get("phone") === "1";
    state.daycare = sp.get("daycare") === "1";
    state.sort = SORTS[sp.get("sort")] ? sp.get("sort") : "best";
    return sp.get("place");
  }

  // ---------- controls ----------
  function syncControls() {
    $$(".tab").forEach((b) => { const on = b.dataset.type === state.type; b.classList.toggle("active", on); b.setAttribute("aria-selected", on); });
    $$(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.city === state.city));
    const chipOn = { min4: state.min === 4, min45: state.min === 4.5, open24: state.open24, hasPhone: state.hasPhone, daycare: state.daycare, near: state.sort === "near" };
    $$("[data-chip]").forEach((c) => { c.classList.toggle("on", !!chipOn[c.dataset.chip]); c.setAttribute("aria-pressed", !!chipOn[c.dataset.chip]); });
    if (document.activeElement !== $("#q")) $("#q").value = state.q;
    $("#area").value = AREAS.some((a) => a.name === state.q) ? state.q : "";
    $("#pin").value = PINS[state.q] ? state.q : "";
    $("#sort").value = state.sort;
  }
  function update(patch, scroll) {
    Object.assign(state, patch, { shown: PAGE });
    // a pincode search covers both cities, so don't let the city switch hide it
    if (patch.q && /^\d{6}$/.test(patch.q.trim())) state.city = "all";
    syncControls();
    render();
    if (scroll) $("#explore").scrollIntoView({ behavior: "smooth" });
  }

  // areas with counts, used by the area picker, the suggestions and the marquee
  const AREAS = (() => {
    const m = new Map();
    for (const p of DATA) {
      if (!p.area || p.area === p.city) continue;
      const k = p.area + "|" + p.city;
      m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m].map(([k, n]) => { const [name, city] = k.split("|"); return { name, city, n }; });
  })();

  function fillSelects() {
    const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
    const byCity = (c) => AREAS.filter((a) => a.city === c && a.n >= 2).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    $("#area").insertAdjacentHTML("beforeend", ["Delhi", "Gurugram"].map((c) =>
      `<optgroup label="${c}">${byCity(c).map((a) => opt(a.name, `${a.name} (${a.n})`)).join("")}</optgroup>`).join(""));
    const pins = Object.keys(PINS).sort();
    const grp = (test, label) => `<optgroup label="${label}">${pins.filter(test).map((p) => opt(p, `${p} · ${PINS[p][2]}`)).join("")}</optgroup>`;
    $("#pin").insertAdjacentHTML("beforeend", grp((p) => p.startsWith("110"), "Delhi") + grp((p) => !p.startsWith("110"), "Gurugram"));
  }

  // ---------- search suggestions ----------
  const sugEl = $("#suggest"), qEl = $("#q");
  let sugItems = [], sugIdx = -1;
  function buildSuggestions(text) {
    const t = norm(text);
    if (t.length < 2) return [];
    const out = [];
    if (/^\d+$/.test(t)) {
      const count = (pin) => DATA.filter((p) => p.pincode === pin).length;
      Object.keys(PINS).filter((p) => p.startsWith(t)).slice(0, 8).forEach((pin) =>
        out.push({ kind: "pin", value: pin, main: `${pin} · ${PINS[pin][2]}`, side: count(pin) ? `${count(pin)} here` : "nearest", ico: "📮" }));
      return out;
    }
    const areas = AREAS.filter((a) => norm(a.name).includes(t))
      .sort((a, b) => norm(b.name).startsWith(t) - norm(a.name).startsWith(t) || b.n - a.n).slice(0, 4);
    if (areas.length) out.push({ head: "Areas" }, ...areas.map((a) => ({ kind: "area", value: a.name, main: a.name, side: `${a.city} · ${a.n}`, ico: "📍" })));
    const places = DATA.filter((p) => norm(p.name).includes(t)).sort((a, b) => score(b) - score(a)).slice(0, 5);
    if (places.length) out.push({ head: "Places" }, ...places.map((p) => ({ kind: "place", value: p.id, main: p.name, side: `${p.area}`, ico: ICON[p.type] })));
    return out;
  }
  function showSuggestions() {
    sugItems = buildSuggestions(qEl.value);
    sugIdx = -1;
    if (!sugItems.length) { hideSuggestions(); return; }
    sugEl.innerHTML = sugItems.map((s, i) => s.head ? `<li class="s-head" role="presentation">${s.head}</li>` :
      `<li role="option" id="sg${i}" data-i="${i}" aria-selected="false"><span class="s-ico">${s.ico}</span><span class="s-main">${esc(s.main)}</span><small>${esc(s.side)}</small></li>`).join("");
    sugEl.hidden = false;
    qEl.setAttribute("aria-expanded", "true");
  }
  function hideSuggestions() { sugEl.hidden = true; qEl.setAttribute("aria-expanded", "false"); qEl.removeAttribute("aria-activedescendant"); }
  function moveSuggestion(dir) {
    const idxs = sugItems.map((s, i) => (s.head ? -1 : i)).filter((i) => i >= 0);
    if (!idxs.length) return;
    const pos = idxs.indexOf(sugIdx);
    sugIdx = idxs[(pos + dir + idxs.length) % idxs.length];
    $$("li[role=option]", sugEl).forEach((li) => li.setAttribute("aria-selected", +li.dataset.i === sugIdx));
    qEl.setAttribute("aria-activedescendant", `sg${sugIdx}`);
  }
  function chooseSuggestion(i) {
    const s = sugItems[i];
    hideSuggestions();
    if (!s) return;
    if (s.kind === "place") { openDetail(s.value); return; }
    qEl.value = s.value;
    update({ q: s.value }, true);
  }

  function locate(done) {
    if (!navigator.geolocation) { toast("Location isn't available on this device"); return; }
    toast("Sniffing out your location… 🐕");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        toast("Sorted by distance from you 📍");
        done ? done() : update({ sort: "near", q: pinCtx() ? "" : state.q }, true);
      },
      () => toast("Couldn't get your location. Try a pincode instead."),
      { timeout: 10000, maximumAge: 300000 }
    );
  }

  function runIntent(kind) {
    const base = { ...DEFAULTS, city: state.city };
    if (kind === "travel") base.type = "boarding";
    if (kind === "vet") base.type = "vet";
    if (kind === "shelter") base.type = "shelter";
    if (kind === "daycare") Object.assign(base, { type: "boarding", daycare: true });
    update(base, true);
  }

  // ---------- motion ----------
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
  function setupMotion() {
    $$(".words").forEach(splitWords);
    // reveal on scroll
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((ents) => ents.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      }), { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
      $$(".reveal").forEach((el) => io.observe(el));
    } else $$(".reveal").forEach((el) => el.classList.add("in"));

    // scroll progress with a running dog
    const sp = $(".scroll-progress");
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      sp.style.setProperty("--p", `${Math.min(100, (scrollY / Math.max(1, h)) * 100)}%`);
      sp.style.setProperty("--show", scrollY > 120 ? 1 : 0);
      $("#nav").classList.toggle("scrolled", scrollY > 8);
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    if (!fancy) return;
    // hero parallax
    const art = $("#heroArt"), hero = $(".hero");
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      art.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5) * 2);
      art.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5) * 2);
    });
    hero.addEventListener("pointerleave", () => { art.style.setProperty("--mx", 0); art.style.setProperty("--my", 0); });
    // 3D tilt on the need cards
    $$(".intent").forEach((c) => {
      c.addEventListener("pointermove", (e) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
        c.style.setProperty("--rx", `${-((e.clientY - r.top) / r.height - 0.5) * 12}deg`);
      });
      c.addEventListener("pointerleave", () => { c.style.setProperty("--rx", "0deg"); c.style.setProperty("--ry", "0deg"); });
    });
    // paw-print trail behind the cursor
    let last = null, side = 1, prints = 0;
    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      if (!last) { last = { x: e.clientX, y: e.clientY }; return; }
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      if (dx * dx + dy * dy < 46 * 46 || prints > 14) return;
      const ang = Math.atan2(dy, dx), off = 7 * (side *= -1);
      const p = document.createElement("span");
      p.className = "paw-print";
      p.style.left = `${e.clientX - Math.sin(ang) * off}px`;
      p.style.top = `${e.clientY + Math.cos(ang) * off + 14}px`;
      p.style.setProperty("--rot", `${(ang * 180) / Math.PI + 90}deg`);
      p.style.transform = `translate(-50%, -50%) rotate(${(ang * 180) / Math.PI + 90}deg)`;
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
  function fillMarquee() {
    const top = AREAS.slice().sort((a, b) => b.n - a.n).slice(0, 22).map((a) => a.name);
    const html = top.map((n) => `<span>${esc(n)}</span>`).join("");
    $("#marquee").innerHTML = html + html;
  }

  function bind() {
    $$(".tab").forEach((b) => b.addEventListener("click", () => update({ type: b.dataset.type, daycare: b.dataset.type === "boarding" && state.daycare })));
    $$(".seg-btn").forEach((b) => b.addEventListener("click", () => update({ city: b.dataset.city, q: pinCtx() ? "" : state.q })));
    let deb;
    qEl.addEventListener("input", () => {
      showSuggestions();
      clearTimeout(deb);
      deb = setTimeout(() => update({ q: qEl.value.trim() }), 250);
    });
    qEl.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" && !sugEl.hidden) { e.preventDefault(); moveSuggestion(1); }
      else if (e.key === "ArrowUp" && !sugEl.hidden) { e.preventDefault(); moveSuggestion(-1); }
      else if (e.key === "Escape") hideSuggestions();
      else if (e.key === "Enter") {
        e.preventDefault();
        if (!sugEl.hidden && sugIdx >= 0) chooseSuggestion(sugIdx);
        else { hideSuggestions(); update({ q: qEl.value.trim() }, true); }
      }
    });
    qEl.addEventListener("focus", showSuggestions);
    sugEl.addEventListener("pointerdown", (e) => { const li = e.target.closest("li[data-i]"); if (li) { e.preventDefault(); chooseSuggestion(+li.dataset.i); } });
    document.addEventListener("click", (e) => { if (!e.target.closest(".search-wrap")) hideSuggestions(); });
    $("#goBtn").addEventListener("click", () => { hideSuggestions(); update({ q: qEl.value.trim() }, true); });
    $$("[data-q]").forEach((c) => c.addEventListener("click", () => update({ q: c.dataset.q }, true)));

    $$("[data-chip]").forEach((c) => c.addEventListener("click", () => {
      const k = c.dataset.chip;
      if (k === "min4") update({ min: state.min === 4 ? 0 : 4 });
      if (k === "min45") update({ min: state.min === 4.5 ? 0 : 4.5 });
      if (k === "open24") update({ open24: !state.open24 });
      if (k === "hasPhone") update({ hasPhone: !state.hasPhone });
      if (k === "daycare") update(state.daycare ? { daycare: false } : { daycare: true, type: "boarding" });
      if (k === "near") state.sort === "near" ? update({ sort: "best" }) : (state.me ? update({ sort: "near", q: pinCtx() ? "" : state.q }, c.classList.contains("qchip")) : locate());
    }));
    $("#area").addEventListener("change", (e) => update({ q: e.target.value }));
    $("#pin").addEventListener("change", (e) => update({ q: e.target.value }));
    $("#sort").addEventListener("change", (e) => {
      if (e.target.value === "near" && !state.me) { e.target.value = state.sort; locate(); return; }
      update({ sort: e.target.value });
    });
    const reset = () => update({ ...DEFAULTS, sort: state.me ? "near" : "best" });
    $("#resetBtn").addEventListener("click", reset);
    $("#emptyReset").addEventListener("click", reset);
    $("#moreBtn").addEventListener("click", () => { state.shown += PAGE; const y = scrollY; render(); scrollTo(0, y); });

    $$("[data-intent]").forEach((b) => b.addEventListener("click", () => runIntent(b.dataset.intent)));
    $$("[data-sos]").forEach((b) => b.addEventListener("click", () => { renderSos(); openDialog(sos); }));
    $$("[data-jump]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); update({ ...DEFAULTS, city: state.city, type: a.dataset.jump }, true); }));

    // map toggle (tablet/mobile)
    $("#mapFab").addEventListener("click", () => {
      const on = document.body.classList.toggle("show-map");
      $("#mapFab span").textContent = on ? "📋 List" : "🗺️ Map";
      if (on) { fitKey = ""; updateMap(); }
    });
    let wasDesktop = desktop();
    addEventListener("resize", () => {
      if (desktop() !== wasDesktop) { wasDesktop = desktop(); fitKey = ""; updateMap(); }
    });
    // load the map only once its column is about to be seen
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([en], obs) => { if (en.isIntersecting && desktop()) { loadMap(); obs.disconnect(); } }, { rootMargin: "300px" }).observe($("#mapCol"));
    }

    // list ↔ map hover link
    $("#list").addEventListener("mouseover", (e) => { const c = e.target.closest(".card"); if (c) lightPin(c.dataset.id); });
    $("#list").addEventListener("mouseleave", () => lightPin(""));

    // delegated actions
    document.addEventListener("click", (e) => {
      const o = e.target.closest("[data-open]");
      if (o) { e.preventDefault(); openDetail(o.dataset.open); return; }
      const s = e.target.closest("[data-share]");
      if (s) share(s.dataset.share);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.matches("h3[data-open]")) openDetail(e.target.dataset.open);
    });
    new IntersectionObserver(([en]) => document.body.classList.toggle("in-explore", en.isIntersecting), { rootMargin: "-30% 0px -30% 0px" })
      .observe($("#explore"));

    // checklist (remembered on this device)
    const boxes = $$("#clList input");
    const saved = store.get("db-checklist") || [];
    boxes.forEach((b, i) => { b.checked = !!saved[i]; });
    const sync = () => {
      const n = boxes.filter((b) => b.checked).length;
      $("#clCount").textContent = `${n}/${boxes.length}`;
      $("#clBar").style.width = `${(n / boxes.length) * 100}%`;
      $("#clDone").hidden = n !== boxes.length;
      store.set("db-checklist", boxes.map((b) => b.checked));
    };
    boxes.forEach((b) => b.addEventListener("change", sync));
    sync();
  }

  // ---------- boot ----------
  fillSelects();
  fillMarquee();
  const deepPlace = readUrl();
  syncControls();
  setupMotion();
  bind();
  render();

  countUp($("#mTotal"), DATA.length);
  countUp($("#mShelter"), DATA.filter((p) => p.type === "shelter").length);

  if (deepPlace) openDetail(deepPlace);
})();
