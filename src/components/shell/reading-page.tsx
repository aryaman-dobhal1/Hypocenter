"use client";

import { useEffect } from "react";
import { motion } from "motion/react";
import { useStore } from "@/state/store";
import { useRouteMode } from "./use-route-mode";
import { cameraRef } from "@/components/globe/camera-rig";

/** A long-form page in a column over the globe, which keeps turning behind it with the full catalogue. */
export function ReadingPage({ children, view = { lat: 10, lon: 140, distance: 3.4 } }: { children: React.ReactNode; view?: { lat: number; lon: number; distance: number } }) {
  useRouteMode("archive", { fly: false });
  useEffect(() => {
    const s = useStore.getState();
    useStore.setState({ span: null, head: s.now });
    s.flyTo(view.lat, view.lon, view.distance, 1.4);
    void cameraRef.current?.setFocalOffset(window.innerWidth >= 1024 ? -0.5 : 0, 0, 0, true);
  }, [view.lat, view.lon, view.distance]);
  return (
    <motion.div
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto fixed bottom-14 left-0 top-16 w-full overflow-y-auto scroll-thin bg-obsidian/90 md:bottom-4 md:left-4 md:top-20 md:w-[38rem] md:bg-transparent"
    >
      <article className="panel min-h-full bg-obsidian/85 px-6 pb-10 pt-8 md:px-10">{children}</article>
    </motion.div>
  );
}
