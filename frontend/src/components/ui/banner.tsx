import type { ReactNode } from "react";
import { Pictogram } from "@/components/pictograms";
import { cn } from "@/lib/utils";

export type BannerProps = {
  kind: "error" | "info";
  title: string;
  /** Lines saying what is kept and what to do next. Without lines the banner is the compact one-line form. */
  lines?: readonly string[];
  /** Optional action below the lines (e.g. a "Prøv igjen" button). */
  children?: ReactNode;
  className?: string;
};

const KIND = {
  error: {
    box: "border-error-line bg-(color:--banner-error-background-color) text-(color:--banner-error-text-color)",
    icon: "alert",
    live: "alert",
  },
  info: {
    box: "border-control-edge bg-(color:--banner-info-background-color) text-(color:--banner-info-text-color)",
    icon: "info",
    live: "status",
  },
} as const;

/** 18 px radius, 1.5 px edge, 24 px alert/info pictogram, 15/600 title, 13 px lines (UX-DR10). */
export function Banner({ kind, title, lines = [], children, className }: BannerProps) {
  const k = KIND[kind];
  const compact = lines.length === 0 && !children;
  return (
    <div
      role={k.live}
      data-kind={kind}
      data-compact={compact || undefined}
      className={cn(
        "flex w-full gap-2.5 rounded-(--banner-error-rounded) border-[1.5px] px-4",
        compact ? "items-center py-2.5" : "items-start py-4",
        k.box,
        className,
      )}
    >
      <Pictogram name={k.icon} size={24} className="shrink-0" />
      <div className={cn("flex min-w-0 flex-col", !compact && "gap-1")}>
        <p className="text-title">{title}</p>
        {lines.map((line, i) => (
          <p key={i} className="text-body-sm">
            {line}
          </p>
        ))}
        {children ? <div className="mt-2">{children}</div> : null}
      </div>
    </div>
  );
}
