import type { Metadata } from "next";
import { LiveView } from "@/components/live/live-view";

export const metadata: Metadata = {
  title: "Live earthquakes",
  description: "Earthquakes from the past hour, day, week or month, streamed from the USGS real-time feeds onto a 3D globe.",
};

export default function LivePage() {
  return <LiveView />;
}
