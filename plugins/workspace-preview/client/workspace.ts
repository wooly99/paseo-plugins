import type { PluginWorkspaceLayout } from "@getpaseo/plugin/client";

export const screenId = "open-workspace";

export function workspacePath(hostId: string, workspaceId: string) {
  return `/h/${encodeURIComponent(hostId)}/workspace/${encodeURIComponent(workspaceId)}`;
}

export function nativeDraftUrl(hostId: string, workspaceId: string) {
  // Paseo consumes draft:new once and generates a local draft ID.
  return `paseo:/${workspacePath(hostId, workspaceId)}?open=draft%3Anew`;
}

// Screen URLs can be revisited. Only a fresh button press can request a draft.
export function createDraftRequest() {
  let pending: string | undefined;
  return {
    request(hostId: string, workspaceId: string) {
      pending = workspacePath(hostId, workspaceId);
    },
    take(hostId: string, workspaceId: string) {
      if (pending !== workspacePath(hostId, workspaceId)) return false;
      pending = undefined;
      return true;
    },
  };
}

// The project handle is already bound to the chosen host and project directory.
// Calling createWorkspace without an agent leaves the main pane on New Tab.
export function createOnce(
  project: { createWorkspace(): Promise<{ id: string }> },
  open: (id: string) => void,
) {
  let pending: Promise<void> | undefined;
  return () => {
    pending ??= project
      .createWorkspace()
      .then(({ id }) => open(id))
      .finally(() => {
        pending = undefined;
      });
    return pending;
  };
}

export function showExplorer(layout: PluginWorkspaceLayout) {
  for (const panelId of ["paseo/changes", "paseo/files"]) {
    if (!layout.get().tabs.some((tab) => tab.panelId === panelId)) {
      layout.open({ panelId }, { placement: { type: "explorer" }, intent: "background" });
    }
  }
  layout.explorer.show();
  const changes = layout.get().tabs.find((tab) => tab.panelId === "paseo/changes");
  if (changes) layout.focus(changes.id);
}
