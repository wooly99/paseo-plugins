import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { createSideChats } from "../client/actions";
import type { DraftMenu } from "../client/draft-pills";
import { decodeExternal } from "../client/external-origin";
import { decodeAnnotation, formatQuote, QUOTE_SOURCE } from "../shared/quote";
import { formatQuotes, mergeQuotes } from "../client/reply";
import { installQuoteComposer } from "../client/web";
import { readQuotes, type DraftHost, type StoreBinding } from "../client/host-draft-bridge";
import type { ExternalSelection } from "../client/host-source-bridge";
import { fixtureOwner, setup, settle } from "./dom";
import { nativeHost } from "./native-host";

async function fixture(options: { client?: unknown; control?: (host: DraftHost) => DraftHost } = {}) {
  const { host, resolveKeyboardFocusScope, converter } = await nativeHost();
  const { binding, anchor, input, dom } = setup();
  const win = dom.window, doc = win.document;
  const key = host.key(binding.hostId, binding.agentId);
  const other = { kind: "workspace_file", path: "README.md", selection: { kind: "whole_file" } };
  host.save(key, { text: "保留正文", attachments: [other] });
  let fileSelection: (selection: ExternalSelection) => void;
  let menu: DraftMenu | undefined;
  const plugin = installQuoteComposer({
    pills: { set(_agentId, value) { menu = value; } },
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
  const tray = () => menu!;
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
    f.press("Enter"); f.press("Escape"); f.action("save").click();
    f.field().dispatchEvent(new f.win.CompositionEvent("compositionend"));
    assert.equal(f.press("Enter", { isComposing: true }), true);
    assert.equal(f.press("Enter", { shiftKey: true }), true);
    assert.ok(f.editor());
    f.press("Escape");
    assert.equal(f.editor(), null);
    await f.select("另一段内容"); f.type("未提交");
    f.input.dispatchEvent(new f.win.Event("pointerdown", { bubbles: true }));
    assert.equal(f.editor(), null);
    assert.deepEqual(f.draft(), { text: "保留正文", attachments: [f.other] });
    await f.select("最终选文"); f.type("统一处理");
    assert.equal(f.press("Enter"), false);
    await settle();
    assert.equal(f.editor(), null);
    assert.equal(f.notes()[0].item.text, "> 最终选文\n\n统一处理");
    assert.equal(f.doc.querySelector("[data-paseo-quote-source]"), null);
  } finally { await f.dispose(); }
});

test("按发送快捷键时按添加顺序合并引用，补充说明放在最后，普通附件照常发送", async () => {
  const client = {
    composers: () => [{
      prompt: f.draft().text, attachments: f.notes(),
      setPrompt(text: string) {
        f.input.value = text;
        f.host.save(f.key, { ...f.draft(), text });
      },
      removeAttachment({ itemId }: { itemId: string }) {
        f.host.save(f.key, { ...f.draft(), attachments: [f.other, ...f.notes().filter(n => n.item.id !== itemId)] });
      },
    }],
  };
  const f = await fixture({ client });
  try {
    const button = f.doc.createElement("button");
    button.setAttribute("role", "button");
    Object.assign(button, { __reactFiber$test: { memoizedProps: { onDefaultSendAction() {}, sendKeys: [["mod", "Enter"]] } } });
    f.binding.wrapper.append(button);
    await f.reply("第一行\n第二行", "请修改");
    await f.reply("另一段", "保留这段");
    f.input.value = "最新正文";
    const enter = (ctrlKey: boolean) => f.input.dispatchEvent(new f.win.KeyboardEvent("keydown", {
      key: "Enter", ctrlKey, bubbles: true, cancelable: true,
    }));
    assert.equal(enter(false), true);
    assert.equal(f.input.value, "最新正文");
    assert.equal(f.tray().items.length, 2);
    const sent: unknown[] = [];
    f.input.addEventListener("keydown", () => sent.push(f.draft()));
    enter(true);
    await settle();
    assert.deepEqual(sent, [{ text: "> 第一行\n> 第二行\n\n请修改\n\n> 另一段\n\n保留这段\n\n最新正文", attachments: [f.other] }]);
  } finally { await f.dispose(); }
});

test("Paseo 0.23 富文本输入框点击发送时保留空行、文件路径和普通附件", async () => {
  const client = {
    composers: () => [{
      prompt: f.draft().text, attachments: f.notes(),
      setPrompt(text: string) {
        input.replaceChildren(...text.split("\n").map(line => {
          const p = f.doc.createElement("p"); p.textContent = line; return p;
        }));
        f.host.save(f.key, { ...f.draft(), text });
      },
      removeAttachment({ itemId }: { itemId: string }) {
        assert.equal(itemId, f.notes()[0].item.id);
        f.host.save(f.key, { ...f.draft(), attachments: [f.other] });
      },
    }],
  };
  const f = await fixture({ client });
  const input = f.doc.createElement("div");
  try {
    input.setAttribute("data-prompt-editor", "");
    input.setAttribute("contenteditable", "true");
    input.innerHTML = `<p>请看 <span data-token-source='@"src/lib/file.ts"' contenteditable="false">file.ts</span></p><p><br></p><p>补充说明</p>`;
    const button = f.doc.createElement("button");
    button.setAttribute("role", "button");
    Object.assign(button, { __reactFiber$test: { memoizedProps: { onDefaultSendAction() {}, sendKeys: [["Enter"]] } } });
    f.input.replaceWith(input, button);
    await f.reply("选文", "我的回复");
    const sent: unknown[] = [];
    button.addEventListener("click", () => sent.push(f.draft()));
    button.click();
    await settle();
    assert.deepEqual(sent, [{ text: '> 选文\n\n我的回复\n\n请看 @"src/lib/file.ts"\n\n补充说明', attachments: [f.other] }]);
  } finally { await f.dispose(); }
});

test("手机连续加入引用时保留多行原文和回复，临时补充始终在最后", () => {
  const prefix = { current: "" };
  const draft = {
    prompt: "", attachments: [],
    setPrompt(text: string) { this.prompt = text; },
    removeAttachment() { assert.fail("没有引用附件需要移除"); },
  };
  const add = (text: string, comment: string) =>
    mergeQuotes(draft, { mobile: { prefix, reply: { quote: formatQuote({ text, code: null }), comment } } });
  add("第一段\r\n第二行", "回复一\n补充说明");
  const first = "> 第一段\n> 第二行\n\n回复一\n补充说明";
  assert.equal(draft.prompt, first);
  draft.prompt += "\n\n临时补充\n\n\n";
  add("第二段", "回复二");
  add("第三段", "回复三");
  assert.equal(draft.prompt, first + "\n\n> 第二段\n\n回复二\n\n> 第三段\n\n回复三\n\n临时补充");
  draft.prompt = "新草稿";
  add("第四段", "回复四");
  assert.equal(draft.prompt, "> 第四段\n\n回复四\n\n新草稿");
});

test("手机加入新引用时把旧版引用写入正文，保留其他附件", () => {
  const item = { id: "old", identifier: "注释", title: "旧段", url: "paseo://quote/old", resourceType: "quote", text: "> 旧段\n\n旧回复" };
  const removed: string[] = [];
  const draft = {
    prompt: "原有正文",
    attachments: [{ sourceId: QUOTE_SOURCE, item }, { sourceId: "other", item: { ...item, id: "other" } }],
    setPrompt(text: string) { this.prompt = text; },
    removeAttachment({ itemId }: { itemId: string }) { removed.push(itemId); },
  };
  mergeQuotes(draft, { mobile: { prefix: { current: "" }, reply: { quote: "> 新段", comment: "新回复" } } });
  assert.equal(draft.prompt, "> 旧段\n\n旧回复\n\n> 新段\n\n新回复\n\n原有正文");
  assert.deepEqual(removed, ["old"]);
});

test("文件引用在发送时保留文件名、行号和缩进", async () => {
  const f = await fixture();
  const recipient: StoreBinding = { ...f.binding, kind: "store", draftKey: f.key, label: "主会话", validate: () => true };
  try {
    f.offer({ kind: "offer", offer: { root: f.anchor, anchor: f.rect, recipients: [recipient], preferred: recipient,
      snapshot: { text: "  reload", title: "README.md:40", origin: {
        workspace: { workspaceId: "ws", serverId: fixtureOwner.hostId }, file: { requestedPath: "README.md" },
        kind: "file", lineStart: 40, lineEnd: 40 } }, validForAdd: () => true } });
    f.clickQuote(); f.type("测试能不能加上行数"); f.press("Enter"); await settle();
    assert.equal(formatQuotes(f.tray().items), "引用来源：README.md:40\n>   reload\n\n测试能不能加上行数");
    assert.equal(f.draft().text, "保留正文");
  } finally { await f.dispose(); }
});

test("所有引用都收进数量按钮，按 ID 编辑和删除，保留正文和其他附件", async () => {
  const f = await fixture();
  try {
    await f.reply("相同原文", "第一条");
    assert.equal(f.tray().items.length, 1);
    assert.equal(f.doc.querySelector("[data-paseo-quote-chip]"), null);
    await f.reply("相同原文", "第二条");
    assert.equal(f.tray().items.length, 2);
    const second = f.notes()[1];
    const edit = () => {
      const item = f.tray().items[0];
      const parsed = decodeAnnotation(item);
      assert.equal(parsed.kind, "editable");
      f.tray().edit({ item, annotation: parsed.annotation });
    };
    edit(); f.type("临时文字"); f.press("Escape"); assert.equal(f.notes()[0].item.subtitle, "第一条");
    edit(); f.type("改成十分钟\n请同步文档"); f.press("Enter", { ctrlKey: true }); await settle();
    assert.equal(f.notes()[0].item.text, "> 相同原文\n\n改成十分钟\n请同步文档");
    assert.deepEqual(f.notes()[1], second);
    await f.reply("第三段", "第三条");
    assert.equal(f.tray().items.length, 3);
    await f.tray().remove(f.tray().items[0]); await settle();
    assert.equal(f.tray().items.length, 2);
    assert.deepEqual(f.notes()[0], second);
    edit(); f.action("delete").click(); await settle();
    assert.equal(f.notes().length, 1);
    await f.tray().remove(f.tray().items[0]); await settle();
    assert.equal(f.tray(), undefined);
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
    assert.match(formatQuotes(f.tray().items), /src\/example.ts:22-23\n>   const value/);
    const source = decodeExternal(f.tray().items[1]);
    assert.ok(source);
    f.tray().openFile!(source.origin);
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

test("手机返回主对话后复用仍在运行的侧聊，不分屏也不嵌套", async () => {
  const tabs: { id: string; panelId: string; paneId: string | null; params: { agentId: string } }[] = [];
  const sent: unknown[] = [];
  let created = 0;
  const side = createSideChats({
    workspaceLayout: () => ({
      get: () => ({ tabs, panes: [] }),
      open(target: typeof tabs[number]) {
        tabs.push({ ...target, id: "side", paneId: null });
        return { tabId: "side", paneId: null };
      },
      move(id: string, placement: unknown) {
        assert.deepEqual([id, placement], ["side", { type: "focused" }]);
        tabs[0].paneId = "main";
      },
      focus(id: string) { assert.equal(id, "side"); },
    }),
    paseo: {
      agents: { ref: (id: string) => ({
        current: () => ({ workspaceId: "ws", provider: "codex", status: "idle" }),
        timeline: { refetch: async () => ({ entries: [] }) },
        send: async (message: string) => { sent.push([id, message]); },
      }) },
      workspaces: { ref: () => ({ agents: { create: async () => ({ id: "side-" + ++created }) } }) },
    },
  } as unknown as PluginClientContext, () => "zh", true);
  await side.ask("main", "> 选文", "第一问");
  assert.equal(side.canAsk("side-1"), false);
  await side.ask("main", "> 新选文", "第二问");
  assert.equal(created, 1);
  assert.equal(tabs[0].paneId, "main");
  assert.deepEqual(sent, [["side-1", "> 新选文\n\n第二问"]]);
});
