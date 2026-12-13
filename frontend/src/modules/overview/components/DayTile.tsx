import { Pictogram } from "@/components/pictograms";
import { ROLE_CLASS, ROLE_PICTOGRAM } from "@/components/ui/roles";
import { cn } from "@/lib/utils";
import { tileText, type BoardEntry } from "../today";

/** The landing motion of a tile new on the board (keyframes in globals.css); off under reduced motion. */
export const TILE_LANDING_CLASS = "motion-safe:animate-[tile-land_180ms_ease-out]";

/**
 * The magnet (DESIGN.md Day Tile, generator `tile()`): 94×104, 16 px radius, role fill, a 26 px
 * pictogram, the start time at 16/700, the role name at 12/500 and one detail at 11/400, all in
 * role ink. The live sleep adds a 2 px dashed role-ink edge (the only dashed tile). Every tile
 * has a 2 px edge, transparent unless live, so the content sits at the 12/14 px padding either way.
 * The tile is `relative` so its screen-reader-only side text (absolutely positioned) stays inside
 * the band's scroller: otherwise a tile scrolled out to the right widens the page (Story 6.1).
 */
export function DayTile({ entry, landing = false }: { entry: BoardEntry; landing?: boolean }) {
  const role = ROLE_CLASS[entry.role];
  const text = tileText(entry);
  return (
    <div
      data-slot="day-tile"
      data-role={entry.role}
      data-live={entry.live || undefined}
      className={cn(
        "relative flex h-[104px] w-[94px] shrink-0 flex-col justify-between rounded-tile border-2 px-3 pt-2.5 pb-1 tabular-nums",
        role.fill,
        role.ink,
        entry.live ? ["border-dashed", role.edge] : "border-transparent",
        landing && TILE_LANDING_CLASS,
      )}
    >
      <Pictogram name={ROLE_PICTOGRAM[entry.role]} size={26} className="shrink-0" />
      <p className="flex min-w-0 flex-col">
        <span className="text-tile-time leading-5">{text.time}</span>
        <span className="text-[12px] leading-4 font-medium"> {text.role}</span>
        <span className="flex min-w-0 text-caption-sm leading-[15px]">
          <span className="truncate"> {text.detail}</span>
          {text.more ? <span className="shrink-0 whitespace-pre">{text.more}</span> : null}
          {text.srDetail ? <span className="sr-only">, {text.srDetail}</span> : null}
        </span>
      </p>
    </div>
  );
}
