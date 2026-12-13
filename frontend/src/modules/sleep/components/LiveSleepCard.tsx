import { Pictogram } from "@/components/pictograms";
import { ROLE_CLASS } from "@/components/ui/roles";
import { cn } from "@/lib/utils";
import { elapsedMinutes, formatClock, formatDuration } from "@/lib/time";

const sleep = ROLE_CLASS.sleep;

/**
 * The running sleep (screen 05): the sleep role fill with a 2 px dashed edge in the sleep role ink (dashed only
 * for the live sleep), 22 px radius, moon + "Sover nå", the duration in Display (its only
 * use) floored to whole minutes, and "Startet kl. {tt:mm}".
 */
export function LiveSleepCard({ startedAt, now }: { startedAt: string; now: Date }) {
  return (
    <section
      aria-label="Sover nå"
      data-slot="live-sleep-card"
      className={cn(
        "flex min-h-40 w-full min-w-0 flex-col rounded-card-lg border-2 border-dashed px-5 pt-4 pb-5",
        sleep.fill,
        sleep.ink,
        sleep.edge,
      )}
    >
      <div className="flex items-center gap-2.5">
        <Pictogram name="moon" size={28} strokeWidth={2.2} className="shrink-0" />
        <p className="text-[16px] font-semibold">Sover nå</p>
      </div>
      <p data-testid="live-duration" className="mt-5 text-display leading-[1.1] tabular-nums [overflow-wrap:anywhere]">
        {formatDuration(elapsedMinutes(startedAt, now))}
      </p>
      <p className="mt-2 text-[14px] tabular-nums">Startet kl. {formatClock(startedAt)}</p>
    </section>
  );
}
