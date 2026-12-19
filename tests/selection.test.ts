import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { installQuoteComposer } from "../client/web";
import { readQuotes, type DraftHost, type StoreBinding } from "../client/host-draft-bridge";
import type { ExternalSelection } from "../client/host-source-bridge";
import { fixtureOwner, setup, settle } from "./dom";
import { nativeHost } from "./native-host";

async function fixture(options: { client?: unknown; control?: (host: DraftHost) => DraftHost } = {}) {
  const { host, resolveKeyboardFocusScope, converter } = await nativeHost();
  const { binding, anchor, input, dom, wrapper } = setup();
  const win = dom.window, doc = win.document;
  const key = host.key(binding.hostId, binding.agentId);
  const other = { kind: "workspace_file", path: "README.md", selection: { kind: "whole_file" } };
  host.save(key, { text: "保留正文", attachments: [other] });
  let fileSelection: (selection: ExternalSelection) => void;
  const plugin = installQuoteComposer({
    owner: fixtureOwner, client: options.client as PluginClientContext,
    discover: async () => options.control?.(host) ?? host,
    discoverSources: async () => ({
      observe(listener) { fileSelection = listener; return () => {}; }, dispose() {}, openFile() {},
    }),
  });
  await settle();
  const rect = new win.DOMRect(120, 118, 180, 20);
  win.Range.prototype.getClientRects = () => Object.assign([rect], { item: () => rect });
  win.Range.prototype.getBoundingClientRect = () => rect;
  const toolbar = () => doc.querySelector("[data-paseo-quote]")!.shadowRoot!;
  const tray = () => wrapper.querySelector("[data-paseo-quote-chip]")!.shadowRoot!;
  const editor = () => doc.querySelector("[data-paseo-quote-editor]");
  const action = (name: string) => editor()!.shadowRoot!.querySelector<HTMLButtonElement>(`[data-action="${name}"]`)!;
  const field = () => editor()!.querySelector("textarea")!;
  const type = (value: string) => { field().value = value; field().dispatchEvent(new win.Event("input", { bubbles: true })); };
  const press = (key: string, options = {}) => field().dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true, ...options }));
  const clickQuote = () => toolbar().querySelector<HTMLButtonElement>('[data-action="quote"]')!.click();
  const select = async (text: string) => {
    anchor.textContent = text;
    const range = doc.createRange(); range.selectNodeContents(anchor);
    win.getSelection()!.removeAllRanges(); win.getSelection()!.addRange(range);
    anchor.dispatchEvent(new win.Event("pointerup", { bubbles: true })); await settle();
    assert.deepEqual(Array.from(toolbar().querySelectorAll("button")).map(button => button.textContent), ["引用"]);
    clickQuote();
  };
  const reply = async (quote: string, comment: string, destination = "save") => {
    await select(quote); type(comment); action(destination).click(); await settle();
    assert.equal(editor(), null);
  };
  const dispose = async () => { plugin.dispose(); await host.flush(); win.close(); };
  const draft = () => host.read(key)!;
  const notes = () => readQuotes(draft());
  const offer = (selection: ExternalSelection) => fileSelection(selection);
  return { host, key, binding, input, anchor, win, doc, tray, editor, field, action, type, press, select, reply,
    notes, draft, dispose, resolveKeyboardFocusScope, converter, other, offer, rect, clickQuote };
}

test("统一回复框只在确认后加入草稿，输入法、取消和点到外部都不会误发", async () => {
  const f = await fixture();
  try {
    await f.select("待引用内容");
    assert.equal(f.action("save").disabled, true);
    assert.equal(f.resolveKeyboardFocusScope({ target: f.field(), commandCenterOpen: false }), "editable");
    f.type("输入法");
    f.field().dispatchEvent(new f.win.CompositionEvent("compositionstart"));
    f.press("Enter", { ctrlKey: true }); f.press("Escape"); f.action("save").click();
    f.field().dispatchEvent(new f.win.CompositionEvent("compositionend"));
    f.press("Enter", { isComposing: true, ctrlKey: true }); f.press("Enter");
    assert.ok(f.editor());
    f.press("Escape");
    assert.equal(f.editor(), null);
    await f.select("另一段内容"); f.type("未提交");
    f.input.dispatchEvent(new f.win.Event("pointerdown", { bubbles: true }));
    assert.equal(f.editor(), null);
    assert.deepEqual(f.draft(), { text: "保留正文", attachments: [f.other] });
    await f.select("最终选文"); f.type("统一处理"); f.press("Enter", { ctrlKey: true }); await settle();
    assert.equal(f.notes()[0].item.text, "> 最终选文\n\n统一处理");
    assert.equal(f.doc.querySelector("[data-paseo-quote-source]"), null);
  } finally { await f.dispose(); }
});

test("卡片一两条展开、第三条折叠；编辑和删除按 ID，不修改正文和其他附件", async () => {
  const f = await fixture();
  try {
    await f.reply("相同原文", "第一条");
    assert.equal(f.tray().querySelector<HTMLElement>(".list")?.hidden, false);
    await f.reply("相同原文", "第二条");
    assert.equal(f.tray().querySelectorAll(".entry").length, 2);
    const second = f.notes()[1];
    const edit = () => f.tray().querySelector<HTMLButtonElement>(".edit")!.click();
    edit(); f.type("临时文字"); f.press("Escape"); assert.equal(f.notes()[0].item.subtitle, "第一条");
    edit(); f.type("改成十分钟\n请同步文档"); f.action("save").click(); await settle();
    assert.equal(f.notes()[0].item.text, "> 相同原文\n\n改成十分钟\n请同步文档");
    assert.deepEqual(f.notes()[1], second);
    await f.reply("第三段", "第三条");
    const chip = f.tray().querySelector<HTMLButtonElement>(".chip")!;
    assert.equal(chip.textContent, "3 条引用");
    assert.equal(chip.getAttribute("aria-expanded"), "false");
    chip.click();
    assert.equal(f.tray().querySelector<HTMLElement>(".list")?.hidden, false);
    f.tray().querySelector<HTMLButtonElement>(".remove")!.click(); await settle();
    assert.equal(f.tray().querySelector<HTMLElement>(".list")?.hidden, false);
    assert.deepEqual(f.notes()[0], second);
    edit(); f.action("delete").click(); await settle();
    assert.equal(f.notes().length, 1);
    assert.equal(f.draft().text, "保留正文"); assert.deepEqual(f.draft().attachments[0], f.other);
  } finally { await f.dispose(); }
});

test("窄窗没有标签栏时按当前窗格接收，切换标签后旧回复不能写入", async () => {
  let agentId = "agent-one";
  const f = await fixture({ client: { workspaceLayout: () => ({ get: () => ({
    tabs: [{ panelId: "paseo/agent", id: "active", params: { agentId } }],
    panes: [{ id: "one", activeTabId: "active" }],
  }) }), paseo: { agents: { ref: () => ({}) } } } });
  try {
    f.doc.querySelector('[aria-selected="true"]')!.remove();
    await f.reply("窄窗选区", "写入当前草稿");
    await f.select("准备切换对话");
    f.type("不要写到另一条对话中");
    agentId = "agent-two";
    f.action("save").click(); await settle();
    assert.equal(f.notes().length, 1);
    assert.equal(f.notes()[0].item.subtitle, "写入当前草稿");
  } finally { await f.dispose(); }
});

test("未确认的保存只重试持久化，已发送的引用不会被恢复", async () => {
  let fail = true;
  const f = await fixture({ control: host => ({ ...host, async flush() { if (fail) throw new Error("disk"); await host.flush(); } }) });
  try {
    await f.select("原文"); f.type("我的回复"); f.action("save").click(); await settle();
    assert.equal(f.field().disabled, true);
    assert.equal(f.notes().length, 1);
    f.host.save(f.key, { text: "", attachments: [] });
    fail = false; f.action("retry").click(); await settle();
    assert.equal(f.notes().length, 0);
    assert.match(f.editor()!.shadowRoot!.querySelector(".status")!.textContent, /已变化/);
  } finally { await f.dispose(); }
});

test("文件选区保存多个区块，点击文件名将行范围交给 Paseo", async () => {
  const opened: unknown[] = [];
  const f = await fixture({ client: { workspaceLayout: (ws: string) => ({ open: (panel: unknown) => opened.push([ws, panel]) }) } });
  const recipient: StoreBinding = { ...f.binding, kind: "store", draftKey: f.key, label: "主会话", validate: () => true };
  try {
    for (const lineStart of [3, 22]) {
      f.offer({ kind: "offer", offer: { root: f.anchor, anchor: f.rect, recipients: [recipient], preferred: recipient,
        snapshot: { text: "  const value = 1;", title: "example.ts:" + lineStart, origin: {
          workspace: { workspaceId: "ws", serverId: fixtureOwner.hostId }, file: { requestedPath: "src/example.ts" },
          kind: "file", lineStart, lineEnd: lineStart + 1 } }, validForAdd: () => true } });
      f.clickQuote(); f.type("修改第 " + lineStart + " 行"); f.action("save").click(); await settle();
    }
    assert.equal(f.notes().length, 2);
    assert.match(f.notes()[1].item.text, /  const value = 1;\n\n修改第 22 行/);
    f.tray().querySelectorAll<HTMLButtonElement>(".source")[1].click();
    assert.deepEqual(opened, [["ws", { panelId: "paseo/file", params: { path: "src/example.ts", lineStart: 22, lineEnd: 23 } }]]);
  } finally { await f.dispose(); }
});

test("同主对话复用已打开侧聊，按主对话隔离、追问排队，关闭后新建，侧聊不能递归", async () => {
  const sent: unknown[] = [], prompts: string[] = [], placements: unknown[] = [];
  const tabs = [{ panelId: "paseo/agent", params: { agentId: "agent-one" }, id: "main", paneId: "left" }];
  const layout = {
    get: () => ({ tabs, panes: [{ kind: "main" }] }), focus() {},
    open(target: typeof tabs[number], options: unknown) { tabs.push({ ...target, id: "side" }); placements.push(options); },
  };
  const client = {
    workspaceLayout: () => layout,
    paseo: {
      agents: { ref: (id: string) => ({
        current: () => ({ workspaceId: "ws", provider: "codex" }),
        timeline: { refetch: async () => ({ entries: [] }) },
        send: async (...args: unknown[]) => { sent.push([id, ...args]); },
      }) },
      workspaces: { ref: () => ({ agents: { create: async ({ prompt }: { prompt: string }) => { prompts.push(prompt); return { id: "child-" + prompts.length }; } } }) },
    },
  };
  const f = await fixture({ client });
  try {
    await f.reply("缓存时间", "怎么定？", "ask");
    await f.reply("刷新机制", "怎么做？", "ask");
    assert.deepEqual(placements, [{ placement: { type: "split", paneId: "left", side: "right", size: 0.35 } }]);
    assert.deepEqual(sent, [["child-1", "> 刷新机制\n\n怎么做？", { activeTurnBehavior: "queue" }]]);
    assert.equal(f.notes().length, 0);
    const tab = f.doc.querySelector('[aria-selected="true"]')!;
    tab.setAttribute("data-testid", "workspace-tab-agent_child-1");
    await f.select("侧聊回答"); assert.equal(f.action("ask"), null);
    f.press("Escape");
    tab.setAttribute("data-testid", "workspace-tab-agent_agent-two");
    await f.reply("另一个主对话", "新问题", "ask");
    tabs.splice(1, 1);
    tab.setAttribute("data-testid", "workspace-tab-agent_agent-one");
    await f.reply("关闭后重开", "再提问", "ask");
    assert.deepEqual(prompts, ["> 缓存时间\n\n怎么定？", "> 另一个主对话\n\n新问题", "> 关闭后重开\n\n再提问"]);
  } finally { await f.dispose(); }
});
