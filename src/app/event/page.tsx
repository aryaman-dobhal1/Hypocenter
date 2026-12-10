import type { Metadata } from "next";
import { Suspense } from "react";
import { EventFromQuery } from "@/components/event/event-from-query";

export const metadata: Metadata = {
  title: "Earthquake investigation",
  description: "One earthquake in detail: its tectonic setting, rupture, shaking and what followed, from the USGS record.",
};

export default function EventPage() {
  return (
    <Suspense fallback={null}>
      <EventFromQuery />
    </Suspense>
  );
}
