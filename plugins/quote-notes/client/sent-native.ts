import { hostScripts } from "./host-scripts";
import { z } from "zod";
import { resolveModuleIds } from "./host-draft-bridge";

export function resolveSentModuleIds(source: string) {
  return resolveModuleIds(source, {
    message: ["UserMessage", "AssistantMessage", "MessageOuterSpacingProvider", "STREAM_METADATA_FONT_SIZE"],
    attachment: source.includes("CompactMessageAttachments")
      ? ["AttachmentChip", "CHIP_HEIGHT"]
      : ["AttachmentPill", "AttachmentFrame", "AttachmentLabel", "AttachmentThumbnail"],
  });
}
const callable = z.custom<(...args: unknown[]) => unknown>((value) => typeof value === "function");
const memo = z.object({ $$typeof: z.custom<symbol>((value) => value === Symbol.for("react.memo")), type: callable });
const reference = z.custom<object>((value) => typeof value === "object" && value !== null);

export type SentNative = Readonly<{ user: object; chip: unknown } | { user: object; frame: unknown; label: unknown }>;

function verify(component: Function, terms: string[]) {
  const source = Function.prototype.toString.call(component);
  if (!terms.every((term) => source.includes(term))) throw new Error("Paseo 原生消息组件已变化，保留原生附件。");
}

export function inspectSentNative(message: unknown, attachment: unknown): SentNative {
  const messageModule = z.object({ UserMessage: reference, AssistantMessage: z.unknown(),
    MessageOuterSpacingProvider: callable, STREAM_METADATA_FONT_SIZE: z.number() }).parse(message);
  const user = memo.parse(messageModule.UserMessage);
  // In 0.23 UserMessage forwards the message props to an inner bubble and
  // measures the attachment row separately. readRow validates the mounted props.
  const measured = Function.prototype.toString.call(user.type).includes("attachmentRulerRef");
  verify(user.type, ["images", "attachments", "isPending", ...(measured
    ? ["attachmentRoom", "isFirstInGroup", "isLastInGroup"]
    : ["serverId", "agentId", "messageId", "message", "user-message", "user-message-trailing-row"])]);
  const compact = z.object({ AttachmentChip: callable }).safeParse(attachment);
  if (compact.success) {
    verify(compact.data.AttachmentChip, ["entry", "hidden", "onOpen", "onRemove", "openLabel", "accessibilityLabel"]);
    return { user: messageModule.UserMessage, chip: compact.data.AttachmentChip };
  }
  const pills = z.object({ AttachmentFrame: callable, AttachmentLabel: callable, AttachmentPill: callable, AttachmentThumbnail: callable }).parse(attachment);
  verify(pills.AttachmentFrame, ["onPress", "accessibilityLabel", "testID", "children"]);
  verify(pills.AttachmentLabel, ["icon", "title", "subtitle"]);
  return { user: messageModule.UserMessage, frame: pills.AttachmentFrame, label: pills.AttachmentLabel };
}

export async function discoverSentNative(signal: AbortSignal): Promise<SentNative> {
  const requireModule = callable.parse(Reflect.get(globalThis, "__r"));
  for await (const source of hostScripts(signal)) {
    if (!source.includes("MessageOuterSpacingProvider")) continue;
    const ids = resolveSentModuleIds(source);
    return inspectSentNative(requireModule(ids.message), requireModule(ids.attachment));
  }
  throw new Error("未找到 Paseo 原生消息组件，保留原生附件。");
}
