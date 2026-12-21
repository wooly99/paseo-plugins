import { Platform, type View } from "react-native";
import { workspacePath } from "./workspace";

type Anchor = { closest?(selector: string): { querySelector(selector: string): unknown } | null };

// Paseo 0.22 reports an existing worktree as "local" without its path. Check only
// this form at press time, so a worktree selection cannot silently open the root.
export function hasWorktreePicker(anchor: View | null) {
  if (Platform.OS !== "web") return false;
  const row = (anchor as Anchor | null)?.closest?.('[data-testid="new-workspace-ref-picker-row"]');
  return !!row?.querySelector('[data-testid="new-workspace-worktree-picker-trigger"]');
}

type Page = {
  location: { pathname: string };
  querySelector(selector: string): { getClientRects(): { length: number }; click(): void } | null;
  addEventListener(event: string, listener: () => void, capture: boolean): void;
  removeEventListener(event: string, listener: () => void, capture: boolean): void;
};

// The plugin layout API cannot open a draft. Use the native Agent launcher
// once, after the new workspace has mounted, and yield to any user input.
export function openAgentDraft(anchor: View | null, hostId: string, workspaceId: string) {
  if (Platform.OS !== "web") return;
  const page = (anchor as { ownerDocument?: Page } | null)?.ownerDocument;
  if (!page || !/^[\w-]+$/.test(hostId) || !/^[\w-]+$/.test(workspaceId)) return;
  const path = workspacePath(hostId, workspaceId);
  const selector =
    `[data-testid="workspace-deck-entry-${hostId}:${workspaceId}"] ` +
    '[data-testid="workspace-new-tab-agent"]';
  const deadline = Date.now() + 5000;
  let arrived = false;
  const timer = setInterval(() => {
    if (Date.now() >= deadline) return stop();
    if (page.location.pathname !== path) {
      if (arrived) stop();
      return;
    }
    arrived = true;
    const button = page.querySelector(selector);
    if (!button?.getClientRects().length) return;
    stop();
    button.click();
  }, 50);
  function stop() {
    clearInterval(timer);
    page?.removeEventListener("pointerdown", stop, true);
    page?.removeEventListener("keydown", stop, true);
  }
  page.addEventListener("pointerdown", stop, true);
  page.addEventListener("keydown", stop, true);
  return stop;
}
