"use client";

import Link from "next/link";
import { useId } from "react";
import { Pictogram } from "@/components/pictograms";
import { Banner } from "@/components/ui/banner";
import { Button, SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ROLE_CLASS, ROLE_PICTOGRAM } from "@/components/ui/roles";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { DIAPER_NEW_PATH } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { dayKey, formatAgo, formatClock, formatDayHeading, formatShortDate, localToday } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useOverview } from "@/modules/overview/hooks";
import type { Diaper, DiaperKind } from "../api";
import { daySummary, DIAPER_MESSAGES, kindLabel } from "../messages";

const diaper = ROLE_CLASS.diaper;

/** The kind of the last diaper: the last overview diaper changed at `changedAt`, or null outside the window. */
export function lastDiaperKind(diapers: readonly Diaper[], changedAt: string): DiaperKind | null {
  const at = new Date(changedAt).getTime();
  const same = diapers.filter((d) => new Date(d.changed_at).getTime() === at);
  return same.length > 0 ? same[same.length - 1].kind : null;
}

/** "Siste bleie kl. 09:30", or "Siste bleie 11. des kl. 09:30" when it was not today. */
export function lastDiaperTitle(changedAt: string, now: Date): string {
  const clock = formatClock(changedAt);
  if (dayKey(changedAt) === localToday(now)) return `Siste bleie kl. ${clock}`;
  return `Siste bleie ${formatShortDate(changedAt, now)} kl. ${clock}`;
}

/** "Skitten · 2 t 5 min siden", or "{varighet} siden" without a kind. */
export function lastDiaperSubline(kind: DiaperKind | null, changedAt: string, now: Date): string {
  const ago = `${formatAgo(changedAt, now)} siden`;
  return kind ? `${kindLabel(kind)} · ${ago}` : ago;
}

/**
 * The Bleie tab (Story 7.4): "Nytt bleieskift", the last diaper and today's count with its
 * kinds, all from the shared overview read. With no diaper logged at all: the dashed empty
 * card. The primary always works; a failed read shows its banner above whatever is cached.
 */
export function DiapersScreen() {
  const now = useNow(60_000);
  const overview = useOverview();
  const { data, localDate } = overview;
  // A failed read worth a banner: anything but 401 (apiFetch already sends the user to login).
  const failed = overview.isError && !(overview.error instanceof ApiError && overview.error.status === 401);
  const last = data?.last_diaper_changed_at ?? null;
  const today = data ? data.diapers.filter((d) => dayKey(d.changed_at) === localDate) : [];

  return (
    <>
      <ScreenHeader title={DIAPER_MESSAGES.tab} subline={formatDayHeading(now)} />
      <FormBlock>
        <Button variant="primary" asChild>
          <Link href={DIAPER_NEW_PATH}>
            <Pictogram name="plus" size={24} />
            <span className="truncate">{DIAPER_MESSAGES.newDiaper}</span>
          </Link>
        </Button>
        {failed ? (
          <Banner
            kind="error"
            title={DIAPER_MESSAGES.loadFailed}
            lines={[errorMessage(overview.error instanceof ApiError ? overview.error.code : "network_error")]}
          >
            <SecondaryButton type="button" size="small" icon="retry" onClick={() => void overview.refetch()}>
              Prøv igjen
            </SecondaryButton>
          </Banner>
        ) : null}
        {data && last ? (
          <>
            <LastDiaperCard kind={lastDiaperKind(data.diapers, last)} changedAt={last} now={now} />
            <TodayCount text={today.length > 0 ? daySummary(today) : DIAPER_MESSAGES.noneToday} />
          </>
        ) : null}
        {data && !last ? <EmptyDiapers /> : null}
      </FormBlock>
    </>
  );
}

/** White 18 px card with the 44 px Lemon square (as the Mat tab's last meal). */
function LastDiaperCard({ kind, changedAt, now }: { kind: DiaperKind | null; changedAt: string; now: Date }) {
  return (
    <div data-slot="last-diaper" className="flex w-full min-w-0 items-center gap-3.5 rounded-card bg-surface p-3.5">
      <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center rounded-icon-square", diaper.fill, diaper.ink)}>
        <Pictogram name={ROLE_PICTOGRAM.diaper} size={24} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-title text-ink tabular-nums">{lastDiaperTitle(changedAt, now)}</p>
        <p className="truncate text-body-sm text-ink-sub tabular-nums">{lastDiaperSubline(kind, changedAt, now)}</p>
      </div>
    </div>
  );
}

/** "I dag" and today's count with its kinds. */
function TodayCount({ text }: { text: string }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} data-slot="diapers-today" className="mt-3 flex min-w-0 flex-col gap-0.5">
      <h2 id={headingId} className="text-title-lg text-ink">
        {DIAPER_MESSAGES.today}
      </h2>
      <p className="text-body-sm text-ink-sub tabular-nums">{text}</p>
    </section>
  );
}

/** Empty slot: dashed Control Edge, 22 px radius, the Lemon diaper square. */
function EmptyDiapers() {
  return (
    <div
      data-slot="empty-diapers"
      className="flex w-full min-w-0 items-start gap-3.5 rounded-card-lg border-[1.5px] border-dashed border-control-edge p-4"
    >
      <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center rounded-icon-square", diaper.fill, diaper.ink)}>
        <Pictogram name="diaper" size={24} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-title text-ink">{DIAPER_MESSAGES.emptyTitle}</p>
        <p className="text-body-sm text-ink-sub">{DIAPER_MESSAGES.emptyText}</p>
      </div>
    </div>
  );
}
