"use client";

import { useId, type ComponentProps } from "react";
import { Pictogram } from "@/components/pictograms";
import { cn } from "@/lib/utils";
import { DangerButton, SecondaryButton } from "./button";
import { ROLE_CLASS, type Role } from "./roles";

type DeleteControlProps = Omit<ComponentProps<"button">, "children" | "aria-label"> & {
  /** Required: says what is deleted, e.g. "Slett søvn kl. 09:30". */
  "aria-label": string;
} & (
    | { variant: "on-role"; role: Role }
    | { variant: "on-surface"; role?: never }
  );

/**
 * A visible 44 px round delete target with a 22 px trash (1.8 px stroke). On a role row it
 * is white at 55% with the trash in role ink; on a white card it is Quiet Lilac with the
 * trash in Dusk Violet. The row places it 6 px from its right edge.
 */
export function DeleteControl({ variant, role, className, type, ...props }: DeleteControlProps) {
  const tone =
    variant === "on-role"
      ? cn("bg-surface/55 active:bg-surface/80", ROLE_CLASS[role].ink)
      : "bg-quiet-lilac text-ink-sub active:bg-line";
  return (
    <button
      type={type ?? "button"}
      data-slot="delete-control"
      data-variant={variant}
      className={cn(
        "inline-flex size-(--button-delete-on-role-size) shrink-0 items-center justify-center rounded-pill transition-colors",
        tone,
        className,
      )}
      {...props}
    >
      <Pictogram name="trash" size={22} strokeWidth={1.8} />
    </button>
  );
}

export type DeleteConfirmProps = {
  /** "Slette {rolle} kl. {tt:mm}?" */
  title: string;
  detail?: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** While the delete request runs. */
  pending?: boolean;
  className?: string;
};

/**
 * The row turned into an inline confirmation: white, Error Rose Edge, "Avbryt" and "Slett".
 * The trash control that opened it is gone, so focus moves to "Avbryt" (the safe choice)
 * and Escape cancels. Returning focus after cancel is the row's job.
 */
export function DeleteConfirm({
  title,
  detail = "Kan ikke angres.",
  onCancel,
  onConfirm,
  pending = false,
  className,
}: DeleteConfirmProps) {
  const detailId = useId();
  return (
    <div
      role="group"
      aria-label={title}
      aria-describedby={detailId}
      aria-busy={pending || undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) {
          event.stopPropagation();
          onCancel();
        }
      }}
      className={cn(
        "flex min-h-14 w-full items-center gap-2 rounded-card border-[1.5px] border-error-line bg-surface py-1.5 pr-1.5 pl-3.5",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold text-ink">{title}</p>
        <p id={detailId} className="truncate text-caption text-ink-sub">
          {detail}
        </p>
      </div>
      {/* autoFocus: the trash control unmounted, so focus must not fall to <body>. */}
      <SecondaryButton size="small" className="w-auto px-4" onClick={onCancel} disabled={pending} autoFocus>
        Avbryt
      </SecondaryButton>
      <DangerButton className="px-4" onClick={onConfirm} disabled={pending}>
        Slett
      </DangerButton>
    </div>
  );
}
