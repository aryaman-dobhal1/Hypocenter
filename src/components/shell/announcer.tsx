"use client";

import { useEffect, useState } from "react";

// One persistent, visually hidden live region. Regions created together with their text are often
// missed by screen readers, so changes that happen away from focus (a selection on the globe, a new
// view) are announced through this one instead.
let push: ((text: string) => void) | null = null;

export function announce(text: string) {
  push?.(text);
}

export function Announcer() {
  const [text, setText] = useState("");
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    push = (next) => {
      // Clear first so the same message twice is still read.
      setText("");
      clearTimeout(t);
      t = setTimeout(() => setText(next), 60);
    };
    return () => {
      push = null;
      clearTimeout(t);
    };
  }, []);
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {text}
    </div>
  );
}
