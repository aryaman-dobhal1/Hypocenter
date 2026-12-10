"use client";

import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";

/** A number that counts to its new value instead of jumping. Screen readers get the final value only. */
const INTEGER = (v: number) => Math.round(v).toLocaleString("en-US");

export function AnimatedNumber({ value, format = INTEGER, className }: { value: number; format?: (v: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = format(value);
      from.current = value;
      return;
    }
    const c = animate(from.current, value, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => (el.textContent = format(v)),
    });
    from.current = value;
    return () => c.stop();
  }, [value, format, reduce]);
  return (
    <span className={className}>
      <span ref={ref} aria-hidden="true">
        {format(0)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
