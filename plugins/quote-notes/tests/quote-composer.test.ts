import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import {
  bindComposer, currentHostId, discoverInstallationOwner, installationOwnerSchema, makeQuote, mutateQuotes, readQuotes, resolveModuleIds, MODULE_SIGNATURES,
  type DraftHost, writeQuoteComment,
} from "../client/host-draft-bridge";
import { installQuoteComposer } from "../client/web";
import { formatQuote } from "../shared/quote";
import { bundle, nativeHost, nativePluginCapabilities } from "./native-host";

import { fixtureOwner, setup, settle } from "./dom";

for (const outcome of ["published", "aborted", "ambiguous"] as const) {
  test(`installed capability identity discovers only its registry installation when ${outcome}`, async () => {
    const { dom } = setup();
    dom.reconfigure({ url: "paseo://app/h/fixture-host/workspace/workspace-one" });
    const paseo = { identity: "original" }, client = nativePluginCapabilities(paseo);
    assert.equal(client.paseo, paseo, "the installed capability must preserve the registry paseo reference");
    const ids = resolveModuleIds(bundle, { registry: ["pluginRegistry", "useInstalledPlugins"] });
    let entries: unknown[] = [{ serverId: "foreign-host", paseo: { ...paseo } }];
    const listeners = new Set<() => void>();
    const pluginRegistry = { getSnapshot: () => entries, subscribe: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); } };
    const originalRequire = Object.getOwnPropertyDescriptor(globalThis, "__r"), originalFetch = globalThis.fetch;
    const lifetime = new AbortController();
    const foreign = dom.window.document.createElement("script"); foreign.src = "paseo://foreign/index.js";
    const shared = dom.window.document.createElement("script"); shared.src = "paseo://app/__common.js";
    const own = dom.window.document.createElement("script"); own.src = "paseo://app/index.js";
    dom.window.document.head.append(foreign, shared, own);
    Reflect.set(globalThis, "__r", (id: number) => { assert.equal(id, ids.registry); return { pluginRegistry }; });
    globalThis.fetch = async (url) => {
      if (String(url) === shared.src) return new Response("r(d[1]).pluginRegistry.subscribe(t)");
      assert.equal(String(url), own.src);
      return new Response(bundle);
    };
    try {
      let settled = false;
      const discovery = discoverInstallationOwner({ client, signal: lifetime.signal });
      void discovery.then(() => { settled = true; }, () => { settled = true; });
      await settle();
      assert.equal(settled, false);
      assert.equal(listeners.size, 1, "contribution startup precedes registry publication");
      if (outcome === "aborted") {
        lifetime.abort();
        await assert.rejects(discovery, /已关闭/);
      } else {
        entries = [{ serverId: "fixture-host", paseo }, ...(outcome === "ambiguous" ? [{ serverId: "second-host", paseo }] : [])];
        for (const listener of listeners) listener();
        if (outcome === "ambiguous") await assert.rejects(discovery, /唯一/);
        else assert.deepEqual(await discovery, fixtureOwner);
      }
      assert.equal(listeners.size, 0);
    } finally {
      lifetime.abort(); globalThis.fetch = originalFetch;
      if (originalRequire) Object.defineProperty(globalThis, "__r", originalRequire); else Reflect.deleteProperty(globalThis, "__r");
      dom.window.close();
    }
  });
}

test("当前真实 bundle 按语义唯一定位模块，不依赖 Metro 数字", async () => {
  const ids = resolveModuleIds(bundle, MODULE_SIGNATURES);
  assert.equal(new Set(Object.values(ids)).size, 5);
  assert.throws(() => resolveModuleIds(bundle + bundle, MODULE_SIGNATURES), /契约不明确/);
  const { host, converter } = await nativeHost();
  assert.equal(host.key("fixture-host", "agent-one"), "agent:fixture-host:agent-one");
  assert.equal(host.hasAgent("fixture-host", "agent-one"), true);
  assert.equal(host.hasAgent("wrong-host", "agent-one"), false);
  const text = formatQuote({ text: "第一行\n<script>不执行</script>\n第三行", code: null });
  const quote = makeQuote(text, "原始引用", "paseo://app/h/fixture-host/workspace/workspace-one");
  host.validateAttachment(quote);
  const converted = z.object({ type: z.string(), mimeType: z.string(), text: z.string(), externalResource: z.object({ provider: z.string(), id: z.string() }) }).parse(converter(quote));
  assert.deepEqual(converted, { type: "text", mimeType: "text/plain", text, externalResource: { provider: "quote-notes", id: quote.item.id } });
});

test("已编辑正文的延迟发布保留新增引用和其他附件", async () => {
  const { host, store, getState, Publication } = await nativeHost();
  const { binding, input, dom } = setup();
  const key = host.key(binding.hostId, binding.agentId);
  const other = { kind: "workspace_file", path: "src/example.ts", selection: { kind: "whole_file" } };
  host.save(key, { text: "旧正文", attachments: [other] });
  const textNotifications: string[] = [];
  let previousText = host.read(key)?.text;
  const unsubscribe = store.subscribe(() => {
    const current = host.read(key)?.text;
    if (current !== previousText) { previousText = current; textNotifications.push(current ?? ""); }
  });
  let publication: (() => void) | null = null;
  const staged = new Publication((text) => { getState().editDraftText({ draftKey: key, text }); }, { schedule(callback) { publication = callback; return () => {}; } });
  input.value = "正在编辑的新正文";
  staged.stage(input.value);
  const quote = makeQuote("> 引用全文", "引用全文", dom.window.location.href);
  assert.equal((await mutateQuotes({ host, binding, change: { kind: "add", attachment: quote } })).kind, "committed");
  assert.equal(input.value, "正在编辑的新正文");
  assert.equal(host.read(key)?.text, "旧正文");
  assert.deepEqual(textNotifications, []);
  assert.equal(typeof publication, "function");
  staged.flush();
  assert.deepEqual(host.read(key), { text: "正在编辑的新正文", attachments: [other, quote] });
  assert.deepEqual(textNotifications, ["正在编辑的新正文"]);
  unsubscribe();
  await host.flush();
  dom.window.close();
});

test("新草稿保留可见正文；按 ID 幂等添加和删除且不恢复已发送附件", async () => {
  const { host, getState } = await nativeHost();
  const { binding, input, dom } = setup();
  const key = host.key(binding.hostId, binding.agentId);
  input.value = "尚未发布的正文";
  const first = makeQuote("> 同一段文字", "同一段文字", dom.window.location.href);
  const second = makeQuote("> 同一段文字", "同一段文字", dom.window.location.href);
  for (const attachment of [first, first, second]) assert.equal((await mutateQuotes({ host, binding, change: { kind: "add", attachment } })).kind, "committed");
  assert.equal(host.read(key)?.text, input.value);
  assert.equal(readQuotes(host.read(key)).length, 2);
  assert.equal((await mutateQuotes({ host, binding, change: { kind: "remove", id: first.item.id } })).kind, "committed");
  assert.deepEqual(readQuotes(host.read(key)).map((entry) => entry.item.id), [second.item.id]);
  getState().clearDraftInput({ draftKey: key, lifecycle: "sent" });
  input.value = "新的正文";
  await mutateQuotes({ host, binding, change: { kind: "add", attachment: first } });
  assert.deepEqual(host.read(key), { text: "新的正文", attachments: [first] });
  await host.flush();
  dom.window.close();
});

test("hydrate 等待中切换 agent 或锁定输入框不写入任何会话", async () => {
  const { host } = await nativeHost();
  for (const changeScope of [true, false]) {
    const { binding, input, dom } = setup();
    let resume: (() => void) | undefined;
    let writes = 0;
    const delayed: DraftHost = { ...host, hydrate: () => new Promise<void>((resolve) => { resume = resolve; }), save: () => { writes += 1; } };
    const pending = mutateQuotes({ host: delayed, binding, change: { kind: "add", attachment: makeQuote("> 引用", "引用", dom.window.location.href) } });
    if (changeScope) dom.window.document.querySelector('[aria-selected="true"]')?.setAttribute("data-testid", "workspace-tab-agent_agent-two");
    else input.readOnly = true;
    resume?.();
    assert.deepEqual(await pending, { kind: "not-written", reason: "输入框已锁定或会话已切换。" });
    assert.equal(writes, 0);
    dom.window.close();
  }
});

test("区分写前失败与持久化未确认，避免重复添加", async () => {
  const { host } = await nativeHost();
  const { binding, dom } = setup();
  const quote = makeQuote("> 引用", "引用", dom.window.location.href);
  const input = { host, binding, change: { kind: "add", attachment: quote } } satisfies Parameters<typeof mutateQuotes>[0];
  const unsupported = await mutateQuotes({ ...input, host: { ...host, validateAttachment() { throw new Error("schema mismatch"); } } });
  assert.deepEqual(unsupported, { kind: "not-written", reason: "schema mismatch" });
  const saveThrows = await mutateQuotes({ ...input, host: { ...host, save(key, value) { host.save(key, value); throw new Error("after write"); } } });
  assert.equal(saveThrows.kind, "uncertain");
  assert.equal(readQuotes(host.read(host.key(binding.hostId, binding.agentId))).length, 1);
  const second = makeQuote("> 另一个引用", "另一个引用", dom.window.location.href);
  const flushThrows = await mutateQuotes({ ...input, change: { kind: "add", attachment: second }, host: { ...host, flush: async () => { throw new Error("disk error"); } } });
  assert.equal(flushThrows.kind, "uncertain");
  assert.equal(readQuotes(host.read(host.key(binding.hostId, binding.agentId))).length, 2);
  await host.flush();
  dom.window.close();
});

test("Paseo 0.22 多条注释共用附件行，隐藏编号并保留其他附件", async () => {
  const { host } = await nativeHost();
  const { binding, wrapper, dom } = setup();
  const entries = ["one", "two"].map((text) => makeQuote(text, text, dom.window.location.href));
  host.save(host.key(binding.hostId, binding.agentId), { text: "", attachments: entries });
  const tray = dom.window.document.createElement("div");
  tray.dataset.testid = "composer-attachment-tray";
  tray.innerHTML = `<div data-testid="attachment-line"><div aria-hidden="true">${entries.map(({ item }) =>
    `<div><button role="button"><span>${item.identifier}</span></button></div>`).join("")}</div></div>`;
  wrapper.prepend(tray);
  const plugin = installQuoteComposer({ owner: fixtureOwner, discover: async () => host, pills: { set() {} } });
  try {
    await settle();
    assert.equal(tray.hasAttribute("data-paseo-quote-hidden"), true);
    const group = tray.firstElementChild!.firstElementChild!;
    for (const chip of group.children) chip.setAttribute("data-testid", "composer-plugin-resource-attachment-pill");
    group.removeAttribute("aria-hidden");
    const file = dom.window.document.createElement("div"); file.textContent = "keep.png"; group.append(file);
    await settle();
    assert.equal(tray.hasAttribute("data-paseo-quote-hidden"), false);
    assert.deepEqual([...group.children].map((chip) => chip.hasAttribute("data-paseo-quote-hidden")), [true, true, false]);
  } finally { plugin.dispose(); await host.flush(); dom.window.close(); }
});

test("host 路由解析只提供 host，agent 必须经 pane 和目录独立确认", () => {
  assert.equal(currentHostId("paseo://app/h/server-a/workspace/workspace-b"), "server-a");
  assert.equal(currentHostId("paseo://app/settings"), null);
  const { dom, input, anchor } = setup();
  assert.equal(bindComposer(input, anchor, "agent-two"), null);
  dom.window.close();
});

test("没有数量按钮时保留原生附件", async () => {
  const { host } = await nativeHost();
  const { binding, wrapper, dom } = setup();
  host.save(host.key(binding.hostId, binding.agentId), { text: "", attachments: [makeQuote("> hello", "hello", dom.window.location.href)] });
  const plugin = installQuoteComposer({ owner: fixtureOwner, discover: async () => host });
  try {
    await settle();
    assert.equal(wrapper.querySelector("[data-paseo-quote-chip]"), null);
    assert.equal(dom.window.document.querySelector("[data-paseo-quote-hidden]"), null);
  } finally { plugin.dispose(); await host.flush(); dom.window.close(); }
});
