# Hypocenter

Fifty years of earthquakes on an interactive 3D Earth.

Hypocenter puts every magnitude 4.5+ earthquake since 1975 on a globe you can scrub through time, cut open to see how deep they go, and compare with what is happening right now.

- **Time machine:** play 289,000 earthquakes from 1975 to today at up to 100× speed, filter by magnitude, depth or region, and share any view as a link.
- **Cutaway:** slice the planet along a profile and see hypocentres at their true depth: subducting slabs traced down to 700 km.
- **Live:** USGS real-time feeds, with origin time and the time the page first received each event.
- **Archive:** fifteen landmark earthquakes, from Valdivia 1960 to Kahramanmaraş 2023, with the USGS rupture record, NOAA impact data and their aftershock sequences.
- **India:** 65,000 smaller earthquakes in and around India from the ISC Bulletin, down to about M2.5.

## Stack

Next.js 16 (App Router, static output), React 19, three.js with React Three Fiber and drei, custom GLSL, Zustand, Tailwind CSS 4, GSAP and Motion, d3-scale.

There is no backend. The catalogue is a static, per-year binary file set in `public/data/catalog`, streamed into typed arrays and filtered on the GPU.

## Running it

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # unit tests (Vitest)
npm run build        # static production build
```

## Rebuilding the data

The built data is committed, so this is only needed to refresh it.

```bash
npm run data:catalog   # USGS ComCat, one request per year, then build the binary catalogue
npm run data:india     # ISC Bulletin for the Indian region, then rebuild the catalogue
npm run data:plates    # PB2002 plate boundaries and relative plate motion
npm run data:archive   # USGS event details and NOAA NCEI records for the archive
npm run data:textures  # Earth textures (needs the Solar System Scope 8k maps in data/raw/textures)
```

Raw downloads go to `data/raw/` (not committed).

## Data and credits

- Earthquakes: [USGS ANSS ComCat](https://earthquake.usgs.gov/data/comcat/) (public domain) and the USGS real-time feeds.
- Indian region: International Seismological Centre (2026), On-line Bulletin, https://doi.org/10.31905/D808B830.
- Impacts and tsunamis: [NOAA NCEI Global Significant Earthquake and Tsunami Databases](https://www.ngdc.noaa.gov/hazel/).
- Plate boundaries: Bird, P. (2003), An updated digital model of plate boundaries, G³ 4(3), doi:10.1029/2001GC000252, via the GeoJSON by Hugo Ahlenius (ODC-BY).
- Earth model: PREM, Dziewonski & Anderson (1981).
- Terrain: NASA Blue Marble shaded relief and bathymetry via [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) (`npm run data:relief`), with zoom-dependent detail tiles streamed from GIBS.
- Other textures: [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0, based on NASA imagery.

The in-app [About page](src/app/about/page.tsx) documents processing steps and limitations. Build status against the original brief is in [IMPLEMENTATION.md](IMPLEMENTATION.md).
