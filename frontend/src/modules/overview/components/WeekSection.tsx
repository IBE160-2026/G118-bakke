import Link from "next/link";
import { useId, type CSSProperties } from "react";
import { Pictogram } from "@/components/pictograms";
import { FullWidth } from "@/components/ui/layout";
import { ROLE_CLASS, type Role } from "@/components/ui/roles";
import { cn } from "@/lib/utils";
import { bandCss, dayHref, markTerms, termsCss, weekIsEmpty, type WeekRowData } from "../week";

export const WEEK_COPY = {
  heading: "Siste 7 dager",
  emptyTitle: "Uka fylles opp etter hvert som du logger.",
  emptyText: "Hver dag får sin egen rad på en klokkeakse.",
} as const;

// Week marks (generator `mark`, DESIGN.md): shape carries the role as well as colour, each
// with a role-ink edge. Amming a 10 px circle, flaske a 7×14 tall pill, fast føde a 10 px square,
// bleie a 10 px droplet (a square with one sharp corner turned to point up). Diapers share the
// meal lane with meals (Story 7.5).
const MARK_SHAPE: Record<Exclude<Role, "sleep">, string> = {
  breastfeeding: "size-2.5 rounded-full",
  bottle: "h-3.5 w-[7px] rounded-[3px]",
  solids: "size-2.5 rounded-[1.5px]",
  diaper: "size-2.5 -rotate-45 rounded-[50%_0_50%_50%]",
};

function MarkShape({ role, className, style }: { role: Role; className?: string; style?: CSSProperties }) {
  const shape = role === "sleep" ? "h-2.5 w-[18px] rounded-[3px] border-[1.2px]" : cn(MARK_SHAPE[role], "border-[1.5px]");
  return (
    <span
      data-slot="week-mark"
      data-role={role}
      className={cn("block shrink-0", shape, ROLE_CLASS[role].fill, ROLE_CLASS[role].edge, className)}
      style={style}
    />
  );
}

const LEGEND: ReadonlyArray<[Role, string]> = [
  ["sleep", "søvn"],
  ["breastfeeding", "amming"],
  ["bottle", "flaske"],
  ["solids", "fast føde"],
  ["diaper", "bleie"],
];

/**
 * The legend on its own line under the heading (generator `week_legend`): each mark centred in
 * a slot as wide as it is (18 px for the sleep band, 12 px for the others), the label 4 px after
 * it, 10 px between items from a 400 px viewport and 8 px below it, so all five fit on one line
 * at 360 px with about 12 px to spare (10 px left only 4). Below 360 px it wraps whole items.
 * Decorative: the rows' lanes are too.
 */
function Legend() {
  return (
    <ul aria-hidden="true" data-slot="week-legend" className="mt-px flex flex-wrap gap-x-2 px-inset min-[400px]:gap-x-2.5 text-[11.5px] leading-4 text-ink-sub">
      {LEGEND.map(([role, label]) => (
        <li key={role} className="flex h-4 shrink-0 items-center gap-1 whitespace-nowrap">
          <span className={cn("flex shrink-0 justify-center", role === "sleep" ? "w-[18px]" : "w-3")}>
            <MarkShape role={role} />
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
}

/**
 * One day (DESIGN.md Week Row, generator `week_row`): a white 56 px row with a 16 px radius
 * that opens the day view. The top line holds the day label, the totals and a chevron; under
 * it the meal lane (centred 33 px down) and the sleep lane (an 8 px track 42 px down) share
 * the 06→06 axis, 14 px in from the left and 34 px in from the right.
 */
function WeekRow({ row }: { row: WeekRowData }) {
  const terms = markTerms(row.marks.map((m) => m.at));
  return (
    <Link
      href={dayHref(row.day)}
      data-slot="week-row"
      data-day={row.day}
      className="relative block h-(--week-row-height) overflow-hidden rounded-(--week-row-rounded) bg-surface tabular-nums"
    >
      <span className="absolute top-[7px] right-[34px] left-[14px] flex h-4 items-baseline justify-between gap-2">
        <span className="shrink-0 text-[13px] leading-4 font-semibold text-ink">{row.label}</span>{" "}
        <span className="truncate text-caption leading-4 text-ink-sub">{row.totals}</span>
      </span>
      <Pictogram name="chevron" size={20} className="absolute top-[18px] right-2 text-ink-sub" />
      <span aria-hidden="true" data-slot="week-axis" className="absolute inset-y-0 right-[34px] left-[14px]">
        <span data-slot="week-track" className="absolute inset-x-0 top-[42px] h-2 rounded-[3px] bg-quiet-lilac" />
        {row.bands.map((band) => {
          const css = bandCss(band);
          return (
            <span
              key={band.id}
              data-slot="week-sleep"
              data-live={band.live || undefined}
              className={cn(
                "absolute top-[41px] h-2.5 rounded-[3px] border-[1.2px]",
                ROLE_CLASS.sleep.fill,
                ROLE_CLASS.sleep.edge,
                band.live && "border-dashed",
              )}
              style={css}
            />
          );
        })}
        {row.marks.map((mark, i) => (
          <MarkShape
            key={mark.id}
            role={mark.role}
            className="absolute top-[33px] -translate-x-1/2 -translate-y-1/2"
            style={{ left: termsCss(terms[i]) }}
          />
        ))}
      </span>
    </Link>
  );
}

/**
 * The week with nothing logged yet (generator `s_tom`): a white card with an empty track, with
 * the 22 px radius DESIGN.md gives empty states (the generator draws 18).
 */
function EmptyWeek() {
  return (
    <div data-slot="week-empty" className="mx-gutter mt-2 min-h-[120px] rounded-card-lg bg-surface px-[14px] pt-5 pb-5">
      <div aria-hidden="true" className="mr-5 h-3 rounded-[4px] bg-quiet-lilac" />
      <p className="mt-[23px] text-[14px] leading-5 font-medium text-ink">{WEEK_COPY.emptyTitle}</p>
      <p className="mt-[3px] text-body-sm text-ink-sub">{WEEK_COPY.emptyText}</p>
    </div>
  );
}

/**
 * "Siste 7 dager" (screens 02, 02-360, 03): the heading, the legend on its own line and one
 * week row for each of the 6 days before today, newest first; or the empty card when none of
 * those days has an entry. Full width, so the rows span the 640 px column on a wide viewport
 * while marks, bands and spacing keep their mobile sizes (UX-GAP3).
 */
export function WeekSection({ rows }: { rows: WeekRowData[] }) {
  const headingId = useId();
  const empty = weekIsEmpty(rows);
  return (
    <FullWidth>
      <section aria-labelledby={headingId} data-slot="week" className="mt-[3px] flex flex-col">
        <h2 id={headingId} className="px-inset text-title text-ink">
          {WEEK_COPY.heading}
        </h2>
        {empty ? (
          <EmptyWeek />
        ) : (
          <>
            <Legend />
            <ul className="mt-[5px] flex flex-col gap-1 px-gutter">
              {rows.map((row) => (
                <li key={row.day}>
                  <WeekRow row={row} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </FullWidth>
  );
}
