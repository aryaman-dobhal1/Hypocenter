"use client";

import { MotionConfig } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getCatalog, type Catalog } from "@/lib/catalog/catalog";
import { initClock, useStore } from "@/state/store";
import { sound } from "@/lib/sound";
import { Announcer } from "./announcer";
import { TopBar } from "./top-bar";
import { Tooltip } from "./tooltip";
import { Player } from "./player";
import { FlatMap } from "./flat-map";

const GlobeCanvas = dynamic(() => import("@/components/globe/globe-canvas").then((m) => m.GlobeCanvas), { ssr: false });

/** Shared catalogue instance for UI components (null until the index has loaded). */
export const catalogRef: { current: Catalog | null } = { current: null };

export function useCatalog() {
  const [cat, setCat] = useState<Catalog | null>(catalogRef.current);
  const loadedYears = useStore((s) => s.loaded.years);
  useEffect(() => {
    if (!cat) getCatalog().then(setCat, () => {});
  }, [cat]);
  return { catalog: cat, loadedYears };
}

let webgl2: boolean | null = null;
function hasWebGL2() {
  if (webgl2 === null) {
    try {
      webgl2 = !!document.createElement("canvas").getContext("webgl2");
    } catch {
      webgl2 = false;
    }
  }
  return webgl2;
}
const noop = () => () => {};

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches || document.documentElement.dataset.motion === "reduce");
    update();
    mq.addEventListener("change", update);
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    return () => {
      mq.removeEventListener("change", update);
      obs.disconnect();
    };
  }, []);
  return reduced;
}

export function Experience({ children }: { children: React.ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const webgl = useSyncExternalStore(noop, hasWebGL2, () => null);
  const reduced = useReducedMotion();

  useEffect(() => {
    initClock();
    sound.load();
    try {
      if (localStorage.getItem("hypocenter:motion") === "reduce") document.documentElement.dataset.motion = "reduce";
      const pal = localStorage.getItem("hypocenter:palette");
      if (pal === "colorblind") useStore.setState({ palette: "colorblind" });
    } catch {}
    const ctrl = new AbortController();
    getCatalog()
      .then((c) => {
        catalogRef.current = c;
        setCatalog(c);
        useStore.setState({ loaded: { years: c.loadedCount, totalYears: c.years.length, error: null } });
        c.on(() => useStore.setState({ loaded: { years: c.loadedCount, totalYears: c.years.length, error: null } }));
        return c.loadAll(4, ctrl.signal);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") useStore.setState((s) => ({ loaded: { ...s.loaded, error: err.message } }));
      });
    return () => ctrl.abort();
  }, []);

  return (
    // Interface motion follows the same switch as the globe: the OS setting or the in-app one.
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>
      <a href="#panels" className="skip-link">
        Skip to controls
      </a>
      {webgl === false ? <FlatMap catalog={catalog} /> : webgl && <GlobeCanvas catalog={catalog} reduced={reduced} />}
      <div className="grain" aria-hidden="true" />
      <Player />
      <TopBar />
      <Announcer />
      <main id="panels" className="pointer-events-none fixed inset-0 z-20 pt-16">
        {children}
      </main>
      <Tooltip catalog={catalog} />
    </MotionConfig>
  );
}
