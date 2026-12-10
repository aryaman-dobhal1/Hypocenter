// Cross-section presets: great-circle profiles drawn across well-studied plate boundaries.
// Azimuths run roughly perpendicular to each trench, in the direction the slab descends.

export type SectionPreset = { id: string; label: string; lat: number; lon: number; azimuth: number; halfWidthKm: number; text: string };

export const SECTION_PRESETS: SectionPreset[] = [
  {
    id: "japan",
    label: "Japan Trench",
    lat: 38.5,
    lon: 141.5,
    azimuth: 285,
    halfWidthKm: 150,
    text: "The Pacific plate sinks westward beneath northern Japan. Earthquakes deepen toward the west along the top of the sinking slab, a dipping band known as a Wadati–Benioff zone.",
  },
  {
    id: "tonga",
    label: "Tonga",
    lat: -20.5,
    lon: -176.5,
    azimuth: 290,
    halfWidthKm: 150,
    text: "The most active deep seismicity on Earth. Old, cold Pacific lithosphere descends steeply westward, and earthquakes continue down to about 700 km.",
  },
  {
    id: "andes",
    label: "Central Andes",
    lat: -22,
    lon: -68.5,
    azimuth: 90,
    halfWidthKm: 200,
    text: "The Nazca plate subducts eastward beneath South America at a shallow angle. Intermediate-depth earthquakes run under the Andes, with a separate cluster of deep events beneath Bolivia and Argentina.",
  },
  {
    id: "mariana",
    label: "Mariana",
    lat: 17.5,
    lon: 146.5,
    azimuth: 275,
    halfWidthKm: 150,
    text: "One of the steepest slabs: the Pacific plate plunges almost vertically beneath the Mariana arc.",
  },
  {
    id: "sumatra",
    label: "Sumatra",
    lat: -1.5,
    lon: 99.5,
    azimuth: 40,
    halfWidthKm: 150,
    text: "The Indo-Australian plate subducts north-eastward at the Sunda Trench, the boundary that ruptured in the 2004 Sumatra–Andaman earthquake.",
  },
  {
    id: "himalaya",
    label: "Himalaya",
    lat: 28,
    lon: 85,
    azimuth: 20,
    halfWidthKm: 200,
    text: "A contrast: continental collision. India pushes beneath Eurasia, but there is no deep oceanic slab, so almost all earthquakes are shallow.",
  },
];

export const WHY_DEPTH =
  "Earthquakes need cold, brittle rock. Almost all happen in the top 70 km. Deeper ones occur only where a cold slab of ocean plate sinks into the mantle at a subduction zone, and they trace that slab. None have been recorded below about 700 km: the rest of the mantle and the core are aseismic.";
