"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import gsap from "gsap";
import { useStore } from "@/state/store";
import { cinematic } from "@/components/globe/cinematic";
import { cameraRef, HOME } from "@/components/globe/camera-rig";
import { catalogRef, useReducedMotion } from "@/components/shell/experience";
import { toVec } from "@/lib/geo";
import { CATALOG_START_DAY } from "@/lib/time";
import { sound } from "@/lib/sound";
import { Toggle } from "@/components/ui/controls";

/** Vertical focal offset while the title is shown: the planet sits lower, under the type. */
const TITLE_OFFSET = -0.82;

// Run on wall-clock time: on a slow frame the sequence should skip ahead, not slow down.
gsap.ticker.lagSmoothing(0);

/** Events up to `day`, from the monthly histogram (fast enough to run every frame). */
function countUpTo(day: number) {
  const c = catalogRef.current;
  if (!c) return 0;
  const months = Math.floor((day - CATALOG_START_DAY) / 30.4375);
  let n = 0;
  for (let i = 0; i < Math.min(months, c.monthlyUsgs.length); i++) n += c.monthlyUsgs[i];
  return n;
}

const usgsTotal = () => catalogRef.current?.index.years.reduce((a, y) => a + y.usgs, 0) ?? 0;

export function Intro() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<"running" | "title">("running");
  const [soundOn, setSoundOn] = useState(false);
  const counter = useRef<HTMLSpanElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => sound.subscribe((s) => setSoundOn(s.enabled)), []);
  const showTotal = () => {
    if (counter.current) counter.current.textContent = usgsTotal().toLocaleString("en-US");
  };

  useEffect(() => {
    // A shared link skips the intro (TimeMachine applies its parameters); don't touch the clock or camera.
    if (new URLSearchParams(location.search).size > 0) return;
    const s = useStore.getState();
    const end = s.now;
    const finish = () => {
      cinematic.exposure = 1;
      cinematic.reveal = 1;
      cinematic.cameraLocked = false;
      useStore.setState({ head: useStore.getState().now, span: null });
      showTotal();
      const c = cameraRef.current;
      if (c) {
        const [x, y, z] = toVec(HOME.lat, HOME.lon, HOME.distance);
        void c.setLookAt(x, y, z, 0, 0, 0, false);
        void c.setFocalOffset(0, TITLE_OFFSET, 0, false);
      }
      setPhase("title");
    };

    if (reduced) {
      finish();
      return;
    }

    cinematic.exposure = 0;
    cinematic.reveal = 0;
    cinematic.cameraLocked = true;
    useStore.setState({ head: CATALOG_START_DAY, span: null });

    let raf = 0;
    const start = () => {
      const c = cameraRef.current;
      if (!c) {
        raf = requestAnimationFrame(start);
        return;
      }
      const cam = { lon: HOME.lon - 80, lat: HOME.lat - 10, dist: 8.5, off: 0 };
      const place = () => {
        const [x, y, z] = toVec(cam.lat, cam.lon, cam.dist);
        void c.setLookAt(x, y, z, 0, 0, 0, false);
        void c.setFocalOffset(0, cam.off, 0, false);
      };
      place();
      const head = { day: CATALOG_START_DAY };
      tl.current = gsap
        .timeline({ onComplete: finish })
        .to(cinematic, { exposure: 1, duration: 2.6, ease: "power2.inOut" }, 0.4)
        .to(cam, { lon: HOME.lon, lat: HOME.lat, dist: HOME.distance, duration: 6.2, ease: "power3.inOut", onUpdate: place }, 0)
        .to(cam, { off: TITLE_OFFSET, duration: 1.6, ease: "power2.inOut", onUpdate: place }, 5.0)
        .to(cinematic, { reveal: 1, duration: 1.2, ease: "power1.out" }, 2.2)
        .to(
          head,
          {
            day: end,
            duration: 4.2,
            ease: "power1.inOut",
            onUpdate: () => {
              useStore.setState({ head: head.day });
              if (counter.current) counter.current.textContent = countUpTo(head.day).toLocaleString("en-US");
            },
          },
          2.2,
        )
        .add(() => setPhase("title"), 5.6);
    };
    start();
    return () => {
      cancelAnimationFrame(raf);
      tl.current?.kill();
    };
  }, [reduced]);

  const skip = () => {
    tl.current?.progress(1);
    tl.current?.kill();
    cinematic.exposure = 1;
    cinematic.reveal = 1;
    cinematic.cameraLocked = false;
    useStore.setState({ head: useStore.getState().now });
    showTotal();
    setPhase("title");
  };

  const enter = (to?: string) => {
    skip();
    sound.whoosh();
    const c = cameraRef.current;
    if (c && !reduced) {
      c.smoothTime = 1.1;
      void c.setFocalOffset(0, 0, 0, true).then(() => (c.smoothTime = 0.35));
    } else void c?.setFocalOffset(0, 0, 0, false);
    useStore.setState({ introDone: true });
    if (to) router.push(to);
  };


  return (
    <div className="pointer-events-none fixed inset-0 z-30">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgb(5_7_11/0.75)_100%)]" />

      <div className="absolute left-6 top-6 flex items-center gap-4 sm:left-10 sm:top-8">
        <span className="wide text-xs font-semibold text-white/80">Hypocenter</span>
      </div>

      <div className="pointer-events-auto absolute right-6 top-6 flex items-center gap-3 sm:right-10 sm:top-8">
        <div className="w-24">
          <Toggle label="Sound" checked={soundOn} onChange={(v) => void sound.setEnabled(v)} />
        </div>
        {phase === "running" && (
          <button type="button" onClick={skip} className="border border-line px-3 py-1.5 text-xs text-silver transition-colors hover:border-cyan hover:text-cyan">
            Skip intro
          </button>
        )}
      </div>

      <div className="absolute bottom-8 left-6 sm:bottom-10 sm:left-10" aria-live="off">
        <p className="num text-3xl font-light tracking-tight text-white sm:text-4xl">
          <span ref={counter}>0</span>
        </p>
        <p className="mt-1 text-xs text-silver">earthquakes of magnitude 4.5 or more since 1975, from the USGS catalogue</p>
      </div>

      <AnimatePresence>
        {phase === "title" && (
          <motion.div
            className="absolute inset-x-0 top-[13vh] flex flex-col items-center px-6 text-center"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <div aria-hidden="true" className="absolute -inset-x-10 -top-24 bottom-[-4rem] -z-10 bg-[radial-gradient(ellipse_at_center,rgb(5_7_11/0.78)_0%,rgb(5_7_11/0.45)_45%,transparent_72%)]" />
            <h1 className="wide max-w-4xl text-[clamp(1.6rem,4.6vw,3.6rem)] font-semibold leading-[1.05] text-white">The Earth never stops moving.</h1>
            <p className="mt-4 text-base text-silver sm:text-lg">Explore 50 years of seismic history.</p>
            <div className="pointer-events-auto mt-9 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => enter()}
                className="wide bg-cyan px-6 py-3.5 text-xs font-semibold text-obsidian shadow-[0_0_40px_rgb(0_217_255/0.35)] transition-colors hover:bg-white"
                autoFocus
              >
                Enter the time machine
              </button>
              <button
                type="button"
                onClick={() => enter("/live")}
                className="wide border border-line-strong bg-obsidian/40 px-6 py-3.5 text-xs font-semibold text-white backdrop-blur transition-colors hover:border-red hover:text-white"
              >
                <span className="live-dot mr-2.5 inline-block h-1.5 w-1.5 rounded-full bg-red align-middle" />
                Explore live earthquakes
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
