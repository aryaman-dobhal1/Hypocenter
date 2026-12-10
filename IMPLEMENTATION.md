# Hypocenter: implementation status

Tracks the build against the original brief (an "earthquake time machine"), in its priority order. Updated 10 Dec 2026.

Legend: **Done** works end to end and has been checked in a browser. **Partial** exists but is missing pieces listed. **Not started**.

## 1. The 3D Earth: Done

- Day, night-lights, normal, specular and cloud textures (Solar System Scope, CC BY 4.0) converted to WebP at 2k/4k by `scripts/data/build-textures.ts`; 4k only on large, high-DPR screens.
- Custom shaders: terminator, ocean glint, city lights on the night side, limb fresnel, back-face atmosphere, drifting clouds, seeded starfield and dust.
- Three lighting modes: Studio (key light), Night Earth, Real sun (subsolar point at the playhead).
- Intro cinematic (GSAP): black, stars, planet reveal, a 1975→now sweep with a live counter of USGS M4.5+ events, title, two entry points, skip and reduced-motion paths.

## 2. Real data on the globe: Done

- 289,323 USGS ComCat M4.5+ events since 1975, packed into a 21-byte-per-event binary format (`src/lib/catalog/format.ts`), one file per year, streamed newest first.
- Indian region: 65,245 smaller events from the ISC Bulletin, merged with guards against duplicates, hemisphere sign errors and unconfirmed large events (see `scripts/data/build-catalog.ts`). Toggle in the layers panel.
- GPU-side filtering of every event by time window, magnitude, depth, region, ISC toggle, cross-section slab and focus radius.
- M6+ events as instanced pillars and rings.
- Point size and opacity scale with how sparse the time window is, so a single day is as legible as fifty years.

## 3. Fifty-year timeline: Done

- Histogram strip of monthly counts, scrubbing and keyboard control, play/pause at 1–100×, windows from a day to everything, date input.
- Share links: `?t=YYYY-MM-DD&span=<days>&color=depth&section=lat,lon,azimuth&event=<id>`.

## 4. Earth cutaway: Done

- A plane through Earth's centre clips the planet; the cut face shows PREM layers with depth guides at 70, 300, 410 and 660 km.
- Hypocentres within the slice are drawn at their true depth. Six presets (Japan, Tonga, Andes, Mariana, Sumatra, Himalaya), azimuth and thickness sliders, placing a custom section on the globe.
- The camera frames the cut face with local vertical up and the slab dipping to the left.

## 5. Historical archive: Done

- 15 investigations (`/archive/[slug]`, statically generated): USGS tectonic or historical summary (quoted, linked), moment tensor and faulting style, moment and energy, NCEI deaths, injuries, damage and houses destroyed, tsunami water height where recorded, aftershock chart (log time axis) with first-day/week/year counts and the largest aftershocks, links into the time machine and cross-section, sources.
- Pre-1975 events fetch their aftershocks from the USGS FDSN service at view time.

## 6. Everything else

| Area | Status | Notes |
|---|---|---|
| Live USGS feeds | Done | Hour/day/week/month × significant/4.5/2.5/all, polling at the feed's cadence, paused when hidden; loading, empty, stale and error states; origin vs first-seen time; pulses and sound for new arrivals. Activity histogram; Newest, Largest, Significant (USGS sig 600+, PAGER or tsunami flag) and Nearest orderings; list hover highlights the event on the globe; pulse rings on M5+. |
| Event investigation (`/event?id=`) | Done | Any USGS event: magnitude, location, plate and nearest PB2002 boundary, depth explanation, USGS tectonic summary, moment tensor, ShakeMap, Did You Feel It?, PAGER, later M4.5+ events, 50 years of nearby catalogue history. Linked from every selected event. |
| Place names | Done | 7,416 catalogue names that ComCat returns with “?” for non-ASCII letters are restored from GeoNames (`scripts/data/build-place-fixes.ts`); 38 without a confident match stay as published. |
| Tectonic plates | Done | PB2002 boundaries by type, plate info panel with computed area, neighbours and boundary lengths. No absolute motion (not in the dataset). |
| Investigation filters and search | Done | Magnitude, depth presets and sliders, region; search by archive name, region, coordinates, USGS id or place (Nominatim, on demand). |
| Knowledge centre (`/learn`) | Done | Nine topics; magnitude comparator; Gutenberg–Richter breakdown computed from the catalogue. |
| About and citations (`/about`) | Done | Sources, licences, ISC DOI, processing steps and counts, limits. |
| Sound design | Done | Synthesised Web Audio (off until the user enables it): ambient bed, UI ticks, magnitude-scaled pulses. The timeline's Listen button sonifies playback: each M6+ event in the window plays a pentatonic note, pitch by depth, panned by longitude. |
| Accessibility | Done | axe-core WCAG 2.1 A/AA checks pass on every route (`e2e/a11y.spec.ts`; the WebGL canvas is excluded). Dim text raised to 4.5:1. Reduced motion (OS setting or in-app) freezes ring pulses, embers and animated numbers. Segmented controls are keyboard radio groups (one tab stop, arrow keys). Colour-blind palette, keyboard timeline, 2D fallback without WebGL 2. Not done: a manual pass with a real screen reader. |
| Visualisation modes | Partial | Colour by magnitude, depth or age; draw events as points, energy discs (area scales with radiated energy) or density glow; three lighting modes; pillars. Still missing from the brief's list: heatmap surface, plate-motion vectors and the remaining specialist modes. |
| Comparison mode | Done | `/analytics` compares any two periods (rates, M6+/M7+, energy, mean depth, largest event, top regions) with links to each period on the globe; magnitude comparator on `/learn`. |
| Analytics (D3) | Done | `/analytics`: yearly counts, M6+ and M7+ as small multiples, energy per year, depth histogram (log scale, fixed-depth bins flagged), period comparison. Aftershock and Gutenberg–Richter charts elsewhere. |
| Camera tours and story mode | Done | Four guided tours (Ring of Fire, fifty years, India, slabs) with narrated steps, timed replays, cutaways and markers; keyboard controls; `?tour=<id>` links. |
| Extras: replay, daily, discovery, quiz, detective, watchlist, sonification | Partial | Done: share links, On this day (time machine), watched places with rings and opt-in notifications (live), Learn quiz (fixed questions plus questions drawn from the real archive), sonified playback. Not built: detective, discovery. |
| End-to-end tests | Done | Playwright (`npm run e2e` or `npx playwright test`): every route loads without errors; time machine, marker styles and share links; live feed, tabs, watchlist persistence and the event page against mocked USGS responses; the quiz. Unit tests (`npm test`) cover geo, seismology, the catalogue codec, feed validation, archive helpers, event detail parsing, On this day, watchlist and quiz. |

## Known issues

- R3F logs a `THREE.Clock` deprecation warning (inside the library).
- Event points use a small depth bias toward the camera so the curved surface can't clip them; a point right on the limb of the far side can, rarely, show through.
- The production build needs about 2.5 GB of heap on this machine (`NODE_OPTIONS=--max-old-space-size=2600`).
