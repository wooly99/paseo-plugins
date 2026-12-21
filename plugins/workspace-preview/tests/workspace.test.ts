import { test } from "node:test";
import assert from "node:assert/strict";
import type { PluginWorkspaceLayout } from "@getpaseo/plugin/client";
import { createDraftRequest, createOnce, nativeDraftUrl, showExplorer } from "../client/workspace";

test("only the freshly created workspace on the selected host opens a draft, once", () => {
  const draft = createDraftRequest();
  assert.equal(draft.take("local", "a"), false);
  draft.request("local", "a");
  assert.equal(draft.take("remote", "a"), false);
  assert.equal(draft.take("local", "b"), false);
  assert.equal(draft.take("local", "a"), true);
  assert.equal(draft.take("local", "a"), false);
});

test("a newer creation replaces a pending draft request", () => {
  const draft = createDraftRequest();
  draft.request("local", "a");
  draft.request("remote", "b");
  assert.equal(draft.take("local", "a"), false);
  assert.equal(draft.take("remote", "b"), true);
});

test("the native link targets a blank draft and encodes route segments", () => {
  assert.equal(nativeDraftUrl("srv_1", "wks_2"), "paseo://h/srv_1/workspace/wks_2?open=draft%3Anew");
  assert.equal(nativeDraftUrl("a/b", "c?d"), "paseo://h/a%2Fb/workspace/c%3Fd?open=draft%3Anew");
});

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

test("Explorer setup leaves the main New Tab available for the Agent launcher", () => {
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
