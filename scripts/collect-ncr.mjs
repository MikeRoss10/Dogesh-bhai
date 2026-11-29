#!/usr/bin/env node
/**
 * Discover vets, boardings and dog shelters across Delhi and Gurugram from the
 * Google Places API (New) and add any not already listed to data/listings.js.
 *
 *   GOOGLE_MAPS_API_KEY=xxxx node scripts/collect-ncr.mjs [--delhi] [--shelters] [--gurugram]
 *
 * With no flags it runs everything. Vets and boardings come from Nearby Search
 * on a grid of circles; a circle that comes back full (Google returns at most
 * 20) is split into four smaller ones so dense areas aren't cut short.
 * Shelters come from Text Search, as Google has no shelter place type.
 * Progress is saved after every request, and finished grid cells and shelter
 * searches are recorded in data/collect-state.json, so after a quota stop the
 * next run picks up where this one left off (delete that file to start over).
 */
import fs from "node:fs";
import path from "node:path";
import { loadListings, saveListings, nearby, textSearch, classify, cityOf, newListing, DELHI, GURGAON, calls, root } from "./places-lib.mjs";

const { listings, header } = loadListings();
const seen = new Set(listings.map((x) => x.placeId).filter(Boolean));
const args = process.argv.slice(2);
const want = (f) => !args.length || args.includes(f);
let added = 0;
const tally = {};
const stateFile = path.join(root, "data", "collect-state.json");
const done = new Set(fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : []);
const finish = (key) => { done.add(key); fs.writeFileSync(stateFile, JSON.stringify([...done], null, 0)); };

function consider(g, hint) {
  if (!g || seen.has(g.id) || g.businessStatus === "CLOSED_PERMANENTLY") return;
  const city = cityOf(g);
  if (!city) return;
  const kind = classify(g, hint);
  if (!kind) return;
  seen.add(g.id);
  const item = newListing(g, kind);
  listings.push(item);
  added++;
  tally[`${city} ${kind}`] = (tally[`${city} ${kind}`] || 0) + 1;
  console.log("+", city, kind, item.name);
}

class Stop extends Error {}
async function cell(type, hint, lat, lng, radius, depth) {
  const key = `${type}@${lat.toFixed(4)},${lng.toFixed(4)},${Math.round(radius)}`;
  if (done.has(key)) return;
  let r;
  try { r = await nearby(type, +lat.toFixed(4), +lng.toFixed(4), radius); }
  catch (e) { if (e.daily) throw new Stop(e.message); console.warn("!", e.message); return; }
  const places = r.places || [];
  places.forEach((g) => consider(g, hint));
  saveListings(header, listings);
  if (places.length >= 20 && depth < 2) {
    const d = radius / 111000 / 2; // half the radius in degrees, roughly
    for (const [a, b] of [[-d, -d], [-d, d], [d, -d], [d, d]]) await cell(type, hint, lat + a, lng + b * 1.14, radius / 2, depth + 1);
  }
  finish(key);
}

async function grid(box, step, radius) {
  for (const [type, hint] of [["veterinary_care", "vet"], ["pet_boarding_service", "boarding"]]) {
    for (let lat = box.s; lat <= box.n; lat += step) {
      for (let lng = box.w; lng <= box.e; lng += step * 1.14) await cell(type, hint, lat, lng, radius, 0);
    }
    console.log(`… finished ${type}, ${added} added so far`);
  }
}

const SHELTER_QUERIES = ["dog shelter", "animal shelter", "animal rescue", "stray dog rescue", "animal welfare organisation",
  "animal hospital NGO", "dog adoption centre", "animal sanctuary", "SPCA"];
async function shelters(city, bias) {
  for (const q of SHELTER_QUERIES) {
    const key = `shelter:${q}@${city}`;
    if (done.has(key)) continue;
    let token;
    for (let page = 0; page < 3; page++) {
      let r;
      try { r = await textSearch(`${q} in ${city}`, bias, token); }
      catch (e) { if (e.daily) throw new Stop(e.message); console.warn("!", q, e.message); break; }
      (r.places || []).forEach((g) => consider(g, "shelter"));
      saveListings(header, listings);
      token = r.nextPageToken;
      if (!token) break;
    }
    finish(key);
  }
}

try {
  if (want("--shelters")) { await shelters("Delhi", DELHI); await shelters("Gurugram", GURGAON); }
  if (want("--delhi")) await grid({ s: 28.41, n: 28.88, w: 76.84, e: 77.34 }, 0.04, 3200);
  if (want("--gurugram")) await grid({ s: 28.37, n: 28.53, w: 76.94, e: 77.15 }, 0.04, 3200);
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.log("Stopped:", e.message, "(progress is saved; run again tomorrow to continue)");
}
saveListings(header, listings);
console.log(`\nAdded ${added} new places in ${calls} API calls.`, tally);
console.log(`Total listings: ${listings.length}`);
