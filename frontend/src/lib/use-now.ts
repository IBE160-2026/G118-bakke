"use client";

import { useEffect, useState } from "react";

/**
 * The current time, renewed every `stepMs` on the step boundary (a 1000 ms step ticks on whole
 * seconds). Timers stall while a phone sleeps, so the time is also renewed when the window
 * gets focus or the page becomes visible.
 */
export function useNow(stepMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function tick() {
      clearTimeout(timer);
      const current = new Date();
      setNow(current);
      timer = setTimeout(tick, stepMs - (current.getTime() % stepMs));
    }
    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };
    tick();
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stepMs]);

  return now;
}
