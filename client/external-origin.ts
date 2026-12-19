import { z } from "zod";
import { decodeAnnotation } from "./format";

const name = z.string().min(1).max(2048);
const integer = z.number().int().nonnegative();
const workspace = z.object({ serverId: name, workspaceId: name, workspaceKey: name, root: name }).strict();
const file = z.object({ requestedPath: name, absolutePath: name.nullable(), relativePath: name.nullable() }).strict();
const version = z.object({ algorithm: z.literal("sha256"), digest: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export const externalOriginSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("file"), workspace, tabId: name, file, from: integer, to: integer, lineStart: integer.positive(), lineEnd: integer.positive(), version }).strict().refine((x) => x.to > x.from && x.lineEnd >= x.lineStart),
  z.object({ kind: z.literal("markdown"), workspace, tabId: name, file, version }).strict(),
]);
export type ExternalOrigin = z.infer<typeof externalOriginSchema>;
export type WorkspaceIdentity = ExternalOrigin["workspace"];
export type FileIdentity = z.infer<typeof file>;
export interface ExternalSnapshot { readonly text: string; readonly title: string; readonly origin: ExternalOrigin }
const envelope = z.object({ v: z.literal(1), origin: externalOriginSchema, prefix: z.string().max(512), suffix: z.string().max(64) }).strict();
const FRAGMENT = "paseo-annotation=";
export const MAX_LOCATOR_LENGTH = 16_384;

export function encodeExternal(snapshot: ExternalSnapshot, sourceUrl: string): { url: string; text: string } {
  const url = new URL(sourceUrl);
  const source = externalOriginSchema.parse(snapshot.origin);
  const prefix = `引用来源：${snapshot.title.slice(0, 128)}\n\n`;
  const suffix = "";
  const fragment = `${FRAGMENT}${encodeURIComponent(JSON.stringify({ v: 1, origin: source, prefix, suffix }))}`;
  if (fragment.length > MAX_LOCATOR_LENGTH) throw new Error("原文定位信息过长，注释未添加。");
  url.hash = fragment;
  return { url: url.href, text: prefix + snapshot.text + suffix };
}

export function decodeExternal(item: { url: string; text: string; subtitle?: string }):
  | { kind: "legacy" }
  | { kind: "invalid"; reason: string }
  | { kind: "external"; snapshot: ExternalSnapshot; comment: string } {
  let url: URL;
  try { url = new URL(item.url); } catch { return { kind: "legacy" }; }
  const fragment = url.hash.slice(1);
  if (!fragment.startsWith(FRAGMENT)) return { kind: "legacy" };
  try {
    if (fragment.length > MAX_LOCATOR_LENGTH) throw new Error("locator too long");
    const data = envelope.parse(JSON.parse(decodeURIComponent(fragment.slice(FRAGMENT.length))));
    const decoded = decodeAnnotation(item);
    if (decoded.kind !== "editable") throw new Error(decoded.reason);
    const quote = decoded.annotation.quote;
    if (!quote.startsWith(data.prefix) || !quote.endsWith(data.suffix) || quote.length < data.prefix.length + data.suffix.length) throw new Error("snapshot text mismatch");
    return { kind: "external", snapshot: { text: quote.slice(data.prefix.length, data.suffix ? -data.suffix.length : undefined), title: data.prefix.replace(/^引用来源：/, "").trimEnd(), origin: data.origin }, comment: decoded.annotation.comment };
  } catch { return { kind: "invalid", reason: "原文定位信息无法验证，已保留完整引用。" }; }
}

export function fingerprint(text: string): Promise<z.infer<typeof version>> {
  if (!globalThis.crypto?.subtle) throw new Error("当前客户端无法验证原文指纹，请使用安全连接。现在无法添加原文注释。");
  const bytes = new TextEncoder().encode(text);
  return crypto.subtle.digest("SHA-256", bytes).then((hash) => ({ algorithm: "sha256", digest: Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("") }));
}
