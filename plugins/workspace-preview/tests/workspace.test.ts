import { test } from "node:test";
import assert from "node:assert/strict";
import type { PluginWorkspaceLayout } from "@getpaseo/plugin/client";
import { createOnce, showExplorer } from "../client/workspace";

test("idle until pressed, no agent or metadata, one creation per deliberate click", async () => {
  let count = 0;
  const opened: string[] = [];
  const press = createOnce(
    {
      async createWorkspace(...args: unknown[]) {
        assert.deepEqual(args, []);
        return { id: "workspace-" + ++count };
      },
    },
    (id) => opened.push(id),
  );
  assert.equal(count, 0);
  await Promise.all([press(), press()]);
  assert.deepEqual(opened, ["workspace-1"]);
  await press();
  assert.deepEqual(opened, ["workspace-1", "workspace-2"]);
});

test("creation errors propagate without navigating or retrying automatically", async () => {
  let attempts = 0;
  const opened: string[] = [];
  const press = createOnce(
    {
      async createWorkspace() {
        if (++attempts === 1) throw new Error("offline");
        return { id: "new" };
      },
    },
    (id) => opened.push(id),
  );
  await assert.rejects(press(), /offline/);
  assert.equal(attempts, 1);
  assert.deepEqual(opened, []);
  await press();
  assert.deepEqual(opened, ["new"]);
});

test("only the built-in Explorer tabs are opened and the main New Tab is left intact", () => {
  const tabs = [
    { id: "main", panelId: "paseo/new_tab" },
    { id: "tree", panelId: "paseo/files" },
  ];
  let shown = false;
  let focused = "";
  const layout = {
    get: () => ({ tabs }),
    open: ({ panelId }: { panelId: string }, options: unknown) => {
      assert.deepEqual(options, { placement: { type: "explorer" }, intent: "background" });
      tabs.push({ id: "changes", panelId });
    },
    explorer: {
      show: () => {
        shown = true;
      },
    },
    focus: (id: string) => {
      focused = id;
    },
  } as unknown as PluginWorkspaceLayout;
  showExplorer(layout);
  showExplorer(layout);
  assert.equal(shown, true);
  assert.equal(focused, "changes");
  assert.deepEqual(
    tabs.map((t) => t.panelId),
    ["paseo/new_tab", "paseo/files", "paseo/changes"],
  );
});
