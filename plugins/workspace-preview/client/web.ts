import { Platform, type View } from "react-native";

type Anchor = { closest?(selector: string): { querySelector(selector: string): unknown } | null };

// Paseo 0.22 reports an existing worktree as "local" without its path. Check only
// this form at press time, so a worktree selection cannot silently open the root.
export function hasWorktreePicker(anchor: View | null) {
  if (Platform.OS !== "web") return false;
  const row = (anchor as Anchor | null)?.closest?.('[data-testid="new-workspace-ref-picker-row"]');
  return !!row?.querySelector('[data-testid="new-workspace-worktree-picker-trigger"]');
}
