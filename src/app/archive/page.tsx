import type { Metadata } from "next";
import { loadArchive } from "@/lib/archive/load";
import { ArchiveIndex } from "@/components/archive/archive-index";

export const metadata: Metadata = {
  title: "Archive",
  description: "Investigations of fifteen landmark earthquakes, from Valdivia 1960 to Kahramanmaraş 2023, built from USGS and NOAA records.",
};

export default async function ArchivePage() {
  return <ArchiveIndex items={await loadArchive()} />;
}
