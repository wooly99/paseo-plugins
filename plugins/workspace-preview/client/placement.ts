import type { View } from "react-native";

export const compactHeight = 44;
export const fieldGap = 8;

type Field = {
  readonly nextElementSibling?: Field | null;
  readonly offsetTop: number;
  readonly offsetHeight: number;
  readonly childElementCount: number;
};

// On phones Paseo puts the launch picker after plugin items, then reserves
// space for missing fields. An existing worktree uses that space itself.
export function compactOffset(view: View | null) {
  const button = view as unknown as Field | null;
  const space = button?.nextElementSibling?.nextElementSibling;
  if (!button || !space || space.childElementCount !== 0 || space.offsetHeight < compactHeight) {
    return null;
  }
  return space.offsetTop - button.offsetTop + (space.offsetHeight - compactHeight) / 2;
}
