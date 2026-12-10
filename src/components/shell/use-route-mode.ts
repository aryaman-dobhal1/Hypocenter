"use client";

import { useEffect } from "react";
import { useStore, type Mode } from "@/state/store";
import { cinematic } from "@/components/globe/cinematic";
import { HOME, cameraRef } from "@/components/globe/camera-rig";

/**
 * Puts the globe in the mode a route needs and restores the time machine when the route unmounts.
 * Arriving straight at a page skips the intro and brings the planet into view (unless the page asks for
 * its own flight, `fly: false`).
 */
export function useRouteMode(mode: Mode, { fly = true }: { fly?: boolean } = {}) {
  useEffect(() => {
    const s = useStore.getState();
    s.setMode(mode);
    if (!s.introDone) {
      cinematic.exposure = 1;
      cinematic.reveal = 1;
      useStore.setState({ introDone: true });
      if (fly) s.flyTo(HOME.lat, HOME.lon, HOME.distance, 1.6);
    }
    return () => {
      useStore.getState().setMode("history");
      void cameraRef.current?.setFocalOffset(0, 0, 0, true);
    };
  }, [mode, fly]);
}
