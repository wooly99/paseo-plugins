import { Platform, type View } from "react-native";
import { workspacePath } from "./workspace";

type FormElement = {
  parentElement: FormElement | null;
  firstElementChild: FormElement | null;
  nextElementSibling: FormElement | null;
  style: { display: string; flexDirection: string; gap: string; justifyContent: string };
  closest(selector: string): FormElement | null;
  querySelector(selector: string): FormElement | null;
  appendChild(child: FormElement): void;
  ownerDocument: {
    defaultView: {
      MutationObserver: new (callback: () => void) => {
        observe(element: FormElement, options: { childList: boolean }): void;
        disconnect(): void;
      };
    };
  };
};

const pickerRow = '[data-testid="new-workspace-ref-picker-row"]';
const worktree = '[data-testid="new-workspace-worktree-picker-trigger"]';

function buttonTarget(row: FormElement, compact: boolean) {
  if (compact) {
    // The first empty field after the launch picker is reserved for a missing picker.
    const launch = row.querySelector('[data-testid="new-workspace-launch-trigger"]');
    let field = launch;
    while (field && field.parentElement !== row) field = field.parentElement;
    const space = field?.nextElementSibling;
    return space && !space.firstElementChild ? space : null;
  }
  // Search only this form. Paseo can keep previous screens mounted.
  for (let node = row.parentElement; node; node = node.parentElement) {
    const action = node.querySelector('[data-testid="new-workspace-import-session"]');
    if (action) return action.parentElement;
    if (node.querySelector('[data-testid="new-workspace-header"]')) break;
  }
  return null;
}

// Keep the original wrapper in the picker row for worktree checks and return
// the plugin's button to it before React removes the item.
export function placeWebButton(view: View | null, compact: boolean) {
  if (Platform.OS !== "web") return;
  const anchor = view as unknown as FormElement | null;
  const row = anchor?.closest(pickerRow);
  const button = anchor?.firstElementChild;
  if (!anchor || !row || !button) return;

  const arrange = () => {
    const blocked = !!row.querySelector(worktree);
    const target = blocked ? null : buttonTarget(row, compact);
    anchor.style.display = target || blocked ? "none" : "";
    if (!target) return;
    const { flexDirection, gap, justifyContent } = target.style;
    if (compact) {
      target.style.justifyContent = "center";
    } else {
      target.style.flexDirection = "row";
      target.style.gap = "8px";
    }
    target.appendChild(button);
    return () => {
      anchor.appendChild(button);
      Object.assign(target.style, { flexDirection, gap, justifyContent });
    };
  };
  let restore = arrange();
  // Existing worktrees still read as "local" in Paseo 0.22.
  const observer = new anchor.ownerDocument.defaultView.MutationObserver(() => {
    restore?.();
    restore = arrange();
  });
  observer.observe(row, { childList: true });
  return () => {
    observer.disconnect();
    restore?.();
    anchor.style.display = "";
  };
}

// Paseo 0.22 reports an existing worktree as "local" without its path. Check only
// this form at press time, so a worktree selection cannot silently open the root.
export function hasWorktreePicker(anchor: View | null) {
  if (Platform.OS !== "web") return false;
  return !!(anchor as unknown as FormElement | null)?.closest(pickerRow)?.querySelector(worktree);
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
