import { Clipboard } from "react-native";
import { defineTranslations, useTranslation, type PluginClientContext } from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { mobileQuote, QUOTE_SOURCE } from "../shared/quote";
import { quoteSearch } from "../shared/quote-search";
import type { AnnotationPreferences } from "./annotation-preferences";

const zh = {
  quote: "引用", paste: "粘贴为引用", picker: "引用一段文字", search: "粘贴要引用的内容",
  empty: "请先复制要引用的文字。", manual: "无法读取剪贴板，请点「+」里的「引用」手动粘贴。",
  disabled: "聊天选区已关闭，可在插件设置中开启。", failed: "无法添加引用，请重试。",
};
const en = {
  quote: "Quote", paste: "Paste as quote", picker: "Quote text", search: "Paste a passage",
  empty: "Copy a passage first.", manual: "Clipboard unavailable. Use + → Attach Quote to paste manually.",
  disabled: "Enable chat selections in plugin settings.", failed: "Could not add the quote. Try again.",
};

export function installMobile(client: PluginClientContext, preferences: AnnotationPreferences) {
  if (typeof client.addComposerPillItem !== "function" || typeof client.composers !== "function") return () => {};
  const messages = defineTranslations({ resources: { en, zh, "zh-CN": zh } });
  const removeSource = client.addAttachmentSource({
    id: QUOTE_SOURCE, title: messages.message("quote"), icon: "MessageSquareQuote", search: quoteSearch,
    pickerTitle: messages.message("picker"), searchPlaceholder: messages.message("search"),
  });

  const removePill = client.addComposerPillItem({
    id: "quote-notes", title: messages.message("paste"),
    Component({ agentId }) {
      const { t, locale } = useTranslation(messages);
      const paste = async () => {
        const check = await preferences.check("chat");
        if (!check.allowed) throw new Error(t(preferences.state().status === "ready" ? "disabled" : "failed"));

        // Paseo 0.22 exposes only the legacy RN clipboard reader. Keep the + picker for manual paste.
        let text: string;
        try { text = await Clipboard.getString(); }
        catch { throw new Error(t("manual")); }
        if (!text.trim()) throw new Error(t("empty"));

        const [composer] = client.composers({ agentId });
        if (!composer) throw new Error(t("failed"));
        composer.addAttachment({ sourceId: QUOTE_SOURCE, item: mobileQuote(text, locale.startsWith("zh") ? "zh" : "en") });
      };
      return <ComposerPill icon="ClipboardPaste" label={t("paste")} onPress={paste} />;
    },
  });
  return () => { removePill(); removeSource(); };
}
