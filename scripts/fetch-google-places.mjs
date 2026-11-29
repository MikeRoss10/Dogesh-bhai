#!/usr/bin/env node
/**
 * Refresh data/listings.js with live data from the Google Places API (New).
 *
 *   GOOGLE_MAPS_API_KEY=xxxx node scripts/fetch-google-places.mjs [--force]
 *
 * For every listing not yet linked to Google (or all with --force) it looks up
 * the place by "name, address" and fills in the exact coordinates, Google
 * rating, review count, phone number, photos, place ID and formatted address.
 * A Google result is only used when its name matches the listing and it is
 * nearby, so a vague name can't pick up another business's phone number.
 * Permanently closed places are dropped. To discover new places, use
 * scripts/collect-ncr.mjs.
 *
 * Photos are stored as Google photo references and served through /api/photo,
 * which needs the same key set as GOOGLE_MAPS_API_KEY in the Vercel project.
 */
import { loadListings, saveListings, apply, km, textSearch, autocomplete, details, GURGAON, DELHI } from "./places-lib.mjs";

const { listings, header } = loadListings();

// ---------- matching ----------
const STOP = new Set(("pet pets dog dogs cat cats clinic clinics hospital hospitals veterinary vet vets care centre center " +
  "boarding board home house hostel daycare day resort the and of for in at by gurgaon gurugram delhi sector dr multi " +
  "speciality specialty polyclinic surgery services service more").split(" "));
const tokens = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
const distinct = (s) => tokens(s).filter((t) => !STOP.has(t) && t.length > 1);
const near = (a, b) => a.slice(0, 5) === b.slice(0, 5) || a.includes(b) || b.includes(a);
function isMatch(item, g) {
  if (!g.location) return false;
  const gName = g.displayName?.text || "";
  const ours = distinct(item.name.split("—")[0]), theirs = distinct(gName);
  const d = km(item, { lat: g.location.latitude, lng: g.location.longitude });
  if (!ours.length) return d < 3 && tokens(gName).some((t) => tokens(item.name).includes(t));
  return ours.some((a) => theirs.some((b) => near(a, b))) && d < 15;
}

// Candidate Google places for a listing. Uses Text Search while its daily quota
// lasts, then Autocomplete + Place Details, which have their own quotas.
let textQuotaGone = false;
async function candidates(item) {
  const bias = item.city === "Delhi" ? DELHI : GURGAON;
  if (!textQuotaGone) {
    try { return (await textSearch(`${item.name}, ${item.address}`, bias)).places || []; }
    catch (e) {
      if (!e.daily) throw e;
      textQuotaGone = true;
      console.log("Text Search daily quota used up, switching to Autocomplete + Place Details");
    }
  }
  const { suggestions = [] } = await autocomplete(`${item.name.split("—")[0]}, ${item.area}, ${item.city || "Gurugram"}`, bias);
  const ours = distinct(item.name.split("—")[0]);
  const ids = suggestions.map((x) => x.placePrediction).filter(Boolean)
    .filter((p) => !ours.length || ours.some((a) => distinct(p.structuredFormat?.mainText?.text).some((b) => near(a, b))))
    .map((p) => p.placeId).slice(0, 2);
  const out = [];
  for (const id of ids) out.push(await details(id));
  return out;
}

const removed = new Set();
const save = () => saveListings(header, listings.filter((x) => !removed.has(x.id)));
const force = process.argv.includes("--force");
const seen = new Set(listings.map((x) => x.placeId).filter(Boolean));
let matched = 0, closed = 0;
for (const item of listings) {
  if (item.placeId && !force) continue; // already enriched on an earlier run
  try {
    const g = (await candidates(item)).find((x) => isMatch(item, x) && (force || !seen.has(x.id)));
    if (!g) { console.log("–", item.name, "(no confident match, kept as is)"); continue; }
    seen.add(g.id);
    if (g.businessStatus === "CLOSED_PERMANENTLY") { closed++; removed.add(item.id); console.log("✗", item.name, "(permanently closed, removed)"); }
    else {
      const before = item.name;
      apply(item, g);
      matched++;
      console.log("✓", before, "→", g.displayName?.text, `(${g.formattedAddress})`);
    }
    save(); // persist as we go so a quota stop loses nothing
  } catch (e) {
    console.warn("!", item.name, e.message);
    if (e.daily) break;
  }
}
save();
console.log(`\nMatched ${matched}, removed ${closed} closed. Saved ${listings.length - removed.size} listings.`);
