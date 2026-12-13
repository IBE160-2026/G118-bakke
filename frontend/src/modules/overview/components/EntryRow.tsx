"use client";

import type { Ref } from "react";
import { Pictogram } from "@/components/pictograms";
import { Banner } from "@/components/ui/banner";
import { DeleteConfirm, DeleteControl } from "@/components/ui/delete-control";
import { ROLE_CLASS, ROLE_PICTOGRAM } from "@/components/ui/roles";
import { cn } from "@/lib/utils";
import { DAY_MESSAGES, entryRowText } from "../day";
import type { BoardEntry } from "../today";

/** A failed delete shown under the restored row. */
export type EntryNotice = { title: string; lines?: readonly string[] };

export type EntryRowProps = {
  entry: BoardEntry;
  /** For the live sleep's running duration. */
  now: Date;
  /** The row is the inline delete confirmation. */
  confirming: boolean;
  /** The delete request runs: the confirmation is pending and disabled. */
  deleting: boolean;
  notice?: EntryNotice;
  /** The trash control, so the list can return focus to it. */
  trashRef: Ref<HTMLButtonElement>;
  onTrash: () => void;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * A day-view entry (DESIGN.md Entry Row, generator `s_dag`): a 56 px row in its role fill with
 * a 16 px radius, the 24 px pictogram 14 px in, the time at 14/700 in a 50 px column, role and
 * value at 14/600, the detail at 12/400 under them, all in role ink, and the delete control
 * 6 px from the right edge. The live sleep adds a 2 px dashed role-ink edge; every row has the
 * 2 px edge (transparent unless live) so the content sits at the same place either way. The
 * trash turns the row into the inline confirmation.
 */
export function EntryRow({ entry, now, confirming, deleting, notice, trashRef, onTrash, onCancel, onConfirm }: EntryRowProps) {
  const text = entryRowText(entry, now);
  const slot = { "data-slot": "entry-row", "data-entry-id": entry.id, "data-role": entry.role } as const;
  if (confirming) {
    return (
      <li {...slot}>
        <DeleteConfirm
          title={DAY_MESSAGES.deleteConfirm(entry.role, text.time)}
          detail={DAY_MESSAGES.deleteDetail}
          onCancel={onCancel}
          onConfirm={onConfirm}
          pending={deleting}
        />
      </li>
    );
  }
  const role = ROLE_CLASS[entry.role];
  return (
    <li {...slot} data-live={entry.live || undefined} className="flex min-w-0 flex-col gap-1.5">
      <div
        className={cn(
          "flex h-(--entry-row-height) min-w-0 items-center rounded-(--entry-row-rounded) border-2 pr-1 pl-3 tabular-nums",
          role.fill,
          role.ink,
          entry.live ? ["border-dashed", role.edge] : "border-transparent",
        )}
      >
        <Pictogram name={ROLE_PICTOGRAM[entry.role]} size={24} className="shrink-0" />
        <div className="ml-3 flex min-w-0 flex-1 flex-col">
          <p className="flex min-w-0 text-[14px] leading-[18px]">
            <span className="w-[50px] shrink-0 font-bold">{text.time}</span>
            <span className="truncate font-semibold">{text.title}</span>
          </p>
          {text.detail ? <p className="truncate text-caption leading-4">{text.detail}</p> : null}
        </div>
        <DeleteControl
          variant="on-role"
          role={entry.role}
          aria-label={DAY_MESSAGES.deleteLabel(entry.role, text.time)}
          ref={trashRef}
          onClick={onTrash}
          className="ml-2"
        />
      </div>
      {notice ? <Banner kind="error" title={notice.title} lines={notice.lines} /> : null}
    </li>
  );
}
