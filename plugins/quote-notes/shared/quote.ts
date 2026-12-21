import type { PluginAttachmentItem } from "@getpaseo/plugin";

export const QUOTE_SOURCE = "selection-v1";
export const mobileIdentifiers = { zh: "注释", en: "Note" } as const;

// Hermes may not expose Web Crypto. These IDs only distinguish local attachments.
function localId(): string {
  return globalThis.crypto?.randomUUID?.() ?? "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (key) => {
    const digit = Math.floor(Math.random() * 16);
    return (key === "x" ? digit : (digit & 3) | 8).toString(16);
  });
}

export function mobileQuote(text: string, reply = "", language: "en" | "zh" = "zh"): PluginAttachmentItem {
  const id = localId();
  const title = text.trim().replace(/\s+/g, " ").slice(0, 64);
  return { id, identifier: mobileIdentifiers[language], title, resourceType: "quote", url: `paseo://quote/${id}`,
    ...encodeAnnotation({ quote: formatQuote({ text, code: null }), comment: reply.trim() }) };
}

export interface QuoteSource {
  /** Markdown when the host could serialize the selection, rendered text otherwise. */
  text: string;
  /** Set when the whole selection sits inside one code block, code span, or tool output. */
  code: { language: string | null } | null;
}

/**
 * The snippet a quote becomes in the composer.
 *
 * Multi-line code keeps a fence: `>` in front of every line makes code unreadable
 * to the next reader and to the model. A single line of code stays a quote.
 */
export function formatQuote(source: QuoteSource): string {
  const code = source.code;
  // Code keeps its indentation; prose loses the stray spaces a drag picks up.
  const text = code ? normalize(source.text) : normalize(source.text).trim();
  if (code && text.includes("\n")) {
    const fence = text.includes("```") ? "````" : "```";
    return `${fence}${code.language ?? ""}\n${text}\n${fence}`;
  }
  const body = code ? "`" + text.replace(/`/g, "\\`") + "`" : text;
  return quoteLines(body);
}

export function quoteLines(body: string) {
  return body
    .split(/\r?\n/)
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
}

export interface Annotation {
  readonly quote: string;
  readonly comment: string;
}

export function encodeAnnotation(annotation: Annotation): { text: string; subtitle?: string } {
  return annotation.comment.length
    ? { text: `${annotation.quote}\n\n${annotation.comment}`, subtitle: annotation.comment }
    : { text: annotation.quote };
}

export function decodeAnnotation(item: { text: string; subtitle?: string }):
  | { kind: "editable"; annotation: Annotation }
  | { kind: "invalid"; reason: string } {
  if (item.subtitle === undefined) return { kind: "editable", annotation: { quote: item.text, comment: "" } };
  const suffix = `\n\n${item.subtitle}`;
  if (!item.subtitle.length || !item.text.endsWith(suffix)) {
    return { kind: "invalid", reason: "此引用的评论格式无法安全编辑，原内容已保留。" };
  }
  return { kind: "editable", annotation: { quote: item.text.slice(0, -suffix.length), comment: item.subtitle } };
}

function normalize(text: string): string {
  return text
    .replace(/ /g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/^\n+|\n+$/g, "");
}
