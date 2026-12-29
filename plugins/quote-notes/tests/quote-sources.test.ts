import assert from "node:assert/strict";
import { test } from "node:test";
import { readPaneContext } from "../client/host-source-bridge";
import { decodeExternal, encodeExternal } from "../client/external-origin";

test("File panes read the separate target in Paseo 0.23 and the embedded target in older layouts", () => {
  const workspace = { serverId: "host-a", workspaceId: "workspace-one" };
  const tab = { tabId: "file-tab", target: { kind: "file", path: "README.md" } };
  const expected = { ...workspace, ...tab };
  assert.deepEqual(readPaneContext({ workspace, tabId: tab.tabId }, tab.target), expected);
  assert.deepEqual(readPaneContext({ workspace: { ...workspace, key: "host-a:workspace-one" }, host: "main", ...tab }), expected);
  assert.deepEqual(readPaneContext(expected), expected);
  assert.throws(() => readPaneContext(tab), /工作区/);
});

test("文件只携带路径和行号，保留旧草稿定位并原样保存多行代码", () => {
  const workspace = { serverId: "host1", workspaceId: "workspace1", root: "local-root", workspaceKey: "key" };
  const file = { requestedPath: "src/a.ts" };
  const origin = { kind: "file" as const, workspace, file, lineStart: 2, lineEnd: 4 };
  const original = "    one\n    two\n    three";
  const encoded = encodeExternal({ text: original, title: "src/a.ts:2-4", origin }, "paseo://app/");
  assert.doesNotMatch(decodeURIComponent(encoded.url), /local-root|fingerprint|workspaceKey/);
  const expected = { text: original, origin: { ...origin, workspace: { serverId: "host1", workspaceId: "workspace1" } } };
  assert.deepEqual(decodeExternal({ ...encoded, text: encoded.text + "\n\n修改", subtitle: "修改" }), expected);
  const legacy = { v: 1, origin: { ...origin, version: { digest: "a".repeat(64) } }, prefix: "引用来源：src/a.ts:2-4\n\n", suffix: "" };
  assert.deepEqual(decodeExternal({ text: encoded.text, url: "paseo://app/#paseo-annotation=" + encodeURIComponent(JSON.stringify(legacy)) }), expected);
});
