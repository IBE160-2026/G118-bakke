"use client";

import Link from "next/link";
import { useState } from "react";
import { Pictogram } from "@/components/pictograms";
import { Avatar } from "@/components/ui/avatar";
import { Banner } from "@/components/ui/banner";
import { Button, SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { SLEEP_PATH } from "@/lib/routes";
import { useNow } from "@/lib/use-now";
import { StartSleepButton } from "@/modules/sleep/components/StartSleepButton";
import { useOverview } from "../hooks";
import { boardHeader, todayEntries } from "../today";
import { weekRows } from "../week";
import { AddRow } from "./AddRow";
import { DayBand } from "./DayBand";
import { WeekSection } from "./WeekSection";

export const BOARD_MESSAGES = {
  loadFailed: "Fikk ikke hentet dagens hendelser",
  retry: "Prøv igjen",
  /** The load retry's accessible name: holds the visible "Prøv igjen", and differs from a failed start's retry. */
  retryLoad: "Prøv igjen å hente dagens hendelser",
} as const;

/**
 * The top of the Oversikt board (screens 02, 02-360, 03): the status header, the white day
 * band "I dag" with today's tiles, the one navy primary ("{navn} våknet" or "Start søvn") and
 * "Legg til", then "Siste 7 dager" with a week row per earlier day (Story 5.2). The band and
 * the week rows span the 640 px column; the primary and the add row stay in the 480 px form
 * block (UX-GAP3). If the overview fails to load, the band gives way to an error banner, the
 * week is not shown, and "Start søvn" and the add row still work.
 */
export function OverviewScreen() {
  const { data, child, localDate, week, isError, error, refetch } = useOverview();
  const now = useNow(60_000);
  // A rejected start (e.g. a sleep started on another device meanwhile); cleared by the next tap.
  const [notice, setNotice] = useState<string | null>(null);

  const name = child?.name;
  const header = boardHeader(name ?? "Oversikt", name ? data : undefined, now);
  // A failed background refetch keeps the last answer on screen; 401 is the session guard's.
  const loadFailed = !data && isError && !(error instanceof ApiError && error.status === 401);
  const open = data?.open_sleep ?? null;

  return (
    <>
      <ScreenHeader title={header.title} subline={header.subline} right={<Avatar name={name} />} />
      {loadFailed ? (
        <FormBlock>
          <Banner
            kind="error"
            title={BOARD_MESSAGES.loadFailed}
            lines={[errorMessage(error instanceof ApiError ? error.code : "network_error")]}
          >
            <SecondaryButton
              type="button"
              size="small"
              icon="retry"
              aria-label={BOARD_MESSAGES.retryLoad}
              onClick={() => void refetch()}
            >
              {BOARD_MESSAGES.retry}
            </SecondaryButton>
          </Banner>
        </FormBlock>
      ) : data && child ? (
        <DayBand key={child.id} childId={child.id} entries={todayEntries(data, localDate)} day={localDate} />
      ) : (
        <div aria-hidden="true" className="h-[176px] w-full bg-surface" />
      )}
      <FormBlock className="mt-3">
        {open && name ? (
          <Button variant="primary" asChild>
            <Link href={SLEEP_PATH}>
              <Pictogram name="sun" size={24} />
              <span className="truncate">{name} våknet</span>
            </Link>
          </Button>
        ) : child && (data || loadFailed) ? (
          <>
            {/* Only beside "Start søvn": once the refetch shows the open sleep, the message is moot. */}
            {notice ? <Banner kind="error" title={notice} /> : null}
            <StartSleepButton
              childId={child.id}
              onAction={() => setNotice(null)}
              onFailed={(message) => {
                setNotice(message);
                void refetch();
              }}
            />
          </>
        ) : (
          <div aria-hidden="true" className="h-(--button-primary-height)" />
        )}
        <AddRow />
      </FormBlock>
      {data && child ? <WeekSection rows={weekRows(data, week.days, now)} /> : null}
    </>
  );
}
