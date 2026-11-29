// Shared helpers for the Google Places (New) scripts: API calls with quota
// handling, turning a Google place into a listing, and the filters that keep
// junk (pharmacies, pet shops, cow shelters, out-of-area places) out.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

export const KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!KEY) {
  console.error("Set GOOGLE_MAPS_API_KEY first.");
  process.exit(1);
}

// ---------- listings file ----------
export const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.join(root, "data", "listings.js");
export function loadListings() {
  const src = fs.readFileSync(file, "utf8");
  const ctx = { window: {} };
  vm.runInNewContext(src, ctx);
  return { listings: ctx.window.LISTINGS, header: src.slice(0, src.indexOf("window.LISTINGS")) };
}
export function saveListings(header, listings) {
  fs.writeFileSync(file, header + "window.LISTINGS = " + JSON.stringify(listings, null, 2) + ";\n");
}

// ---------- API ----------
export const FIELDS = [
  "id", "displayName", "formattedAddress", "location", "rating", "userRatingCount", "addressComponents",
  "currentOpeningHours.periods", "regularOpeningHours.periods", "nationalPhoneNumber", "internationalPhoneNumber",
  "photos", "websiteUri", "businessStatus", "types",
].map((f) => "places." + f).join(",");
export const DETAIL_FIELDS = FIELDS.replace(/places\./g, "");
export const GURGAON = { circle: { center: { latitude: 28.4595, longitude: 77.0266 }, radius: 30000 } };
export const DELHI = { circle: { center: { latitude: 28.6139, longitude: 77.209 }, radius: 30000 } };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export let calls = 0;
// Paced request with backoff on per-minute 429s; a used-up daily quota throws { daily: true }
export async function api(url, { body, mask } = {}) {
  for (let attempt = 0; ; attempt++) {
    await sleep(400);
    calls++;
    const res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY, ...(mask && { "X-Goog-FieldMask": mask }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (res.ok) return res.json();
    const text = await res.text();
    if (res.status === 429 && /per day/i.test(text)) throw Object.assign(new Error("daily quota used up"), { daily: true });
    if (res.status === 429 && attempt < 5) { await sleep(15000 * (attempt + 1)); continue; }
    throw new Error(`${res.status} ${text.slice(0, 200)}`);
  }
}
export const textSearch = (textQuery, bias = GURGAON, pageToken) => api("https://places.googleapis.com/v1/places:searchText", {
  mask: FIELDS + ",nextPageToken", body: { textQuery, locationBias: bias, pageSize: 20, ...(pageToken && { pageToken }) },
});
export const autocomplete = (input, bias = GURGAON) => api("https://places.googleapis.com/v1/places:autocomplete", {
  body: { input, locationBias: bias, includedRegionCodes: ["in"] },
});
export const details = (id) => api(`https://places.googleapis.com/v1/places/${id}`, { mask: DETAIL_FIELDS });
export const nearby = (type, lat, lng, radius) => api("https://places.googleapis.com/v1/places:searchNearby", {
  mask: FIELDS, body: { includedTypes: [type], maxResultCount: 20, locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } } },
});

// ---------- geography ----------
export function km(a, b) {
  const R = 6371, r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const inGurgaon = (g) => {
  const { latitude: la, longitude: ln } = g.location || {};
  return la > 28.2 && la < 28.6 && ln > 76.8 && ln < 77.25;
};
// Delhi NCT or Gurugram only: not Noida, Ghaziabad or Faridabad
export function cityOf(g) {
  const a = g.formattedAddress || "";
  if (/Noida|Ghaziabad|Faridabad|Uttar Pradesh|Bahadurgarh|Sonipat|Jhajjar/i.test(a)) return null;
  if (/Delhi/i.test(a) && !/Gurugram|Gurgaon/i.test(a)) return "Delhi";
  if (/Gurugram|Gurgaon|Manesar|Sohna|Haryana/i.test(a) && inGurgaon(g)) return "Gurugram";
  return null;
}

// ---------- turning a Google place into a listing ----------
export const comp = (g, type) => g.addressComponents?.find((c) => c.types?.includes(type))?.longText;
const is24 = (g) => [g.currentOpeningHours, g.regularOpeningHours].some((h) =>
  h?.periods?.length === 1 && h.periods[0].open && !h.periods[0].close);
export function areaOf(g) {
  const s = comp(g, "sublocality_level_1") || comp(g, "neighborhood") || comp(g, "sublocality_level_2") || "";
  if (s) return s.replace(/^Sector\s+(\w+).*/i, "Sector $1");
  const a = g.formattedAddress || "";
  const m = a.match(/Sector[\s-]*(\d+[A-Z]?)/i);
  if (m) return "Sector " + m[1].toUpperCase();
  return cityOf(g) || "Gurugram";
}

export function apply(item, g) {
  item.placeId = g.id;
  // Prefer Google's name unless it is keyword-stuffed ("X - Pet Clinic In Gurgaon - Pet Shop ...")
  const gName = g.displayName?.text?.trim();
  if (gName) item.name = tidyName(gName.length <= 48 || !item.name ? gName : gName.split(/\s[-|]\s/)[0]);
  item.address = g.formattedAddress || item.address;
  item.lat = g.location?.latitude ?? item.lat;
  item.lng = g.location?.longitude ?? item.lng;
  if (g.rating != null) { item.rating = g.rating; item.ratingSource = "Google"; }
  if (g.userRatingCount != null) item.reviews = g.userRatingCount;
  item.pincode = comp(g, "postal_code") || item.pincode;
  if (is24(g)) item.open24 = true;
  const phone = g.internationalPhoneNumber || g.nationalPhoneNumber;
  if (phone) { item.phone = phone; item.phoneSource = "Google"; }
  if (g.websiteUri) item.website = g.websiteUri;
  if (g.photos?.length) {
    // Google requires showing the photo author's attribution alongside each photo
    item.photos = g.photos.slice(0, 6).map((ph) => ({
      name: ph.name,
      author: ph.authorAttributions?.[0]?.displayName || "",
      authorUri: ph.authorAttributions?.[0]?.uri || "",
    }));
  }
}

// "Name - Pet Clinic In Gurgaon - ..." / "Name || Spa || Mall" / "Name : Pet Boarding Services"
export function tidyName(n) {
  if (n.length <= 38) return n;
  const short = n.split(/\s+(?:-|–|\|\|?|:)\s+/)[0].trim();
  return short.length >= 4 ? short : n;
}

export const SHELTER = /shelter|rescue|welfare|sanctuary|spca|\bsca\b|friendicoes|foundation|\btrust\b|\bngo\b|animal care cent|charitable|adopt|\bark\b|haven|jeevashram|people for animals|\bpfa\b|stray|abc cent|animal aid|samiti|sewa|seva/i;
const NOT_DOGS = /gau|gow|cow|cattle|bird|pigeon|horse|equine|camel|aquarium|fish|wildlife|snake|butterfly|donkey|monkey|children|humanity|youth|rural|gopal|advisory board|habitat/i;
// A shelter-sounding name must also point at animals, or it's usually a human charity
const ANIMAL = /animal|dog|pet|paw|stray|indie|bark|tail|tale|woof|pup|furr|perro|friendicoes|jeevashram|people for animals|\bpfa\b|spca|\bsca\b|jeev|bezubaan|kaiden2kats|k9|canine|creature|rescue/i;
const JUNK = /chiken|chicken|pharmacy|medicos|chemist|narsari|nursery|tiffen|poultry|nursing home|vegetable|vejtebles|phal evam|tools|corporate office|technologies|aquarium|pet shop$|pet point|pet mania|stud farm|equine|equus/i;

// Decide what a Google place is on this platform, or null to skip it
export function classify(g, hint) {
  const name = g.displayName?.text || "";
  const types = g.types || [];
  if (JUNK.test(name)) return null;
  if (SHELTER.test(name)) {
    if (NOT_DOGS.test(name)) return null;
    if (ANIMAL.test(name) || types.includes("pet_care") || types.includes("veterinary_care")) return "shelter";
    return null;
  }
  if (hint === "shelter") return types.includes("veterinary_care") ? "vet" : null;
  if (types.includes("veterinary_care")) return "vet";
  if (hint === "vet") return /vet|clinic|hospital|doctor|surgery/i.test(name) ? "vet" : null;
  return hint;
}

export function newListing(g, kind) {
  const item = { id: "g-" + g.id.slice(-12).toLowerCase(), type: kind, name: "", area: areaOf(g), city: cityOf(g) || "Gurugram", tags: [], open24: false };
  apply(item, g);
  const n = item.name.toLowerCase(), t = new Set([{ vet: "Clinic", boarding: "Boarding", shelter: "Shelter" }[kind]]);
  if (/24\s?x\s?7|24 hour/.test(n)) { item.open24 = true; t.add("24x7"); }
  if (/home|at home|on call/.test(n)) t.add(kind === "vet" ? "Home visits" : "Home boarding");
  if (/groom|spa/.test(n)) t.add("Grooming");
  if (/daycare|day care/.test(n)) t.add("Daycare");
  if (/train|school|academy/.test(n)) t.add("Training");
  if (/resort|farm/.test(n)) t.add("Pet resort");
  if (/cat|meow/.test(n)) t.add("Cats welcome");
  if (/hospital/.test(n)) t.add("Hospital");
  if (kind === "shelter") {
    if (/rescue/.test(n)) t.add("Rescue");
    if (/adopt/.test(n)) t.add("Adoption");
    if ((g.types || []).includes("veterinary_care")) t.add("Vet care");
  }
  item.tags = [...t];
  return item;
}
