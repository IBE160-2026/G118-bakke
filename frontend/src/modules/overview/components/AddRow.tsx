import Link from "next/link";
import { useId } from "react";
import { Pictogram } from "@/components/pictograms";
import { Button } from "@/components/ui/button";
import { ROLE_CLASS, ROLE_NAME, ROLE_PICTOGRAM, type Role } from "@/components/ui/roles";
import { DIAPER_NEW_PATH, HOME_PATH, MEAL_NEW_PATH } from "@/lib/routes";
import { cn } from "@/lib/utils";

const MEAL_ROLES = ["breastfeeding", "bottle", "solids"] as const satisfies readonly Role[];
const ADD_ROLES = [...MEAL_ROLES, "diaper"] as const satisfies readonly Role[];

/** The manual meal form with `type` picked, returning to Oversikt. */
export const addMealHref = (type: (typeof MEAL_ROLES)[number]) => `${MEAL_NEW_PATH}?type=${type}&steg=skjema&fra=${HOME_PATH}`;
/** The diaper form, returning to Oversikt (Story 7.5). */
export const ADD_DIAPER_HREF = `${DIAPER_NEW_PATH}?fra=${HOME_PATH}`;
const addHref = (role: (typeof ADD_ROLES)[number]) => (role === "diaper" ? ADD_DIAPER_HREF : addMealHref(role));
/** The sentence step of `/mat/ny`, returning to Oversikt. */
export const SENTENCE_HREF = `${MEAL_NEW_PATH}?fra=${HOME_PATH}`;

/**
 * "Legg til" (generator `add_row`): four equal 76 px add tiles in solid role fill (pictogram
 * top left, "+" top right, role name at the bottom), Amming, Flaske, Fast føde and Bleie, then
 * the 48 px secondary "Skriv en setning". Four in a row from a 480 px viewport; narrower, a
 * 2×2 grid, so "Fast føde" never truncates and the page never scrolls sideways at 360 px.
 */
export function AddRow() {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      <h2 id={headingId} className="px-2 text-title text-ink">
        Legg til
      </h2>
      <ul data-slot="add-row" className="mt-1.5 grid grid-cols-2 gap-tile-gap min-[480px]:grid-cols-4">
        {ADD_ROLES.map((role) => {
          const name = ROLE_NAME[role];
          return (
            <li key={role} className="min-w-0">
              <Link
                href={addHref(role)}
                aria-label={`Legg til ${name.toLowerCase()}`}
                data-slot="add-tile"
                className={cn(
                  "flex h-(--add-tile-height) min-h-11 min-w-11 flex-col justify-between rounded-(--add-tile-rounded) px-3.5 pt-3 pb-2.5",
                  ROLE_CLASS[role].fill,
                  ROLE_CLASS[role].ink,
                )}
              >
                <span className="flex items-start justify-between">
                  <Pictogram name={ROLE_PICTOGRAM[role]} size={26} />
                  <Pictogram name="plus" size={18} strokeWidth={2.2} />
                </span>
                <span className="truncate text-[14px] leading-5 font-semibold">{name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Button variant="secondary" size="compact" asChild className="mt-2.5">
        <Link href={SENTENCE_HREF}>
          <Pictogram name="pen" size={22} />
          <span className="truncate">Skriv en setning</span>
        </Link>
      </Button>
    </section>
  );
}
