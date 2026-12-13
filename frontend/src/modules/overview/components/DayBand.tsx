"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Pictogram } from "@/components/pictograms";
import { FullWidth } from "@/components/ui/layout";
import type { BoardEntry } from "../today";
import { dayHref } from "../week";
import { DayTile } from "./DayTile";

// --- Ids already on the board, per child, for the browser session -----------------------
// A tile whose id was not on the board before lands with a short motion. The first load of a
// child in a session only primes the memory, so opening the app animates nothing.

const SEEN_KEY = (childId: string) => `barneloggen:board-seen:${childId}`;
const memory = new Map<string, string[]>();

function readSeen(childId: string): Set<string> | null {
  try {
    const raw = window.sessionStorage.getItem(SEEN_KEY(childId));
    return raw === null ? null : new Set(JSON.parse(raw) as string[]);
  } catch {
    // Storage blocked or unreadable: fall back to this page's memory.
    const kept = memory.get(childId);
    return kept ? new Set(kept) : null;
  }
}

function writeSeen(childId: string, ids: string[]) {
  memory.set(childId, ids);
  try {
    window.sessionStorage.setItem(SEEN_KEY(childId), JSON.stringify(ids));
  } catch {
    // Memory above is enough for this page.
  }
}

/**
 * Ids of tiles that are new on the board during this mount. Computed while rendering, so the
 * landing class is on the tile from its first paint; kept for the mount, so a re-render never
 * cuts the motion short.
 */
function useLandingIds(childId: string, ids: string[]): ReadonlySet<string> {
  const known = useRef<Set<string> | null | undefined>(undefined);
  const landing = useRef(new Set<string>());
  if (known.current === undefined) known.current = typeof window === "undefined" ? null : readSeen(childId);
  if (known.current) for (const id of ids) if (!known.current.has(id)) landing.current.add(id);

  const key = ids.join(",");
  useEffect(() => {
    const current = key ? key.split(",") : [];
    known.current = new Set([...(known.current ?? []), ...current]);
    writeSeen(childId, current);
  }, [childId, key]);

  return landing.current;
}

// --- The band ------------------------------------------------------------------------------

export type DayBandProps = {
  childId: string;
  /** Today's entries in time order (todayEntries). */
  entries: BoardEntry[];
  /** Today's local date (YYYY-MM-DD): the heading opens its day view. */
  day: string;
};

/**
 * The white day band "I dag" (generator `s_oversikt`, `s_tom`): full-bleed and 176 px tall,
 * the heading at the 24 px inset, and the tiles in a list that scrolls inside the band (never
 * the page), clipped at the 24 px inset and scrolled to the newest on the right. "sveip for
 * tidligere" shows only when the tiles overflow. With no entries: two dashed slots. The
 * heading links to today's day view (`/oversikt/{dato}`), the in-app way to delete a mistake
 * logged today; its hit area is 44 px tall (`h-11`, not padding around the text's line box,
 * which came to 43 px) without growing the 24 px heading row.
 */
export function DayBand({ childId, entries, day }: DayBandProps) {
  const headingId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const ids = entries.map((e) => e.id);
  const landing = useLandingIds(childId, ids);
  const newest = ids[ids.length - 1] ?? "";

  // Newest in view on mount and whenever the newest tile changes; a back-dated tile inserted
  // mid-list leaves the scroll where it is.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [newest]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) {
      setOverflows(false);
      return;
    }
    const measure = () => setOverflows(el.scrollWidth > el.clientWidth + 1);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ids.length]);

  return (
    <FullWidth className="bg-surface">
      <section aria-labelledby={headingId} data-slot="day-band" className="flex h-[176px] flex-col pt-[11px]">
        <div className="flex h-6 items-center justify-between gap-3 px-inset">
          <h2 id={headingId} className="text-title text-ink">
            <Link
              href={dayHref(day)}
              data-slot="day-band-link"
              className="-my-2.5 -ml-1 inline-flex h-11 items-center gap-0.5 rounded-mini pr-1 pl-1"
            >
              I dag
              <Pictogram name="chevron" size={16} className="text-ink-sub" />
            </Link>
          </h2>
          {overflows ? (
            <p className="flex items-center gap-0.5 text-caption text-ink-sub">
              <Pictogram name="back" size={14} />
              sveip for tidligere
            </p>
          ) : null}
        </div>
        {entries.length === 0 ? (
          <div className="mt-[11px] flex items-center gap-2.5 pl-inset pr-gutter">
            <div aria-hidden="true" className="h-[104px] w-[94px] shrink-0 rounded-tile border-[1.5px] border-dashed border-control-edge" />
            <div aria-hidden="true" className="h-[104px] w-[94px] shrink-0 rounded-tile border-[1.5px] border-dashed border-control-edge" />
            <p className="min-w-0 pl-1.5">
              <span className="block text-[14px] font-medium text-ink">Første hendelse</span>{" "}
              <span className="block text-body-sm text-ink-sub">havner her, i rekkefølge.</span>
            </p>
          </div>
        ) : (
          <div
            ref={scroller}
            tabIndex={0}
            role="group"
            aria-label="Dagens hendelser"
            data-slot="day-band-scroller"
            className="relative mt-[11px] ml-inset min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <ul className="flex w-max gap-2.5 pr-inset">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <DayTile entry={entry} landing={landing.has(entry.id)} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </FullWidth>
  );
}
