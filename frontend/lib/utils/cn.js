import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Custom utilities from app/globals.css that tailwind-merge must classify correctly.
// Without this, `bg-grid` is read as a background *color* and `cn("bg-muted bg-grid")`
// silently drops `bg-muted`.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "bg-image": ["bg-grid"],
    },
  },
});

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
