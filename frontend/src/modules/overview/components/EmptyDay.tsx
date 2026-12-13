import Link from "next/link";
import { Pictogram } from "@/components/pictograms";
import { Button } from "@/components/ui/button";
import { HOME_PATH, MEAL_NEW_PATH, SLEEP_NEW_PATH } from "@/lib/routes";
import { DAY_MESSAGES } from "../day";

/**
 * The empty day (screen 20, generator `s_dag` without entries): a white 22 px card with three
 * 28 px dashed slots, the copy, and the compact 44 px secondary links "Søvn" and "Måltid",
 * which log on this day. "Måltid" comes back here; "Søvn" returns to the Søvn tab (`/sovn/ny`
 * has no `fra`).
 */
export function EmptyDay({ dato }: { dato: string }) {
  // `dato` is a checked "YYYY-MM-DD" day key: nothing to escape.
  const sleepHref = `${SLEEP_NEW_PATH}?dato=${dato}`;
  const mealHref = `${MEAL_NEW_PATH}?dato=${dato}&fra=${HOME_PATH}/${dato}`;
  return (
    <section data-slot="empty-day" className="flex min-w-0 flex-col rounded-card-lg bg-surface px-4 pt-6 pb-4">
      <div aria-hidden="true" className="flex gap-2 pl-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className="size-7 rounded-mini border-[1.5px] border-dashed border-control-edge" />
        ))}
      </div>
      <h2 className="mt-6 text-[16px] font-semibold text-ink">{DAY_MESSAGES.emptyTitle}</h2>
      <p className="mt-1 text-body-sm text-ink-sub">{DAY_MESSAGES.emptyDetail}</p>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Button variant="secondary" size="small" asChild>
          <Link href={sleepHref}>
            <Pictogram name="moon" size={22} />
            <span className="truncate">{DAY_MESSAGES.emptySleep}</span>
          </Link>
        </Button>
        <Button variant="secondary" size="small" asChild>
          <Link href={mealHref}>
            <Pictogram name="spoon" size={22} />
            <span className="truncate">{DAY_MESSAGES.emptyMeal}</span>
          </Link>
        </Button>
      </div>
    </section>
  );
}
