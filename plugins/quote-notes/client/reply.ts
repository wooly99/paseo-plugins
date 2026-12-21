import type { PluginAttachmentItem } from "@getpaseo/plugin";
import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import { QUOTE_SOURCE, quoteLines } from "../shared/quote";
import { decodeExternal } from "./external-origin";

export const zh = {
  side: "侧聊提问", sideHint: "写下回复或想单独讨论的问题…",
  quote: "引用", paste: "粘贴为引用", picker: "引用一段文字", search: "粘贴要引用的内容",
  heading: "回复这段话", notes: "草稿引用", reply: "写下你的回复…", add: "加入草稿", cancel: "取消",
  save: "保存修改", remove: "删除引用", missing: "添加回复", expand: "展开原文", collapse: "收起原文",
  sendQuotes: "带引用发送", sendHint: "发送正文和引用，其他附件留在草稿中", mergeQuotes: "转入正文，与图片或文件一起发送",
  disabled: "聊天选区已关闭，可在插件设置中开启。", failed: "无法保存，请重试。", changed: "草稿已变化，请重新打开引用。",
};
export const en = {
  side: "Ask in side chat", sideHint: "Write a reply or a question for side chat…",
  quote: "Quote", paste: "Paste as quote", picker: "Quote text", search: "Paste a passage",
  heading: "Reply to quote", notes: "Draft quotes", reply: "Write your reply…", add: "Add to draft", cancel: "Cancel",
  save: "Save changes", remove: "Delete quote", missing: "Add reply", expand: "Show full quote", collapse: "Collapse quote",
  sendQuotes: "Send with quotes", sendHint: "Send text and quotes, leaving other attachments in the draft", mergeQuotes: "Move quotes into the message to send with files or images",
  disabled: "Enable chat selections in plugin settings.", failed: "Could not save. Try again.", changed: "Draft changed. Reopen the quotes.",
};

export function quoteCount(count: number, locale: string) {
  return locale.startsWith("zh") ? `${count} 条引用` : `${count} ${count === 1 ? "quote" : "quotes"}`;
}

export function notes(composer?: PluginComposer) {
  return (composer?.attachments ?? []).flatMap(({ sourceId, item }) =>
    sourceId === QUOTE_SOURCE && item.resourceType === "quote" ? [item] : []);
}

// Keep draft items intact until the user submits the message.
export function quotedPrompt(prompt: string, items: readonly PluginAttachmentItem[], locale = "zh"): string {
  const blocks = items.map(item => {
    const file = decodeExternal(item);
    if (!file) return item.text;
    const label = locale.startsWith("zh") ? "引用来源：" : "Source: ";
    const { origin } = file;
    const range = origin.kind === "markdown" ? " · Markdown"
      : origin.lineStart === origin.lineEnd ? `:${origin.lineStart}` : `:${origin.lineStart}-${origin.lineEnd}`;
    const source = label + origin.file.requestedPath + range;
    return [source + "\n" + quoteLines(file.text), item.subtitle].filter(Boolean).join("\n\n");
  });
  return [prompt.trim(), ...blocks].filter(Boolean).join("\n\n");
}

export function mergeQuotes(composer: PluginComposer, prompt = composer.prompt, locale = "zh") {
  const items = notes(composer);
  if (!items.length) return;
  const text = quotedPrompt(prompt, items, locale);
  composer.setPrompt(text);
  for (const item of items) composer.removeAttachment({ sourceId: QUOTE_SOURCE, itemId: item.id });
  return text;
}

// The mobile send control has no pre-submit hook. Send from the pill and
// clear only the content that was accepted, keeping edits made in flight.
export async function sendQuotes(client: PluginClientContext, agentId: string) {
  const [draft] = client.composers({ agentId });
  const items = notes(draft);
  if (!items.length) return;
  const text = quotedPrompt(draft.prompt, items, client.i18n?.locale);
  await client.paseo.agents.ref(agentId).send(text, { activeTurnBehavior: "queue" });
  const [current] = client.composers({ agentId });
  if (!current) return;
  if (current.prompt === draft.prompt && draft.prompt) current.setPrompt("");
  for (const item of notes(current)) {
    if (items.some(sent => sent.id === item.id && sent.text === item.text)) {
      current.removeAttachment({ sourceId: QUOTE_SOURCE, itemId: item.id });
    }
  }
}

export function originalText(quote: string) {
  return quote.startsWith(">") ? quote.replace(/^> ?/gm, "") : quote;
}

// A platform supplies the text input and a draft writer. Only an explicit
// submission can leave this buffer. Side chat never calls the draft writer.
export function createReply(source: string, saved?: string) {
  let state = { source, reply: saved ?? "", expanded: false, busy: false, error: "" };
  const listeners = new Set<() => void>();
  const update = (change: Partial<typeof state>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };
  const canSubmit = () => !state.busy && !!state.source.trim() && !!state.reply.trim() && state.reply.trim() !== saved;
  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setSource: (source: string) => update({ source, error: "" }),
    setReply: (reply: string) => update({ reply, error: "" }),
    long: () => state.source.length > 60 || state.source.split("\n").length > 3,
    toggle: () => update({ expanded: !state.expanded }),
    canSubmit,
    async submit(write: (reply: string, original: string) => Promise<void>) {
      if (!canSubmit()) return false;
      update({ busy: true, error: "" });
      try {
        await write(state.reply.trim(), state.source);
        return true;
      } catch (cause) {
        update({ busy: false, error: cause instanceof Error ? cause.message : String(cause) });
        return false;
      }
    },
  };
}
