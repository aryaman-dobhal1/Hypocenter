import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import { ReadingPage } from "@/components/shell/reading-page";

export const metadata: Metadata = {
  title: "About the data",
  description: "Where Hypocenter's earthquake data comes from, how it is processed, its licences and its limitations.",
};

type Index = {
  fetchedAt: string;
  total: number;
  minMagnitude: number;
  firstYear: number;
  years: { usgs: number }[];
  placesRestored?: { count: number };
  india: { events: number; droppedAsDuplicates: number; droppedWithoutMagnitude: number; droppedAsMirrored: number; droppedAsUnconfirmed: number; confirmMagnitude: number; fetchedAt: string; box: { minlatitude: number; maxlatitude: number; minlongitude: number; maxlongitude: number } };
};

const fmt = (n: number) => n.toLocaleString("en-US");
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-7">
      <h2 className="mb-3 text-lg font-medium text-white">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-silver [&_a]:text-cyan [&_a:hover]:underline [&_strong]:font-medium [&_strong]:text-white">{children}</div>
    </section>
  );
}

export default async function AboutPage() {
  const index = JSON.parse(await readFile(join(process.cwd(), "public/data/catalog/index.json"), "utf8")) as Index;
  const usgs = index.years.reduce((s, y) => s + y.usgs, 0);
  const b = index.india.box;
  return (
    <ReadingPage>
      <h1 className="display text-[2.6rem] leading-none text-white md:text-[3.25rem]">About the data</h1>
      <p className="mt-4 text-[15px] leading-relaxed text-silver">
        Every earthquake in Hypocenter comes from a public scientific catalogue. Nothing is simulated. This page lists the sources, what was done to them, and what they can’t tell you.
      </p>

      <Block title="The 50-year catalogue">
        <p>
          <strong>{fmt(usgs)} earthquakes</strong> of magnitude {index.minMagnitude} and above since {index.firstYear}, from the{" "}
          <a href="https://earthquake.usgs.gov/data/comcat/" target="_blank" rel="noreferrer">USGS ANSS Comprehensive Earthquake Catalog (ComCat)</a>, downloaded year by year from the USGS FDSN event service on {date(index.fetchedAt)}. ComCat is a U.S. Government work in the public domain.
        </p>
        <p>
          Records are kept as published, including their magnitude type (Mw, mb, Ms and others are different scales and are labelled as such). Events at a common default depth (0, 10, 33 or 35 km) with no reported depth uncertainty are flagged on screen: the depth was most likely fixed by the locating agency rather than measured.
        </p>
        {index.placesRestored && (
          <p>
            ComCat’s historical query service returns “?” in place of letters outside plain ASCII (“P?hala, Hawaii” for Pāhala). USGS takes these nearby-place names from{" "}
            <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>, so Hypocenter restored {fmt(index.placesRestored.count)} of them by matching each name, its country and its stated distance from the epicentre against the GeoNames gazetteer (CC BY 4.0). A few dozen with no confident match are shown as USGS has them.
          </p>
        )}
      </Block>

      <Block title="Small earthquakes in and around India">
        <p>
          ComCat is only complete above about M4.5 worldwide. For the Indian region, Hypocenter adds <strong>{fmt(index.india.events)} smaller events</strong> from the{" "}
          <a href="https://doi.org/10.31905/D808B830" target="_blank" rel="noreferrer">International Seismological Centre (ISC) On-line Bulletin</a>, covering latitudes {b.minlatitude}° to {b.maxlatitude}° N and longitudes {b.minlongitude}° to {b.maxlongitude}° E. That box also takes in parts of Pakistan, Nepal, Bhutan, Bangladesh, Myanmar, China and Afghanistan. Many of these events were located by India’s National Center for Seismology.
        </p>
        <p>Before merging, Hypocenter removed ISC records that</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>duplicate a USGS event within 60 seconds and 100 km ({fmt(index.india.droppedAsDuplicates)});</li>
          <li>have no magnitude ({fmt(index.india.droppedWithoutMagnitude)});</li>
          <li>mirror a USGS event on the other side of the planet, a sign error in some preliminary solutions ({index.india.droppedAsMirrored});</li>
          <li>claim M{index.india.confirmMagnitude} or more with no USGS counterpart. ComCat is complete at that size, so these are almost certainly bad solutions ({index.india.droppedAsUnconfirmed}).</li>
        </ul>
        <p>
          ISC data is cited as: International Seismological Centre (2026), On-line Bulletin, https://doi.org/10.31905/D808B830. Recent months come from the ISC’s preliminary bulletin and are revised as the ISC reviews them, a process that runs about two years behind.
        </p>
      </Block>

      <Block title="Live earthquakes">
        <p>
          The <Link href="/live">live view</Link> reads the{" "}
          <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noreferrer">USGS real-time GeoJSON feeds</a> directly from your browser. USGS regenerates them about once a minute; Hypocenter checks every minute for the hour and day feeds and less often for longer ones. Automatic solutions are labelled and often change once a seismologist reviews them.
        </p>
      </Block>

      <Block title="The archive">
        <p>
          Each <Link href="/archive">investigation</Link> combines the USGS event page (tectonic summary, moment tensor, historical notes, all quoted with links) with the{" "}
          <a href="https://www.ngdc.noaa.gov/hazel/view/hazards/earthquake/search" target="_blank" rel="noreferrer">NOAA NCEI Global Significant Earthquake Database</a> and its tsunami database for deaths, damage and water heights. The one-line “why it matters” notes are Hypocenter’s own, each linked to the source that supports it.
        </p>
      </Block>

      <Block title="Plates, maps and the planet">
        <p>
          Plate boundaries are the PB2002 model of Bird (2003), <em>An updated digital model of plate boundaries</em>, Geochemistry, Geophysics, Geosystems 4(3), doi:10.1029/2001GC000252, via the GeoJSON conversion by Hugo Ahlenius (Open Data Commons Attribution License). Plate areas are computed by Hypocenter from those outlines. PB2002 gives relative motion between plates, not absolute motion, so absolute motion isn’t shown.
        </p>
        <p>
          The cross-section’s layers follow the Preliminary Reference Earth Model (Dziewonski &amp; Anderson, 1981). The daytime Earth is NASA’s Blue Marble shaded relief and bathymetry, served by <a href="https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api" target="_blank" rel="noreferrer">NASA GIBS</a>; when you zoom in, sharper tiles of the same layer (down to about 500 m a pixel) stream in for the area on screen. Night lights, clouds and the normal map are from <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">Solar System Scope</a> (CC BY 4.0), based on NASA imagery.
        </p>
      </Block>

      <Block title="Derived numbers">
        <p>
          Seismic moment is computed from Mw as M₀ = 10^(1.5·Mw + 9.1) N·m, unless a USGS moment tensor gives it directly. Radiated energy uses log₁₀E = 1.5·M + 4.8 and is always shown as an estimate. Faulting style comes from the rake of the USGS nodal plane. Aftershock search areas use the rupture-length scaling of Wells &amp; Coppersmith (1994).
        </p>
      </Block>

      <Block title="Limits">
        <ul className="list-disc space-y-1 pl-5">
          <li>The catalogue is not equally complete everywhere or at every time. Coverage of smaller events improved greatly over these 50 years, so apparent increases in activity are partly better detection.</li>
          <li>Different magnitude types are not exactly interchangeable, and older magnitudes saturate for the largest events.</li>
          <li>Sounds are synthesised for the interface. They are not recordings or sonified seismograms. The pulse for new live events is a design choice, not data.</li>
          <li>Hypocenter is for exploration and learning. For warnings and emergencies, follow your national seismic and tsunami agencies.</li>
        </ul>
      </Block>
    </ReadingPage>
  );
}
