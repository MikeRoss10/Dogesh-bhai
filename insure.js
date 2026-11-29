(() => {
  "use strict";

  const INS = window.INSURANCE;
  const COVERS = INS.covers;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rupee = (n) => "₹" + Number(n).toLocaleString("en-IN");

  // What a pet parent can ask for, mapped onto the plans' cover keys
  const NEEDS = [
    { key: "surgery", label: "🏥 Surgery & hospital", covers: ["surgery"] },
    { key: "illness", label: "🤒 Illness", covers: ["illness"] },
    { key: "opd", label: "🩺 Vet visits (OPD)", covers: ["opd"] },
    { key: "critical", label: "🎗️ Cancer / serious illness", covers: ["critical"] },
    { key: "liability", label: "⚖️ Bites & liability", covers: ["liability"] },
    { key: "theft", label: "🔎 Lost or stolen", covers: ["theft"] },
    { key: "death", label: "🕊️ Death cover", covers: ["death"] },
    { key: "preexisting", label: "📋 Existing condition", covers: ["preexisting"] },
  ];

  const dog = { age: null, size: "", breed: "", budget: null, needs: new Set(), cheapest: false, text: "" };

  // ---------- understanding a free-text query (English + Hinglish) ----------
  const BREEDS = {
    small: ["shih tzu", "shihtzu", "pug", "pomeranian", "pom", "chihuahua", "maltese", "lhasa", "lhasa apso", "dachshund", "yorkie", "yorkshire", "papillon", "toy poodle", "pekingese", "spitz", "jack russell", "miniature"],
    medium: ["beagle", "indie", "desi", "cocker", "spaniel", "bulldog", "french bulldog", "corgi", "border collie", "husky", "siberian husky", "shiba", "poodle", "pariah", "mongrel"],
    large: ["lab", "labrador", "golden", "retriever", "german shepherd", "gsd", "alsatian", "boxer", "doberman", "rottweiler", "rottie", "dalmatian", "akita", "malamute", "belgian", "great pyrenees", "rajapalayam", "kombai", "mudhol", "kanni"],
    giant: ["great dane", "mastiff", "saint bernard", "st bernard", "newfoundland", "tibetan mastiff", "bullmastiff", "cane corso", "irish wolfhound", "leonberger"],
  };
  const NEED_WORDS = {
    surgery: /surger|operation|hospital|admit|accident|fracture|injur/,
    illness: /ill|sick|disease|bimar|infection|tick fever|parvo|vomit/,
    opd: /opd|vet visit|check ?up|consult|routine|clinic visit|doctor visit/,
    critical: /cancer|tumou?r|critical|terminal|kidney|liver|heart|organ/,
    liability: /bite|biting|kaat|third.?party|liabilit|aggressive|attack/,
    theft: /lost|stolen|steal|theft|missing|chori|kho gay|run away|ran away/,
    death: /\bdeath\b|\bdies?\b|\bdied\b|mortality|life cover|\bmaut\b/,
    preexisting: /already has|existing|pre.?existing|has (a |an )?(hip|skin|heart|kidney|allerg|problem|condition|issue)|chronic|dysplasia|already (sick|ill)/,
  };
  function parse(text) {
    const t = " " + text.toLowerCase().replace(/[,.!?]/g, " ") + " ";
    const out = { needs: new Set(), notes: [] };
    // age: "6 year", "6 saal", "8 months", "puppy", "senior"
    let m = t.match(/(\d+(?:\.\d+)?)\s*(?:-|\s)?\s*(years?|yrs?|y\/?o|saal|sal|baras)\b/);
    if (m) out.age = +m[1];
    else if ((m = t.match(/(\d+(?:\.\d+)?)\s*(?:-|\s)?\s*(months?|mos?|mahin[ae]?|mahine)\b/))) out.age = +(m[1] / 12).toFixed(2);
    else if (/\bpupp(y|ies)\b|\bpup\b|\bbachcha\b/.test(t)) out.age = 0.5;
    else if (/\bsenior\b|\bold dog\b|\bbudha\b|\bbudhi\b/.test(t)) out.age = 9;
    // size + breed type
    for (const [size, list] of Object.entries(BREEDS)) {
      const hit = list.find((b) => new RegExp(`\\b${b}s?\\b`).test(t));
      if (hit && (!out.size || size === "giant")) { out.size = size; out.breedWord = hit; }
    }
    if (/\b(small|tiny|chhot)/.test(t) && !out.size) out.size = "small";
    if (/\b(big|large|bada|badi)\b/.test(t) && !out.size) out.size = "large";
    if (/\b(indie|desi|street|stray|mixed|mongrel|pariah|adopted)\b/.test(t)) out.breed = "indie";
    else if (out.breedWord && !["indie", "desi", "pariah", "mongrel"].includes(out.breedWord)) out.breed = "pedigree";
    else if (/\b(pedigree|purebred|pure breed|kci)\b/.test(t)) out.breed = "pedigree";
    // budget: "under 3000", "budget ₹3,000", "3k", "below 2k"
    m = t.match(/(?:under|below|within|less than|max(?:imum)?|budget(?: of| is)?|upto|up to|tak|se kam)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)\s*(k)?/) ||
        t.match(/(?:rs\.?|inr|₹)\s*(\d[\d,]*)\s*(k)?/) || t.match(/\b(\d+(?:\.\d+)?)\s*(k)\b/);
    if (m) {
      const n = parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
      if (n >= 200 && n <= 100000) out.budget = n;
    }
    if (/cheap|sasta|affordable|low cost|lowest/.test(t)) out.cheapest = true;
    for (const [k, re] of Object.entries(NEED_WORDS)) if (re.test(t)) out.needs.add(k);
    if (/vaccin|vaccine|teeka/.test(t)) out.notes.push("No plan in India pays for routine vaccination, but most need your dog's vaccines to be up to date.");
    if (/\bcat\b|\bcats\b|billi/.test(t)) out.notes.push("Cats: HDFC ERGO, ICICI Lombard and Universal Sompo also cover cats.");
    return out;
  }

  // ---------- eligibility & scoring ----------
  function ageLimits(p) {
    const giant = dog.size === "giant";
    return { min: p.entryMin, max: giant && p.entryMaxGiant != null ? p.entryMaxGiant : p.entryMax };
  }
  function eligibility(p) {
    if (dog.age == null) return { ok: true };
    const { min, max } = ageLimits(p);
    if (min != null && dog.age < min) return { ok: false, why: `Your dog is too young: entry from ${fmtAge(min)}` };
    if (max != null && dog.age > max) return { ok: false, why: `Entry only up to ${fmtAge(max)}${dog.size === "giant" && p.entryMaxGiant != null ? " for giant breeds" : ""}` };
    if (max == null) return { ok: true, unsure: true };
    return { ok: true };
  }
  function fmtAge(y) {
    if (y < 1) { const mo = Math.round(y * 12); return mo <= 2 ? `${Math.round(y * 52)} weeks` : `${mo} months`; }
    return `${+y.toFixed(1)} yrs`;
  }
  function ageRange(p) {
    const { min, max } = ageLimits(p);
    if (min == null && max == null) return "Not published";
    return `${min != null ? fmtAge(min) : "?"} – ${max != null ? fmtAge(max) : "?"}`;
  }
  const VAL = { yes: 3, opt: 2, no: -3 };
  function assess(p) {
    const el = eligibility(p);
    const why = [], watch = [];
    let score = Object.values(p.covers).reduce((s, v) => s + (v === "yes" ? 1 : v === "opt" ? 0.5 : 0), 0);
    for (const n of dog.needs) {
      const v = p.covers[n];
      const label = COVERS[n].label;
      if (v === "yes") { score += VAL.yes; why.push(n === "preexisting" ? "Covers pre-existing conditions (after 12 months of continuous cover)" : `Covers ${label.toLowerCase()}`); }
      else if (v === "opt") { score += VAL.opt; why.push(`${label} as an add-on`); }
      else if (v === "no") { score += VAL.no; watch.push(`Doesn't cover ${label.toLowerCase()}`); }
      else watch.push(`${label}: not stated, so ask the insurer`);
    }
    if (dog.needs.has("preexisting") && p.covers.preexisting === "yes") { score += 5; }
    if (dog.breed === "indie" && /indie|indigenous|non-pedigree/i.test(p.pets)) { score += 1.5; why.push("Explicitly covers indie dogs"); }
    if (dog.budget) {
      if (p.from != null && p.from <= dog.budget) { score += 1.5; why.push(`Starts from ${rupee(p.from)}/yr, within your budget`); }
      else if (p.from != null) { score -= 3; watch.push(`Starts from ${rupee(p.from)}/yr, above your ${rupee(dog.budget)} budget`); }
      else watch.push("Price only on a quote");
    }
    if (dog.cheapest) {
      // published starting prices dominate when someone asks for the cheapest plan
      if (p.from != null) { score += 4 - p.from / 500; if (p.from <= 500) why.push(`One of the cheapest: from ${rupee(p.from)}/yr`); }
      else score -= 1;
    }
    if (dog.age != null && dog.age >= 7 && el.ok && !el.unsure) { score += 1; why.push(`Takes dogs up to ${fmtAge(ageLimits(p).max)}`); }
    if (el.unsure && dog.age != null) watch.push("Age limits not published, so confirm your dog qualifies");
    if (!el.ok) watch.unshift(el.why);
    if (p.govt) why.push("Government-owned insurer");
    return { p, el, score: el.ok ? score : -99, why, watch };
  }

  // ---------- rendering ----------
  const MAX_CMP = 3;
  const compare = new Set();
  function initials(name) { return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase(); }
  function coverChips(p) {
    const order = Object.keys(COVERS).filter((k) => p.covers[k] != null);
    order.sort((a, b) => ({ yes: 0, opt: 1, no: 2 }[p.covers[a]] - { yes: 0, opt: 1, no: 2 }[p.covers[b]]));
    return order.map((k) => {
      const v = p.covers[k];
      const pre = { yes: "✔", opt: "＋", no: "✘" }[v];
      return `<span class="cv ${v}" title="${esc(COVERS[k].plain)}${v === "opt" ? " (add-on)" : v === "no" ? " (not covered)" : ""}">${pre} ${esc(COVERS[k].label)}</span>`;
    }).join("");
  }
  function planCard(a, i, isPick, pct) {
    const { p, el } = a;
    const showWhy = isPick ? a.why.slice(0, 4) : p.highlights.slice(0, 2);
    const showWatch = isPick ? a.watch.slice(0, 3) : (el.ok ? [] : [el.why]);
    return `<article class="plan${isPick ? " pick" : ""}${el.ok ? "" : " dim"}" style="animation-delay:${i * 60}ms">
      ${isPick ? `<span class="p-rank">${i === 0 ? "🏆 Bhai's top pick" : `#${i + 1} pick`}</span>` : ""}
      <div class="p-head">
        <span class="p-logo" style="--c:${p.color}">${esc(initials(p.insurer))}</span>
        <div><h3>${esc(p.insurer)}</h3><small>${esc(p.plan)}${p.formerly ? ` · formerly ${esc(p.formerly)}` : ""}</small></div>
      </div>
      <div class="p-tags">${p.bestFor.map((b) => `<span class="p-tag">${esc(b)}</span>`).join("")}${p.govt ? `<span class="p-tag gov">Govt insurer</span>` : ""}${el.ok ? "" : `<span class="p-tag no">Not eligible</span>`}</div>
      ${isPick ? `<div class="p-match" aria-label="${pct}% match"><span>${pct}% match</span><span class="meter"><span style="--m:${pct}%"></span></span></div>` : ""}
      <dl class="p-facts">
        <div><dt>Covers</dt><dd>${esc(p.pets)}</dd></div>
        <div><dt>Entry age</dt><dd>${esc(ageRange(p))}</dd></div>
        <div><dt>Cover up to</dt><dd>${esc(p.sumInsured)}</dd></div>
        <div><dt>Starts from</dt><dd>${p.from != null ? `${rupee(p.from)}/yr${p.from < 500 ? "*" : ""}` : "On quote"}</dd></div>
      </dl>
      ${showWhy.length ? `<ul class="p-why">${showWhy.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
      ${showWatch.length ? `<ul class="p-watch">${showWatch.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
      <div class="p-covers">${coverChips(p)}</div>
      <details class="p-more"><summary>Fine print, claims &amp; sources</summary><ul>
        ${p.watch.map((w) => `<li>${esc(w)}</li>`).join("")}
        <li><b>Co-pay:</b> ${esc(p.copay)} · <b>Waiting:</b> ${esc(p.waiting)} · <b>Claims:</b> ${esc(p.claims)}</li>
        ${p.fromNote ? `<li><b>Price:</b> ${esc(p.fromNote)}</li>` : ""}
        ${p.verify.length ? `<li><b>Double-check:</b> ${esc(p.verify.join("; "))}</li>` : ""}
        <li><span class="src">Sources: ${esc(p.sources.join(", "))}</span></li>
      </ul></details>
      <div class="p-actions">
        <a class="btn btn-ink" href="${esc(p.url)}" target="_blank" rel="noopener">Get a quote ↗</a>
        <label class="cmp-check"><input type="checkbox" data-cmp="${p.id}" ${compare.has(p.id) ? "checked" : ""}> Compare</label>
      </div>
    </article>`;
  }

  function render() {
    const assessed = INS.plans.map(assess);
    const personal = dog.age != null || dog.needs.size || dog.budget || dog.breed || dog.size || dog.cheapest;
    $("#dfReset").hidden = !personal;
    if (!personal) {
      // neutral view: most complete plans first, death-only plans last
      assessed.sort((a, b) => b.score - a.score);
      $("#picksTitle").innerHTML = `Every dog insurance plan in India, <em>side by side.</em>`;
      $("#picksSub").textContent = "Tell Bhai about your dog above to get personal picks. Tap “Compare” on up to 3 plans.";
      $("#picks").innerHTML = "";
      $("#allHead").hidden = true;
      $("#planGrid").innerHTML = assessed.map((a, i) => planCard(a, i, false)).join("");
    } else {
      assessed.sort((a, b) => b.score - a.score);
      const ok = assessed.filter((a) => a.el.ok);
      const picks = ok.slice(0, 3);
      const best = picks.length ? picks[0].score : 1;
      const desc = [dog.age != null ? `${fmtAge(dog.age)} old` : "", dog.size, dog.breed === "indie" ? "indie" : dog.breed === "pedigree" ? "pedigree" : ""].filter(Boolean).join(" ");
      $("#picksTitle").innerHTML = picks.length
        ? `Bhai's picks for your <em>${esc(desc || "dog")}</em>`
        : `Hmm, no plan takes a <em>${esc(desc)}</em> dog.`;
      $("#picksSub").textContent = picks.length
        ? `Ranked on what you told us${dog.needs.size ? ` (${[...dog.needs].map((n) => COVERS[n].label.toLowerCase()).join(", ")})` : ""}. Always read the policy wording before you buy.`
        : "Every plan we know has an age or eligibility limit your dog is past. Call the insurers directly; some decide case by case.";
      $("#picks").innerHTML = picks.map((a, i) => planCard(a, i, true, Math.max(35, Math.min(98, Math.round(60 + (a.score / Math.max(best, 1)) * 38 - i * 4))))).join("");
      const rest = assessed.filter((a) => !picks.includes(a));
      $("#allHead").hidden = !rest.length;
      $("#planGrid").innerHTML = rest.map((a, i) => planCard(a, i, false)).join("");
    }
    syncTray();
  }

  // ---------- dog form ----------
  function renderNeeds() {
    $("#needChips").innerHTML = NEEDS.map((n) => `<button type="button" class="chip${dog.needs.has(n.key) ? " on" : ""}" data-need="${n.key}" aria-pressed="${dog.needs.has(n.key)}">${n.label}</button>`).join("");
  }
  function syncForm(flash) {
    const set = (id, v) => {
      const el = $(id);
      if (String(el.value) === String(v ?? "")) return;
      el.value = v ?? "";
      if (flash) { const f = el.closest(".df-field"); f.classList.remove("flash"); void f.offsetWidth; f.classList.add("flash"); }
    };
    set("#fAge", dog.age);
    set("#fSize", dog.size);
    set("#fBreed", dog.breed);
    set("#fBudget", dog.budget && [1500, 3000, 5000, 10000].includes(dog.budget) ? dog.budget : (dog.budget ? [1500, 3000, 5000, 10000].find((b) => b >= dog.budget) || "" : ""));
    renderNeeds();
  }
  function ask(text) {
    const r = parse(text);
    dog.text = text;
    if (r.age != null) dog.age = r.age;
    if (r.size) dog.size = r.size;
    if (r.breed) dog.breed = r.breed;
    if (r.budget) dog.budget = r.budget;
    if (r.cheapest) dog.cheapest = true;
    r.needs.forEach((n) => dog.needs.add(n));
    syncForm(true);
    render();
    const understood = [r.age != null && `${fmtAge(r.age)} old`, r.size, r.breed, r.budget && `under ${rupee(r.budget)}`, ...[...r.needs].map((n) => COVERS[n].label.toLowerCase())].filter(Boolean);
    toast(understood.length ? `Got it: ${understood.join(" · ")}` : "Bhai didn't catch the details, so fill in the boxes below 🐾");
    r.notes.forEach((n, i) => setTimeout(() => toast(n), 2800 * (i + 1)));
    const u = new URL(location.href); u.searchParams.set("q", text); history.replaceState(null, "", u);
    $("#dogForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- compare ----------
  function syncTray() {
    $("#tray").hidden = compare.size === 0;
    $("#trayText").textContent = compare.size === 1 ? "1 plan picked, add one more" : `${compare.size} plans picked`;
    $("#trayGo").disabled = compare.size < 2;
  }
  function openCompare() {
    const ps = INS.plans.filter((p) => compare.has(p.id));
    const row = (label, f) => `<tr><th scope="row">${label}</th>${ps.map((p) => `<td>${f(p)}</td>`).join("")}</tr>`;
    const cov = (v) => v === "yes" ? `<span class="yes">✔ Included</span>` : v === "opt" ? `<span class="opt">＋ Add-on</span>` : v === "no" ? `<span class="no">✘ No</span>` : `<span class="na">Not stated</span>`;
    $("#cmpTable").innerHTML = `<thead><tr><th></th>${ps.map((p) => `<th>${esc(p.insurer)}<br><small>${esc(p.plan)}</small></th>`).join("")}</tr></thead><tbody>
      ${row("Covers", (p) => esc(p.pets))}
      ${row("Entry age", (p) => esc(ageRange(p)))}
      ${row("Cover up to", (p) => esc(p.sumInsured))}
      ${row("Starts from", (p) => (p.from != null ? `${rupee(p.from)}/yr` : "On quote"))}
      ${row("Co-pay", (p) => esc(p.copay))}
      ${row("Waiting period", (p) => esc(p.waiting))}
      ${row("Claims", (p) => esc(p.claims))}
      <tr class="sec"><th colspan="${ps.length + 1}">What's covered</th></tr>
      ${Object.keys(COVERS).map((k) => row(`${COVERS[k].icon} ${esc(COVERS[k].label)}`, (p) => cov(p.covers[k]))).join("")}
      <tr class="sec"><th colspan="${ps.length + 1}">Good to know</th></tr>
      ${row("Best for", (p) => esc(p.bestFor.join(", ")))}
      ${row("Watch out", (p) => esc(p.watch.join(" · ")))}
      ${row("", (p) => `<a class="btn btn-ink" href="${esc(p.url)}" target="_blank" rel="noopener">Get a quote ↗</a>`)}
    </tbody>`;
    const d = $("#cmp");
    typeof d.showModal === "function" ? d.showModal() : d.setAttribute("open", "");
  }

  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // ---------- wiring ----------
  $("#askForm").addEventListener("submit", () => { const v = $("#ask").value.trim(); if (v) ask(v); });
  $("#ask").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#askForm").requestSubmit(); } });
  $$("#askEg .qchip").forEach((b) => b.addEventListener("click", () => {
    Object.assign(dog, { age: null, size: "", breed: "", budget: null, cheapest: false }); dog.needs.clear();
    $("#ask").value = b.textContent; ask(b.textContent);
  }));
  $("#fAge").addEventListener("input", (e) => { dog.age = e.target.value === "" ? null : Math.max(0, +e.target.value); render(); });
  $("#fSize").addEventListener("change", (e) => { dog.size = e.target.value; render(); });
  $("#fBreed").addEventListener("change", (e) => { dog.breed = e.target.value; render(); });
  $("#fBudget").addEventListener("change", (e) => { dog.budget = e.target.value ? +e.target.value : null; render(); });
  $("#needChips").addEventListener("click", (e) => {
    const c = e.target.closest("[data-need]");
    if (!c) return;
    const k = c.dataset.need;
    dog.needs.has(k) ? dog.needs.delete(k) : dog.needs.add(k);
    renderNeeds(); render();
  });
  $("#dfReset").addEventListener("click", () => {
    Object.assign(dog, { age: null, size: "", breed: "", budget: null, cheapest: false, text: "" }); dog.needs.clear();
    $("#ask").value = ""; syncForm(); render();
    const u = new URL(location.href); u.searchParams.delete("q"); history.replaceState(null, "", u);
  });
  document.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-cmp]");
    if (!cb) return;
    if (cb.checked && compare.size >= MAX_CMP) { cb.checked = false; toast(`Compare up to ${MAX_CMP} plans at a time`); return; }
    cb.checked ? compare.add(cb.dataset.cmp) : compare.delete(cb.dataset.cmp);
    $$(`[data-cmp="${cb.dataset.cmp}"]`).forEach((x) => { x.checked = cb.checked; });
    syncTray();
  });
  $("#trayGo").addEventListener("click", openCompare);
  $("#trayClear").addEventListener("click", () => { compare.clear(); $$("[data-cmp]").forEach((x) => { x.checked = false; }); syncTray(); });
  $("#cmpClose").addEventListener("click", () => $("#cmp").close());
  $("#cmp").addEventListener("click", (e) => { if (e.target.id === "cmp") $("#cmp").close(); });

  $("#unconfirmed").innerHTML = INS.unconfirmed.map((u) => `<li><b>${esc(u.insurer)}:</b> ${esc(u.note)}</li>`).join("");
  $("#markets").innerHTML = INS.marketplaces.map((m) => `<li><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.name)} ↗</a> ${esc(m.note)}</li>`).join("") +
    `<li>Or buy directly from the insurer with the “Get a quote” buttons above.</li>`;
  $("#disclaimer").textContent = `Dogesh Bhai doesn't sell insurance and earns nothing from these links. This is general information compiled in ${INS.updated} from insurers' brochures, prospectuses and public sources. It isn't advice, and plans, prices and terms change. Read the policy wording and confirm with the insurer or an IRDAI-registered intermediary before you buy.`;
  window.DB_FX.countUp($("#kPlans"), INS.plans.length);

  renderNeeds();
  const q = new URLSearchParams(location.search).get("q");
  if (q) { $("#ask").value = q; const r = parse(q); Object.assign(dog, { age: r.age ?? null, size: r.size || "", breed: r.breed || "", budget: r.budget || null, cheapest: !!r.cheapest }); r.needs.forEach((n) => dog.needs.add(n)); syncForm(); }
  render();
})();
