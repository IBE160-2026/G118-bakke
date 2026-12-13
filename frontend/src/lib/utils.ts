import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge the DESIGN.md scale, so `text-title` (a size) and `text-navy`
// (a colour) are not treated as the same utility and silently dropped.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "display", "wordmark", "headline", "title-lg", "title", "tile-time",
        "body", "body-sm", "label", "caption", "caption-sm",
      ],
      radius: ["mini", "amount", "icon-square", "field", "tile", "card", "card-lg", "pill"],
      spacing: ["row-gap", "tile-gap", "stack", "gutter", "inset"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
