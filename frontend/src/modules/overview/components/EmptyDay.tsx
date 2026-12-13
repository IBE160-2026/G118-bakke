import Link from "next/link";
import { Pictogram } from "@/components/pictograms";
import { Button } from "@/components/ui/button";
import { DIAPER_NEW_PATH, HOME_PATH, MEAL_NEW_PATH, SLEEP_NEW_PATH } from "@/lib/routes";
import { DAY_MESSAGES } from "../day";

/** Three buttons share the card's width at 360 px: a tighter inset and icon gap than a full-width secondary. */
const THIRD = "gap-1.5 px-2";

/**
 * The empty day (screen 20, generator `s_dag` without entries): a white 22 px card with three
 * 28 px dashed slots, the copy, and the compact 44 px secondary links "Søvn", "Måltid" and
 * "Bleie", which log on this day. "Måltid" and "Bleie" come back here; "Søvn" returns to the
 * Søvn tab (`/sovn/ny` has no `fra`).
 */
export function EmptyDay({ dato }: { dato: string }) {
  // `dato` is a checked "YYYY-MM-DD" day key: nothing to escape.
  const sleepHref = `${SLEEP_NEW_PATH}?dato=${dato}`;
  const mealHref = `${MEAL_NEW_PATH}?dato=${dato}&fra=${HOME_PATH}/${dato}`;
  const diaperHref = `${DIAPER_NEW_PATH}?dato=${dato}&fra=${HOME_PATH}/${dato}`;
  return (
    <section data-slot="empty-day" className="flex min-w-0 flex-col rounded-card-lg bg-surface px-4 pt-6 pb-4">
      <div aria-hidden="true" className="flex gap-2 pl-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className="size-7 rounded-mini border-[1.5px] border-dashed border-control-edge" />
        ))}
      </div>
      <h2 className="mt-6 text-[16px] font-semibold text-ink">{DAY_MESSAGES.emptyTitle}</h2>
      <p className="mt-1 text-body-sm text-ink-sub">{DAY_MESSAGES.emptyDetail}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Button variant="secondary" size="small" asChild className={THIRD}>
          <Link href={sleepHref}>
            <Pictogram name="moon" size={20} />
            <span className="truncate">{DAY_MESSAGES.emptySleep}</span>
          </Link>
        </Button>
        <Button variant="secondary" size="small" asChild className={THIRD}>
          <Link href={mealHref}>
            <Pictogram name="spoon" size={20} />
            <span className="truncate">{DAY_MESSAGES.emptyMeal}</span>
          </Link>
        </Button>
        <Button variant="secondary" size="small" asChild className={THIRD}>
          <Link href={diaperHref}>
            <Pictogram name="diaper" size={20} />
            <span className="truncate">{DAY_MESSAGES.emptyDiaper}</span>
          </Link>
        </Button>
      </div>
    </section>
  );
}
