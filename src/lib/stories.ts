// Guided tours: short narrated sequences that drive the globe. Every figure in a caption comes from data shown
// elsewhere in the app (USGS magnitudes, NOAA NCEI death tolls and tsunami heights) or from the source linked
// on that step.

import type { ColorMode } from "@/state/store";

export type StoryStep = {
  title: string;
  body: string;
  /** Camera target. Ignored while a cross-section is open (the section frames itself). */
  view?: { lat: number; lon: number; distance: number };
  /** Static time window: `at` is an ISO date or "now"; span in days, null for everything up to `at`. */
  time?: { at: string; span: number | null };
  /** Replay: the playhead runs from `from` to `to` over the step, trailing a window of `span` days. */
  play?: { from: string; to: string; span: number };
  /** A section preset id, or null to close any open section. Omitted keeps the current state. */
  section?: string | null;
  color?: ColorMode;
  /** Show the ISC small-event layer for the Indian region. */
  isc?: boolean;
  /** Beacon for events the catalogue doesn't hold (before 1975). */
  marker?: { lat: number; lon: number; mag: number };
  /** Seconds on screen when playing automatically. */
  hold: number;
  source?: { title: string; url: string };
};

export type Story = { id: string; title: string; summary: string; steps: StoryStep[] };

const USGS_WHERE = { title: "USGS: Where do earthquakes occur?", url: "https://www.usgs.gov/faqs/where-do-earthquakes-occur" };
const NCEI = { title: "NOAA NCEI Global Significant Earthquake Database", url: "https://www.ngdc.noaa.gov/hazel/view/hazards/earthquake/search" };

export const STORIES: Story[] = [
  {
    id: "ring-of-fire",
    title: "The Ring of Fire",
    summary: "A loop around the Pacific, where most of the world’s earthquakes happen.",
    steps: [
      {
        title: "The Ring of Fire",
        body: "About 90% of the world’s earthquakes happen in a horseshoe of trenches and volcanoes around the Pacific Ocean, where ocean plates sink beneath their neighbours. Every dot is a real earthquake of M4.5 or more since 1975.",
        view: { lat: 5, lon: -165, distance: 4.6 },
        time: { at: "now", span: null },
        section: null,
        color: "magnitude",
        hold: 9,
        source: USGS_WHERE,
      },
      {
        title: "Chile",
        body: "The Nazca plate dives beneath South America at around 7 cm a year. This coast produced the most powerful earthquake ever recorded, M9.5 at Valdivia in 1960, and an M8.8 at Maule in 2010.",
        view: { lat: -28, lon: -72, distance: 2.3 },
        marker: { lat: -38.14, lon: -73.41, mag: 9.5 },
        hold: 9,
      },
      {
        title: "The Middle America Trench",
        body: "The Cocos plate subducts beneath Mexico and Central America. In 1985 an M8.0 off the Michoacán coast killed about 9,500 people, many of them in Mexico City, roughly 350 km away, where soft old lake-bed soils amplified the shaking.",
        view: { lat: 16, lon: -97, distance: 2.3 },
        hold: 10,
        source: NCEI,
      },
      {
        title: "Alaska and the Aleutians",
        body: "The Pacific plate sinks beneath North America along the Aleutian arc. The M9.2 Great Alaska earthquake of 1964 is the largest ever recorded in North America.",
        view: { lat: 55, lon: -160, distance: 2.4 },
        marker: { lat: 60.91, lon: -147.34, mag: 9.2 },
        hold: 9,
      },
      {
        title: "Japan",
        body: "Four plates meet beneath Japan. On 11 March 2011 the M9.1 Tōhoku earthquake ruptured the boundary off the northeast coast; its tsunami reached 39 m and the disaster killed more than 18,000 people.",
        view: { lat: 37, lon: 142, distance: 2.2 },
        hold: 10,
        source: NCEI,
      },
      {
        title: "Sumatra",
        body: "Here the Indian–Australian plate slides beneath the Sunda plate. The M9.1 earthquake of 26 December 2004 ruptured more than 1,000 km of the boundary, and its tsunami killed about 228,000 people around the Indian Ocean.",
        view: { lat: 0, lon: 98, distance: 2.5 },
        hold: 10,
        source: NCEI,
      },
      {
        title: "Tonga",
        body: "The Pacific plate converges here faster than anywhere else on Earth, up to about 24 cm a year at the northern Tonga Trench, and its earthquakes continue to nearly 700 km below the surface.",
        view: { lat: -20, lon: -176, distance: 2.3 },
        hold: 9,
        source: { title: "Bevis et al. (1995), Nature 374, 249–251", url: "https://doi.org/10.1038/374249a0" },
      },
      {
        title: "The third dimension",
        body: "Coloured by depth, the pattern turns over. Shallow earthquakes in warm colours line the trenches; the deep ones, in violet, sit hundreds of kilometres behind them, inside the plates that are sinking into the mantle.",
        view: { lat: 0, lon: -175, distance: 4.4 },
        color: "depth",
        hold: 10,
      },
    ],
  },
  {
    id: "fifty-years",
    title: "Fifty years, five earthquakes",
    summary: "Replays five earthquakes that defined the last half-century, aftershocks and all.",
    steps: [
      {
        title: "Tangshan, 1976",
        body: "At 3:42 in the morning on 28 July an M7.5 struck directly beneath the industrial city of Tangshan, China. The official death toll is 242,769, one of the deadliest earthquakes of the twentieth century. Watch the aftershocks follow.",
        view: { lat: 39.6, lon: 118.2, distance: 2.3 },
        play: { from: "1976-07-20", to: "1976-10-01", span: 120 },
        section: null,
        color: "magnitude",
        hold: 11,
        source: NCEI,
      },
      {
        title: "Michoacán, 1985",
        body: "On 19 September an M8.0 broke the subduction zone off Mexico’s Pacific coast. Mexico City, about 350 km away, suffered most: its lake-bed sediments resonated with the seismic waves. About 9,500 people died.",
        view: { lat: 18.2, lon: -101, distance: 2.4 },
        play: { from: "1985-09-12", to: "1985-11-20", span: 120 },
        hold: 11,
        source: NCEI,
      },
      {
        title: "Sumatra–Andaman, 2004",
        body: "On 26 December the M9.1 earthquake tore the plate boundary from northern Sumatra to the Andaman Islands. Aftershocks light up the whole rupture within days. The tsunami killed about 228,000 people in fourteen countries.",
        view: { lat: 7, lon: 94, distance: 2.6 },
        play: { from: "2004-12-20", to: "2005-04-10", span: 120 },
        hold: 12,
        source: NCEI,
      },
      {
        title: "Tōhoku, 2011",
        body: "On 11 March an M9.1 earthquake struck off northeast Japan, followed within the hour by an M7.9 and an M7.7. The tsunami reached 39 m and the disaster killed more than 18,000 people.",
        view: { lat: 37.5, lon: 142.5, distance: 2.3 },
        play: { from: "2011-03-05", to: "2011-05-20", span: 120 },
        hold: 11,
        source: NCEI,
      },
      {
        title: "Kahramanmaraş, 2023",
        body: "On 6 February an M7.8 ruptured the East Anatolian Fault in Türkiye, and nine hours later an M7.5 broke a second fault to the north. More than 50,000 people died in Türkiye and Syria.",
        view: { lat: 37.5, lon: 37.5, distance: 2.3 },
        play: { from: "2023-02-01", to: "2023-04-15", span: 120 },
        hold: 11,
        source: NCEI,
      },
      {
        title: "Fifty years",
        body: "{total} earthquakes of M4.5 or more since 1975, about fifteen every day. Most cause no harm. The few that do are why seismologists keep counting.",
        view: { lat: 15, lon: 120, distance: 4.4 },
        time: { at: "now", span: null },
        hold: 9,
      },
    ],
  },
  {
    id: "india",
    title: "India’s restless north",
    summary: "The collision that raised the Himalaya, and the earthquakes it still drives.",
    steps: [
      {
        title: "A continent in collision",
        body: "India moves north into Eurasia at about 4 to 5 cm a year. The collision raised the Himalaya and the Tibetan Plateau and still drives earthquakes across the region. This view adds about 65,000 smaller events from the ISC Bulletin.",
        view: { lat: 26, lon: 82, distance: 2.8 },
        time: { at: "now", span: null },
        section: null,
        color: "magnitude",
        isc: true,
        hold: 11,
      },
      {
        title: "Gorkha, Nepal, 2015",
        body: "On 25 April an M7.8 ruptured the Main Himalayan Thrust, the fault along which India slides beneath the mountains. Nearly 9,000 people died. Watch its aftershocks spread east toward Everest, including an M7.3 on 12 May.",
        view: { lat: 28, lon: 85, distance: 2.0 },
        play: { from: "2015-04-20", to: "2015-06-15", span: 90 },
        isc: true,
        hold: 11,
        source: NCEI,
      },
      {
        title: "The Hindu Kush",
        body: "Beneath the Hindu Kush in Afghanistan lies one of the few nests of intermediate-depth earthquakes away from an ocean trench, clustered around 200 km down. Colour by depth picks it out.",
        view: { lat: 36.5, lon: 70.8, distance: 2.0 },
        time: { at: "now", span: null },
        color: "depth",
        hold: 10,
      },
      {
        title: "The Burma arc",
        body: "To the east, the Indian plate slides obliquely beneath Myanmar. In 2004 the great Sumatra rupture ran north as far as the Andaman Islands.",
        view: { lat: 16, lon: 94, distance: 2.6 },
        color: "magnitude",
        hold: 9,
      },
      {
        title: "Assam, 1950",
        body: "On 15 August 1950 an M8.6 struck the eastern end of the Himalaya, one of the largest earthquakes ever recorded on land. It predates the catalogue, so it appears here as a beacon.",
        view: { lat: 28.4, lon: 96.5, distance: 2.2 },
        marker: { lat: 28.36, lon: 96.45, mag: 8.6 },
        hold: 9,
      },
      {
        title: "Inside the plate",
        body: "Earthquakes also strike far from any boundary. The M6.2 Latur earthquake of 1993 killed about 11,000 people and the M7.7 Bhuj earthquake of 2001 about 20,000: stable regions are not free of earthquakes.",
        view: { lat: 21, lon: 74.5, distance: 2.6 },
        hold: 10,
        source: NCEI,
      },
    ],
  },
  {
    id: "slabs",
    title: "Inside a sinking slab",
    summary: "Cut the planet open to see earthquakes tracing plates down to 700 km.",
    steps: [
      {
        title: "Japan, in cross-section",
        body: "Slicing through northern Japan, earthquakes are drawn at their true depth. The Pacific plate sinks westward, and the earthquakes inside it trace a dipping band, a Wadati–Benioff zone, down toward 600 km.",
        section: "japan",
        time: { at: "now", span: null },
        color: "depth",
        hold: 12,
      },
      {
        title: "Tonga",
        body: "The busiest deep seismicity on Earth. Old, cold Pacific lithosphere plunges steeply, and earthquakes continue to almost 700 km, the deepest anywhere.",
        section: "tonga",
        hold: 10,
      },
      {
        title: "The Central Andes",
        body: "The Nazca plate descends at a shallow angle beneath South America. Intermediate-depth events run under the mountains, and a separate cluster lies about 600 km down beneath Bolivia and Argentina.",
        section: "andes",
        hold: 11,
      },
      {
        title: "The Himalaya",
        body: "A contrast. Where two continents collide, neither sinks deep into the mantle, so almost all the earthquakes stay in the top few tens of kilometres.",
        section: "himalaya",
        hold: 10,
      },
      {
        title: "Why stop at 700 km?",
        body: "Below about 700 km earthquakes cease. The sinking plate has warmed and its minerals have changed, so the rock flows instead of breaking. Exactly how the deepest earthquakes happen at all is still debated.",
        section: null,
        view: { lat: -15, lon: -175, distance: 4.2 },
        hold: 11,
      },
    ],
  },
];

export const storyById = (id: string) => STORIES.find((s) => s.id === id) ?? null;
