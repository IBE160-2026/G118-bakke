"use client";

import Link from "next/link";
import { Pictogram } from "@/components/pictograms";
import { Banner } from "@/components/ui/banner";
import { Button, SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ROLE_CLASS, ROLE_NAME, ROLE_PICTOGRAM } from "@/components/ui/roles";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { MEAL_NEW_PATH } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { dayKey, formatAgo, formatClock, formatDayHeading, formatShortDate, localToday } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useOverview } from "@/modules/overview/hooks";
import type { Food, Meal, MealType } from "../api";
import { useFoods } from "../hooks";

const solids = ROLE_CLASS.solids;

/** A failed read worth a banner: anything but 401 (apiFetch already sends the user to login). */
function failureCode(isError: boolean, error: unknown) {
  if (!isError || (error instanceof ApiError && error.status === 401)) return null;
  return error instanceof ApiError ? error.code : "network_error";
}

/** The type of the last meal: the last overview meal starting at `startedAt`, or null outside the window. */
export function lastMealType(meals: readonly Meal[], startedAt: string): MealType | null {
  const at = new Date(startedAt).getTime();
  const same = meals.filter((m) => new Date(m.started_at).getTime() === at);
  return same.length > 0 ? same[same.length - 1].meal_type : null;
}

/** "Siste måltid kl. 09:30", or "Siste måltid 11. des kl. 09:30" when it was not today. */
export function lastMealTitle(startedAt: string, now: Date): string {
  const clock = formatClock(startedAt);
  if (dayKey(startedAt) === localToday(now)) return `Siste måltid kl. ${clock}`;
  return `Siste måltid ${formatShortDate(startedAt, now)} kl. ${clock}`;
}

/** "Fast føde · 2 t 5 min siden", or "{varighet} siden" without a type. */
export function lastMealSubline(type: MealType | null, startedAt: string, now: Date): string {
  const ago = `${formatAgo(startedAt, now)} siden`;
  return type ? `${ROLE_NAME[type]} · ${ago}` : ago;
}

export const timesLabel = (n: number) => (n === 1 ? "1 gang" : `${n} ganger`);
export const foodCountLabel = (n: number) => `${n === 1 ? "1 matvare" : `${n} matvarer`} · nyeste først`;

/** Whether a food was first logged inside the overview window `[from, to)`. */
export function isNew(food: Food, week: { from: string; to: string }): boolean {
  const at = new Date(food.first_logged_at).getTime();
  return at >= new Date(week.from).getTime() && at < new Date(week.to).getTime();
}

/**
 * The Mat tab (screens 10 and 21): "Nytt måltid", the last meal and the Food Catalog. The
 * primary always works, whatever the two reads do; each read fails on its own banner, above
 * whatever it still has cached.
 */
export function MealsScreen() {
  const now = useNow(60_000);
  const overview = useOverview();
  const foods = useFoods();
  // A failed refetch keeps the cached data on screen, under its banner.
  const overviewFailure = failureCode(overview.isError, overview.error);
  const foodsFailure = failureCode(foods.isError, foods.error);
  const last = overview.data?.last_meal_started_at ?? null;

  return (
    <>
      <ScreenHeader title="Mat" subline={formatDayHeading(now)} />
      <FormBlock>
        <Button variant="primary" asChild>
          <Link href={MEAL_NEW_PATH}>
            <Pictogram name="plus" size={24} />
            <span className="truncate">Nytt måltid</span>
          </Link>
        </Button>
        {overviewFailure ? (
          <Banner kind="error" title="Fikk ikke hentet siste måltid" lines={[errorMessage(overviewFailure)]}>
            <SecondaryButton type="button" size="small" icon="retry" onClick={() => void overview.refetch()}>
              Prøv igjen
            </SecondaryButton>
          </Banner>
        ) : null}
        {overview.data && last ? (
          <LastMealCard type={lastMealType(overview.data.meals, last)} startedAt={last} now={now} />
        ) : null}
      </FormBlock>
      <FormBlock className="mt-6">
        <section aria-labelledby="matkatalog" className="flex min-w-0 flex-col gap-stack">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 id="matkatalog" className="text-title-lg text-ink">
              Matkatalog
            </h2>
            {foods.data && foods.data.length > 0 ? (
              <p className="text-body-sm text-ink-sub tabular-nums">{foodCountLabel(foods.data.length)}</p>
            ) : null}
          </div>
          {foodsFailure ? (
            <Banner kind="error" title="Fikk ikke hentet matkatalogen" lines={[errorMessage(foodsFailure)]}>
              <SecondaryButton type="button" size="small" icon="retry" onClick={() => void foods.refetch()}>
                Prøv igjen
              </SecondaryButton>
            </Banner>
          ) : null}
          {foods.data && foods.data.length === 0 ? <EmptyCatalog /> : null}
          {foods.data && foods.data.length > 0 ? (
            <ul className="flex min-w-0 flex-col gap-row-gap">
              {foods.data.map((food) => (
                <FoodRow key={food.id} food={food} isNew={isNew(food, overview.week)} now={now} />
              ))}
            </ul>
          ) : null}
        </section>
      </FormBlock>
    </>
  );
}

/** White 18 px card with the 44 px role square; outside the window a Quiet Lilac clock square. */
function LastMealCard({ type, startedAt, now }: { type: MealType | null; startedAt: string; now: Date }) {
  return (
    <div data-slot="last-meal" className="flex w-full min-w-0 items-center gap-3.5 rounded-card bg-surface p-3.5">
      <span
        aria-hidden
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-icon-square",
          type ? [ROLE_CLASS[type].fill, ROLE_CLASS[type].ink] : "bg-quiet-lilac text-navy",
        )}
      >
        <Pictogram name={type ? ROLE_PICTOGRAM[type] : "clock"} size={24} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-title text-ink tabular-nums">{lastMealTitle(startedAt, now)}</p>
        <p className="truncate text-body-sm text-ink-sub tabular-nums">{lastMealSubline(type, startedAt, now)}</p>
      </div>
    </div>
  );
}

/** A 56 px white catalog row: name and first date left, the "Ny" badge and the count right. */
function FoodRow({ food, isNew, now }: { food: Food; isNew: boolean; now: Date }) {
  return (
    <li data-slot="food-row" className="flex h-14 w-full min-w-0 items-center gap-2 rounded-field bg-surface px-3.5">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-title text-ink">{food.name}</p>
        <p className="truncate text-caption text-ink-sub tabular-nums">Første gang {formatShortDate(food.first_logged_at, now)}</p>
      </div>
      {isNew ? (
        <span className={cn("shrink-0 rounded-pill px-2 py-0.5 text-caption font-semibold", solids.fill, solids.ink)}>Ny</span>
      ) : null}
      <span className="shrink-0 text-label text-ink tabular-nums">{timesLabel(food.times_logged)}</span>
    </li>
  );
}

/** Empty slot: dashed Control Edge, 22 px radius, the solids spoon square. */
function EmptyCatalog() {
  return (
    <div
      data-slot="empty-catalog"
      className="flex w-full min-w-0 items-start gap-3.5 rounded-card-lg border-[1.5px] border-dashed border-control-edge p-4"
    >
      <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center rounded-icon-square", solids.fill, solids.ink)}>
        <Pictogram name="spoon" size={24} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-title text-ink">Matkatalogen er tom.</p>
        <p className="text-body-sm text-ink-sub">
          Hver ny matvare du logger under fast føde havner her, med datoen den ble smakt første gang.
        </p>
      </div>
    </div>
  );
}
