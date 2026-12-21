import { z } from "zod";
import { decodeAnnotation } from "../shared/quote";

const name = z.string().min(1);
const workspace = z.object({ serverId: name, workspaceId: name });
export type WorkspaceIdentity = z.infer<typeof workspace> & { workspaceKey: string };

// Version 1 also included editor offsets and a fingerprint. Old drafts can
// still open the file using just its path and the original line numbers.
const location = {
  workspace,
  file: z.object({ requestedPath: name }),
};
export const externalOriginSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("file"), ...location, lineStart: z.number().int().positive(), lineEnd: z.number().int().positive() }),
  z.object({ kind: z.literal("markdown"), ...location }),
]);
export type ExternalOrigin = z.infer<typeof externalOriginSchema>;
export interface ExternalSnapshot { readonly text: string; readonly title: string; readonly origin: ExternalOrigin }
const envelope = z.object({ v: z.union([z.literal(1), z.literal(2)]), origin: externalOriginSchema, prefix: z.string() });
const FRAGMENT = "paseo-annotation=";

export function encodeExternal(snapshot: ExternalSnapshot, sourceUrl: string) {
  const url = new URL(sourceUrl);
  const prefix = `引用来源：${snapshot.title}\n\n`;
  const origin = externalOriginSchema.parse(snapshot.origin);
  url.hash = FRAGMENT + encodeURIComponent(JSON.stringify({ v: 2, origin, prefix }));
  return { url: url.href, text: prefix + snapshot.text };
}

export function decodeExternal(item: { url: string; text: string; subtitle?: string }) {
  try {
    const fragment = new URL(item.url).hash.slice(1);
    if (!fragment.startsWith(FRAGMENT)) return;
    const data = envelope.parse(JSON.parse(decodeURIComponent(fragment.slice(FRAGMENT.length))));
    const decoded = decodeAnnotation(item);
    if (decoded.kind !== "editable" || !decoded.annotation.quote.startsWith(data.prefix)) return;
    return { text: decoded.annotation.quote.slice(data.prefix.length), origin: data.origin };
  } catch { return; }
}
