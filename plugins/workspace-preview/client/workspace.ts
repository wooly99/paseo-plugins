import type { PluginWorkspaceLayout } from "@getpaseo/plugin/client";

export const screenId = "open-workspace";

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
