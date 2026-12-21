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

type AgentButton = { getClientRects(): { length: number }; click(): void };

type Page = {
  location: { pathname: string };
  querySelectorAll(selector: string): Iterable<AgentButton>;
  addEventListener(event: string, listener: () => void, capture: boolean): void;
  removeEventListener(event: string, listener: () => void, capture: boolean): void;
};

// The plugin layout API cannot open a draft. Use the native Agent launcher
// once, after the new workspace has mounted, and yield to any user input.
export function openAgentDraft(anchor: View | null, hostId: string, workspaceId: string, takeDraft: () => boolean) {
  if (Platform.OS !== "web") return;
  const page = (anchor as { ownerDocument?: Page } | null)?.ownerDocument;
  if (!page || !/^[\w-]+$/.test(hostId) || !/^[\w-]+$/.test(workspaceId)) return;
  const path = workspacePath(hostId, workspaceId);
  const selector =
    `[data-testid="workspace-deck-entry-${hostId}:${workspaceId}"] ` +
    '[data-testid="workspace-new-tab-agent"]';
  const deadline = Date.now() + 5000;
  let arrived = false;
  // Activate the launcher before the browser paints the New Tab menu.
  const scan = () => {
    if (Date.now() >= deadline) return stop();
    frame = requestAnimationFrame(scan);
    if (page.location.pathname !== path) {
      if (arrived) stop();
      return;
    }
    arrived = true;
    // Previous screens can retain hidden copies of this same workspace.
    for (const button of page.querySelectorAll(selector)) {
      if (!button.getClientRects().length) continue;
      stop();
      // A failed navigation must leave the draft request available for retry.
      if (takeDraft()) button.click();
      break;
    }
  };
  let frame = requestAnimationFrame(scan);
  function stop() {
    cancelAnimationFrame(frame);
    page?.removeEventListener("pointerdown", stop, true);
    page?.removeEventListener("keydown", stop, true);
  }
  page.addEventListener("pointerdown", stop, true);
  page.addEventListener("keydown", stop, true);
  return stop;
}
