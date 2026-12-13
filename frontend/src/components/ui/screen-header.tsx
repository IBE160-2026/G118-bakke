import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BackButton } from "./button";

export type ScreenHeaderProps = {
  title: string;
  subline?: ReactNode;
  /** Shows the 44 px back circle linking to this href. */
  back?: string;
  /** Shows the same back circle as a button for an in-page step (instead of `back`). */
  onBack?: () => void;
  /** Right slot, e.g. the 44 px avatar. */
  right?: ReactNode;
  className?: string;
};

/**
 * Screen header (UX-DR4): Headline 24/600 title with a 14/400 Dusk Violet subline, text at
 * the 24 px inset. The back circle sits 12 px from the edge and moves the title to 68 px.
 * The designed 88 px baseline includes the phone status bar, so on the web the header
 * starts at the top inset.
 */
export function ScreenHeader({ title, subline, back, onBack, right, className }: ScreenHeaderProps) {
  const hasBack = Boolean(back || onBack);
  return (
    <header className={cn("flex w-full items-start gap-3 px-inset pt-6 pb-4", hasBack && "pl-3", className)}>
      {onBack ? <BackButton onClick={onBack} /> : back ? <BackButton href={back} /> : null}
      <div className={cn("flex min-w-0 flex-1 flex-col gap-1", hasBack && "pt-1.5")}>
        <h1 className="text-headline leading-[1.25] text-ink [overflow-wrap:anywhere]">{title}</h1>
        {subline ? <p className="text-[14px] text-ink-sub">{subline}</p> : null}
      </div>
      {right ? <div className="-mr-1 shrink-0">{right}</div> : null}
    </header>
  );
}
