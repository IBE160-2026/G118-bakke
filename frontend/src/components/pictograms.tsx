import type { SVGProps } from "react";

// Line pictograms ported from the Dagsrytme generator
// (.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/dagsrytme/_generator.py, ICONS).
// 24 px grid, round caps and joins, never filled. They draw in currentColor, so a role
// glyph takes its role ink from the parent's text colour.
export const PICTOGRAM_PATHS = {
  moon: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z",
  sun: "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  breast: "M12 3c3 4 6 7.3 6 11a6 6 0 0 1-12 0c0-3.7 3-7 6-11z",
  bottle: "M10 2.5h4v3h-4z M8.5 7.5h7l-.8 2v9.5a2 2 0 0 1-2 2h-1.4a2 2 0 0 1-2-2V9.5z M9.7 13h4.6",
  spoon: "M12 13.5v8 M12 13.5c-2.6 0-4.2-2.3-4.2-5.2S9.4 3 12 3s4.2 2.4 4.2 5.3-1.6 5.2-4.2 5.2z",
  // Bleie (Story 7.3, not in the generator): a diaper seen from the front, the waistband
  // with its two fastening tabs on top and the leg openings curving into the crotch.
  diaper: "M4 5h16a1 1 0 0 1 1 1v4c-2.6 0-4.3 1.7-4.8 4.2-.6 3.2-2.3 5.3-4.2 5.3s-3.6-2.1-4.2-5.3C7.3 11.7 5.6 10 3 10V6a1 1 0 0 1 1-1z M7 5v4.5 M17 5v4.5",
  pen: "M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4",
  mic: "M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z M6 11a6 6 0 0 0 12 0 M12 17v4",
  plus: "M12 5v14 M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  x: "M6 6l12 12 M18 6L6 18",
  trash: "M4.5 7h15 M9.5 7V4.5h5V7 M6.5 7l1 13h9l1-13",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.5V12l3 2",
  retry: "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4",
  alert: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.5v5.5 M12 16.5v.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5.5 M12 7.5v.01",
  back: "M15 5l-7 7 7 7",
  chevron: "M9 6l6 6-6 6",
  // Tab icons: Oversikt and Profil have their own glyphs; Søvn, Mat and Bleie reuse moon,
  // spoon and diaper.
  overview: "M4 6h16 M4 12h16 M4 18h10",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5",
} as const;

export type PictogramName = keyof typeof PICTOGRAM_PATHS;

export type PictogramProps = Omit<SVGProps<SVGSVGElement>, "fill" | "stroke" | "strokeWidth"> & {
  name: PictogramName;
  /** Rendered size in px (24 by default). */
  size?: number;
  /** Visual stroke in px, kept constant at any size (2 by default, as in the generator). */
  strokeWidth?: number;
  /** Accessible name. Without it the pictogram is decorative and hidden from assistive tech. */
  title?: string;
};

export function Pictogram({ name, size = 24, strokeWidth = 2, title, ...props }: PictogramProps) {
  const labelled = Boolean(title || props["aria-label"] || props["aria-labelledby"]);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={(strokeWidth * 24) / size}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      data-pictogram={name}
      {...(labelled ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      <path d={PICTOGRAM_PATHS[name]} />
    </svg>
  );
}
