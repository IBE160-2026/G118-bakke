import { cn } from "@/lib/utils";

/** The first character of the trimmed name in upper case, or "?" when there is no name yet. */
export function initialOf(name: string | null | undefined): string {
  const trimmed = (name ?? "").normalize("NFC").trim();
  // First grapheme, so "E\u0301mma" keeps its accent and an emoji is not split.
  const first = new Intl.Segmenter("nb", { granularity: "grapheme" }).segment(trimmed)[Symbol.iterator]().next().value?.segment;
  return first ? first.toLocaleUpperCase("nb") : "?";
}

export type AvatarProps = {
  name: string | null | undefined;
  /** 44 px in headers, 64 px in the profile card. */
  size?: "header" | "card";
  className?: string;
};

/**
 * The child's initial in navy on Quiet Lilac (UX-DR16). Never a role colour. Without a
 * name it is an empty slot: a dashed Control Edge square with "?" (Dashed Means Provisional).
 * Decorative: the name is always written next to it.
 */
export function Avatar({ name, size = "header", className }: AvatarProps) {
  const initial = initialOf(name);
  const empty = !(name ?? "").trim();
  return (
    <span
      aria-hidden="true"
      data-slot="avatar"
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-semibold",
        size === "header"
          ? "size-(--avatar-size) rounded-(--avatar-rounded) text-[18px]"
          : "size-16 rounded-card text-[28px]",
        empty
          ? "border-[1.5px] border-dashed border-control-edge text-ink-sub"
          : "bg-(color:--avatar-background-color) text-(color:--avatar-text-color)",
        className,
      )}
    >
      {initial}
    </span>
  );
}
