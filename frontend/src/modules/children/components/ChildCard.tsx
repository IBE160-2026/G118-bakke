import { Avatar } from "@/components/ui/avatar";
import { ageLabel } from "@/lib/time";
import { cn } from "@/lib/utils";

export type ChildCardProps = {
  name: string | null | undefined;
  /** "YYYY-MM-DD", or null while no valid date is known. */
  birthDate: string | null;
  /** The device's today, "YYYY-MM-DD". */
  today: string;
  className?: string;
};

/**
 * The child as the app shows it (screens 09, 22, 23): a 64 px initial avatar, the name
 * (20/600) and the age (14/400) on a white 22 px card. Without a name the avatar is the
 * dashed "?" slot and the name reads "Barnet"; without a date the age line is a hint.
 */
export function ChildCard({ name, birthDate, today, className }: ChildCardProps) {
  const trimmed = (name ?? "").trim();
  const age = birthDate ? ageLabel(birthDate, today) : null;
  return (
    <div className={cn("flex min-w-0 items-center gap-4 rounded-card-lg bg-surface p-4", className)} data-slot="child-card">
      <Avatar name={trimmed} size="card" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className={cn("text-[20px] leading-tight font-semibold [overflow-wrap:anywhere]", trimmed ? "text-ink" : "text-ink-sub")}>
          {trimmed || "Barnet"}
        </p>
        <p className="text-[14px] text-ink-sub">{age ?? "Alder vises her"}</p>
      </div>
    </div>
  );
}
