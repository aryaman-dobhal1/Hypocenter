// The curated archive. Facts (time, location, magnitude, depth, mechanism, impacts, tsunami)
// are fetched from USGS and NOAA NCEI by scripts/data/build-archive.ts. The fields here are
// the editorial layer: a display name, the plate setting, and one or two lines on why the
// event matters, each tied to the source that supports it.

export type Setting = "Subduction megathrust" | "Continental collision" | "Continental strike-slip" | "Intraplate strike-slip" | "Intraplate reverse" | "Transform plate boundary";

export type ArchiveEntry = {
  slug: string;
  name: string;
  place: string;
  setting: Setting;
  plates: [string, string];
  significance: string;
  significanceSource: { title: string; url: string };
  search: { start: string; end: string; minMag: number };
};

const LARGEST = { title: "USGS: 20 largest earthquakes in the world", url: "https://www.usgs.gov/programs/earthquake-hazards/science/20-largest-earthquakes-world" };

export const ARCHIVE: ArchiveEntry[] = [
  {
    slug: "valdivia-1960",
    name: "Great Chilean earthquake",
    place: "Valdivia, Chile",
    setting: "Subduction megathrust",
    plates: ["Nazca", "South America"],
    significance: "The most powerful earthquake ever recorded by instruments. Its tsunami crossed the Pacific and caused deaths in Hawaii and Japan.",
    significanceSource: LARGEST,
    search: { start: "1960-05-22", end: "1960-05-23", minMag: 9 },
  },
  {
    slug: "assam-1950",
    name: "Assam–Tibet earthquake",
    place: "Assam, India, and Xizang, China",
    setting: "Continental collision",
    plates: ["India", "Eurasia"],
    significance: "One of the largest earthquakes ever recorded on land, at the eastern end of the Himalaya where India collides with Eurasia.",
    significanceSource: LARGEST,
    search: { start: "1950-08-15", end: "1950-08-16", minMag: 8.3 },
  },
  {
    slug: "alaska-1964",
    name: "Great Alaska earthquake",
    place: "Prince William Sound, Alaska",
    setting: "Subduction megathrust",
    plates: ["Pacific", "North America"],
    significance: "The largest earthquake recorded in North America and the second largest recorded anywhere. Its study helped establish that great earthquakes happen on subduction zones.",
    significanceSource: { title: "USGS: M9.2 Alaska earthquake and tsunami of March 27, 1964", url: "https://www.usgs.gov/programs/earthquake-hazards/science/m92-alaska-earthquake-and-tsunami-march-27-1964" },
    search: { start: "1964-03-28", end: "1964-03-29", minMag: 9 },
  },
  {
    slug: "tangshan-1976",
    name: "Tangshan earthquake",
    place: "Tangshan, Hebei, China",
    setting: "Intraplate strike-slip",
    plates: ["Eurasia", "Eurasia"],
    significance: "Struck directly beneath an industrial city far from any plate boundary. It is among the deadliest earthquakes of the 20th century, and reported death tolls differ widely between sources.",
    significanceSource: { title: "NOAA NCEI Significant Earthquake Database", url: "https://www.ngdc.noaa.gov/hazel/view/hazards/earthquake/search" },
    search: { start: "1976-07-27", end: "1976-07-29", minMag: 7 },
  },
  {
    slug: "michoacan-1985",
    name: "Michoacán earthquake",
    place: "Michoacán coast, Mexico",
    setting: "Subduction megathrust",
    plates: ["Cocos", "North America"],
    significance: "The worst damage was in Mexico City, several hundred kilometres from the epicentre, where soft lake-bed sediments amplified the shaking.",
    significanceSource: { title: "USGS: Mexico City earthquake, 1985", url: "https://www.usgs.gov/programs/earthquake-hazards" },
    search: { start: "1985-09-19", end: "1985-09-20", minMag: 7.5 },
  },
  {
    slug: "latur-1993",
    name: "Latur earthquake",
    place: "Killari, Maharashtra, India",
    setting: "Intraplate reverse",
    plates: ["India", "India"],
    significance: "Struck the stable interior of the Indian plate, far from any plate boundary, in a region long thought to be seismically quiet.",
    significanceSource: { title: "USGS event page", url: "https://earthquake.usgs.gov/earthquakes/eventpage/usp000618c" },
    search: { start: "1993-09-29T22:00:00", end: "1993-09-30T00:00:00", minMag: 6 },
  },
  {
    slug: "kobe-1995",
    name: "Great Hanshin earthquake",
    place: "Kobe, Japan",
    setting: "Continental strike-slip",
    plates: ["Amur", "Philippine Sea"],
    significance: "A shallow rupture beneath the densely built Hanshin region. Afterwards Japan built dense national strong-motion and seismograph networks (K-NET, Hi-net).",
    significanceSource: { title: "NIED: strong-motion seismograph networks", url: "https://www.kyoshin.bosai.go.jp/" },
    search: { start: "1995-01-16", end: "1995-01-18", minMag: 6.5 },
  },
  {
    slug: "bhuj-2001",
    name: "Bhuj earthquake",
    place: "Kachchh, Gujarat, India",
    setting: "Intraplate reverse",
    plates: ["India", "India"],
    significance: "Reverse faulting inside the Indian plate, in the Kachchh rift basin, hundreds of kilometres from the nearest plate boundary.",
    significanceSource: { title: "USGS event page", url: "https://earthquake.usgs.gov/earthquakes/eventpage/usp000a8ds" },
    search: { start: "2001-01-26", end: "2001-01-27", minMag: 7.5 },
  },
  {
    slug: "sumatra-2004",
    name: "Sumatra–Andaman earthquake",
    place: "Off the west coast of northern Sumatra",
    setting: "Subduction megathrust",
    plates: ["India", "Burma"],
    significance: "The rupture ran for well over 1,000 km along the Sunda Trench. Its tsunami killed people in countries around the Indian Ocean, as far as East Africa.",
    significanceSource: LARGEST,
    search: { start: "2004-12-26", end: "2004-12-27", minMag: 9 },
  },
  {
    slug: "wenchuan-2008",
    name: "Wenchuan earthquake",
    place: "Sichuan, China",
    setting: "Continental collision",
    plates: ["Eurasia", "Eurasia"],
    significance: "Thrust faulting along the Longmen Shan, where the Tibetan Plateau meets the Sichuan Basin, driven by India's collision with Eurasia far to the south-west.",
    significanceSource: { title: "USGS event page", url: "https://earthquake.usgs.gov/earthquakes/eventpage/usp000g650" },
    search: { start: "2008-05-12", end: "2008-05-13", minMag: 7.5 },
  },
  {
    slug: "haiti-2010",
    name: "Haiti earthquake",
    place: "Léogâne, near Port-au-Prince, Haiti",
    setting: "Transform plate boundary",
    plates: ["Caribbean", "North America"],
    significance: "A shallow earthquake close to the capital. It is one of the deadliest earthquakes on record, though estimates of the death toll vary widely.",
    significanceSource: { title: "NOAA NCEI Significant Earthquake Database", url: "https://www.ngdc.noaa.gov/hazel/view/hazards/earthquake/search" },
    search: { start: "2010-01-12", end: "2010-01-13", minMag: 6.9 },
  },
  {
    slug: "maule-2010",
    name: "Maule earthquake",
    place: "Offshore Bío-Bío and Maule, Chile",
    setting: "Subduction megathrust",
    plates: ["Nazca", "South America"],
    significance: "Ruptured a stretch of the Chilean subduction zone just north of the 1960 rupture, and is among the largest earthquakes recorded.",
    significanceSource: LARGEST,
    search: { start: "2010-02-27", end: "2010-02-28", minMag: 8.5 },
  },
  {
    slug: "tohoku-2011",
    name: "Tōhoku earthquake",
    place: "Off the Pacific coast of Tōhoku, Japan",
    setting: "Subduction megathrust",
    plates: ["Pacific", "North America"],
    significance: "The largest earthquake recorded in Japan. Its tsunami caused most of the deaths and led to the Fukushima Daiichi nuclear accident.",
    significanceSource: LARGEST,
    search: { start: "2011-03-11", end: "2011-03-12", minMag: 9 },
  },
  {
    slug: "gorkha-2015",
    name: "Gorkha earthquake",
    place: "Gorkha, Nepal",
    setting: "Continental collision",
    plates: ["India", "Eurasia"],
    significance: "Thrust faulting on the Main Himalayan Thrust, the fault along which the Indian plate slides beneath Eurasia and builds the Himalaya.",
    significanceSource: { title: "USGS event page", url: "https://earthquake.usgs.gov/earthquakes/eventpage/us20002926" },
    search: { start: "2015-04-25", end: "2015-04-26", minMag: 7.5 },
  },
  {
    slug: "kahramanmaras-2023",
    name: "Kahramanmaraş earthquakes",
    place: "Pazarcık, Türkiye, near the Syrian border",
    setting: "Continental strike-slip",
    plates: ["Anatolia", "Arabia"],
    significance: "Two large earthquakes, M7.8 and then M7.5 about nine hours later, ruptured segments of the East Anatolian fault system.",
    significanceSource: { title: "USGS event page", url: "https://earthquake.usgs.gov/earthquakes/eventpage/us6000jllz" },
    search: { start: "2023-02-06T01:00:00", end: "2023-02-06T02:00:00", minMag: 7.5 },
  },
];
