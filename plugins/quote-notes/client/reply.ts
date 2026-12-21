import type { PluginComposer } from "@getpaseo/plugin/client";
import { encodeAnnotation } from "../shared/quote";

// Only the prompt is available when another device reloads the conversation.
export function appendQuote(composer: Pick<PluginComposer, "prompt" | "setPrompt">, quote: string, comment: string, prompt = composer.prompt) {
  const gap = !prompt || prompt.endsWith("\n\n") ? "" : prompt.endsWith("\n") ? "\n" : "\n\n";
  composer.setPrompt(prompt + gap + encodeAnnotation({ quote, comment }).text);
}

export const zh = {
  side: "侧聊提问", sideHint: "写下回复或想单独讨论的问题…",
  quote: "引用", paste: "粘贴为引用", search: "粘贴要引用的内容",
  heading: "回复这段话", notes: "草稿引用", reply: "写下你的回复…", add: "加入草稿", cancel: "取消",
  save: "保存修改", remove: "删除引用", missing: "添加回复", expand: "展开原文", collapse: "收起原文",
  disabled: "聊天选区已关闭，可在插件设置中开启。", failed: "无法保存，请重试。", changed: "草稿已变化，请重新打开引用。",
};
export const en = {
  side: "Ask in side chat", sideHint: "Write a reply or a question for side chat…",
  quote: "Quote", paste: "Paste as quote", search: "Paste a passage",
  heading: "Reply to quote", notes: "Draft quotes", reply: "Write your reply…", add: "Add to draft", cancel: "Cancel",
  save: "Save changes", remove: "Delete quote", missing: "Add reply", expand: "Show full quote", collapse: "Collapse quote",
  disabled: "Enable chat selections in plugin settings.", failed: "Could not save. Try again.", changed: "Draft changed. Reopen the quotes.",
};

export function quoteCount(count: number, locale: string) {
  return locale.startsWith("zh") ? `${count} 条引用` : `${count} ${count === 1 ? "quote" : "quotes"}`;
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
