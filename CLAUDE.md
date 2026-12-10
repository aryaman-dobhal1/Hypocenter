@AGENTS.md

# Hypocenter notes

- Data honesty first: every number on screen comes from USGS, ISC or NOAA NCEI, or is a labelled derivation (formula named next to it). Never invent values; say when a source lacks one.
- Geo convention: `toVec(lat, lon)` in `src/lib/geo.ts` matches SphereGeometry UVs and has a GLSL twin (`GLSL_TO_VEC`). Use it everywhere.
- The globe reads state through `useStore.getState()` inside `useFrame`; shared shader uniforms live in `src/components/globe/data-uniforms.ts`. ESLint's `react-hooks/immutability` is off for `src/components/globe/**` because R3F mutates uniforms.
- Each route sets the globe's mode with `useRouteMode` (`history`, `live`, `archive`); switching clears selection, section, focus and marker.
- `.panel` lives in `@layer components` so `bg-*` utilities can override it.
- Production build needs `NODE_OPTIONS=--max-old-space-size=2600` on small machines.
- `IMPLEMENTATION.md` tracks status against the brief: update it when a feature lands.
