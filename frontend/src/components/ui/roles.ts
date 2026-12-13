import type { PictogramName } from "@/components/pictograms";

// The five entry roles: the four API enum names plus `diaper`, the Bleie role of Epic 7.
// Roles Only Rule: role fills and inks are used through this map and nowhere else;
// navigation, avatar, badges and info surfaces use Quiet Lilac with navy.
export type Role = "sleep" | "breastfeeding" | "bottle" | "solids" | "diaper";

export const ROLES: readonly Role[] = ["sleep", "breastfeeding", "bottle", "solids", "diaper"];

export const ROLE_NAME: Record<Role, string> = {
  sleep: "Søvn",
  breastfeeding: "Amming",
  bottle: "Flaske",
  solids: "Fast føde",
  diaper: "Bleie",
};

export const ROLE_PICTOGRAM: Record<Role, PictogramName> = {
  sleep: "moon",
  breastfeeding: "breast",
  bottle: "bottle",
  solids: "spoon",
  diaper: "diaper",
};

// Literal class strings so Tailwind can see them.
type RoleClasses = {
  fill: string;
  ink: string;
  edge: string;
  outline: string;
  focusOutline: string;
  /** Placeholder text in role ink (the "?" of a missing draft amount). */
  placeholder: string;
};

export const ROLE_CLASS: Record<Role, RoleClasses> = {
  sleep: {
    fill: "bg-sleep-fill",
    ink: "text-sleep-ink",
    edge: "border-sleep-ink",
    outline: "outline-sleep-ink",
    focusOutline: "focus:outline-sleep-ink",
    placeholder: "placeholder:text-sleep-ink",
  },
  breastfeeding: {
    fill: "bg-breast-fill",
    ink: "text-breast-ink",
    edge: "border-breast-ink",
    outline: "outline-breast-ink",
    focusOutline: "focus:outline-breast-ink",
    placeholder: "placeholder:text-breast-ink",
  },
  bottle: {
    fill: "bg-bottle-fill",
    ink: "text-bottle-ink",
    edge: "border-bottle-ink",
    outline: "outline-bottle-ink",
    focusOutline: "focus:outline-bottle-ink",
    placeholder: "placeholder:text-bottle-ink",
  },
  solids: {
    fill: "bg-solids-fill",
    ink: "text-solids-ink",
    edge: "border-solids-ink",
    outline: "outline-solids-ink",
    focusOutline: "focus:outline-solids-ink",
    placeholder: "placeholder:text-solids-ink",
  },
  diaper: {
    fill: "bg-diaper-fill",
    ink: "text-diaper-ink",
    edge: "border-diaper-ink",
    outline: "outline-diaper-ink",
    focusOutline: "focus:outline-diaper-ink",
    placeholder: "placeholder:text-diaper-ink",
  },
};
