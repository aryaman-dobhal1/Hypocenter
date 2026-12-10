import type { Metadata } from "next";
import { Analytics } from "@/components/analytics/analytics";

export const metadata: Metadata = {
  title: "Analytics",
  description: "Fifty years of earthquakes in numbers: yearly rates by magnitude, energy released, depth distribution, and a side-by-side comparison of any two periods.",
};

export default function AnalyticsPage() {
  return <Analytics />;
}
