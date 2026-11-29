# 🐾 Dogesh Bhai

A cheerful, no-sign-up directory of **pet boardings, daycares, vets and dog shelters across Delhi and Gurugram**.

- Boardings, daycares, clinics, 24×7 pet hospitals, and dog shelters and rescues
- Search by **pincode, area or name**, with suggestions as you type. Every Delhi and Gurugram pincode works: you get the places in that pincode, then the nearest ones around it
- Filter by type, city, **rating**, open 24×7, "can call" and daycare; sort by most loved, rating, reviews or **nearest to me**
- One-tap **Call**, **WhatsApp** and **Google Maps directions**
- A brand-styled map (MapLibre + OpenFreeMap) with clustered pins
- An emergency sheet of 24×7 vets, nearest first
- **Morning & Night modes**: switches automatically by the visitor's local clock (Morning 7am–6pm, Night otherwise), or pick one with the toggle in the menu (Auto → Morning → Night, remembered on the device). The map recolours too
- Illustrations made in Canva; a paw cursor drawn natively by the browser (so it moves as fast as a normal pointer) that turns lime over anything clickable, plus a paw print where you click; motion throughout (disabled for people who prefer reduced motion)
- **Bhai Ka Kavach** (`insure.html`): every dog insurance plan sold in India, decoded. Describe your dog in plain English or Hinglish ("6 saal ka indie, surgery cover under 3000") and get ranked picks with reasons, eligibility checks and a side-by-side comparison. Plan data lives in `data/insurance.js`, with sources and "double-check" notes per plan
- Pure static site plus one tiny serverless function (`api/photo.js`), so there's no build step

## Run locally

```bash
npx serve .        # or: python3 -m http.server
```

## Data

- `data/listings.js`: every place. Most come from Google Maps (exact pin, phone, rating, reviews). `ratingSource`/`phoneSource` say where each figure came from.
- `data/pincodes.js`: every Delhi and Gurugram pincode with its centre (India Post directory, with bad coordinates corrected from Google).

### Adding more places

```bash
# discover vets, boardings and dog shelters across Delhi and Gurugram
GOOGLE_MAPS_API_KEY=your_key node scripts/collect-ncr.mjs            # everything
GOOGLE_MAPS_API_KEY=your_key node scripts/collect-ncr.mjs --delhi    # or one part: --delhi, --gurugram, --shelters

# refresh places not yet linked to Google (or all of them with --force)
GOOGLE_MAPS_API_KEY=your_key node scripts/fetch-google-places.mjs
```

The collector saves after every request and records finished map areas in `data/collect-state.json`, so if Google's daily quota runs out, running it again the next day continues where it stopped. The key needs **Places API (New)**; without a billing account Google allows only about 150 searches a day.

Photos are shown automatically once Google returns them. They're served through `/api/photo`, which reads `GOOGLE_MAPS_API_KEY` from the Vercel project's environment.

## Deploy

The repo is connected to Vercel, so every push to the production branch deploys automatically.
