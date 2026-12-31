import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Clipboard, Keyboard, Platform, Pressable, Text, View, type TextInput as NativeInput } from "react-native";
import {
  defineTranslations, useTranslation, type PluginClientContext, type PluginPopoverProps,
} from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { formatQuote } from "../shared/quote";
import type { AnnotationPreferences } from "./annotation-preferences";
import { createReply, en, mergeQuotes, zh } from "./reply";
import { createSideChats } from "./actions";

export function installMobile(client: PluginClientContext, preferences: AnnotationPreferences) {
  if (typeof client.addComposerPillItem !== "function" || typeof client.composers !== "function") return () => {};
  const side = createSideChats(client, () => client.i18n?.locale ?? "en", true);
  const messages = defineTranslations({ resources: { en, zh, "zh-CN": zh } });

  async function checkChat(t: (key: "disabled" | "failed") => string) {
    if (!(await preferences.check("chat")).allowed) {
      throw new Error(t(preferences.state().status === "ready" ? "disabled" : "failed"));
    }
  }

  function ReplySheet({ agentId, close, theme, original, prefix }: PluginPopoverProps & {
    agentId: string; original: string; prefix: { current: string };
  }) {
    const { t, locale } = useTranslation(messages);
    const firstInput = useRef<NativeInput>(null);
    useEffect(() => {
      // Android can move focus back to the transcript when the keyboard resizes the sheet.
      if (Platform.OS !== "android") return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const keyboard = Keyboard.addListener("keyboardDidShow", () => {
        keyboard.remove();
        timer = setTimeout(() => firstInput.current?.focus(), 180);
      });
      return () => { keyboard.remove(); clearTimeout(timer); };
    }, []);
    const [form] = useState(() => createReply(original));
    const { source, reply, expanded, busy, error } = useSyncExternalStore(form.subscribe, form.get, form.get);
    const colors = theme.colors;
    const text = { color: colors.foreground, fontSize: theme.fontSize?.base ?? 15 };
    const input = { ...text, backgroundColor: colors.surface1, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12 };
    const button = { minHeight: 44, paddingHorizontal: 14, justifyContent: "center", borderRadius: 10 } as const;
    const disabled = !form.canSubmit();
    const long = form.long();
    const canAsk = side.canAsk(agentId);
    const save = async (ask = false) => {
      const added = await form.submit(async (comment, source) => {
        const quote = formatQuote({ text: source, code: null });
        if (ask && canAsk) return side.ask(agentId, quote, comment);
        await checkChat(t);
        const [composer] = client.composers({ agentId });
        if (!composer) throw new Error(t("changed"));
        mergeQuotes(composer, { locale, mobile: { prefix, reply: { quote, comment } } });
      });
      if (added) { Keyboard.dismiss(); close(); }
    };

    return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 12 }}>
      {original ? <View style={{ borderLeftWidth: 3, borderColor: colors.accent, paddingHorizontal: 12, gap: 4 }}>
        <Text style={{ ...text, color: colors.foregroundMuted }} numberOfLines={long && !expanded ? 3 : undefined}>{source}</Text>
        {long && <Pressable accessibilityRole="button" hitSlop={8} onPress={form.toggle}>
          <Text style={{ ...text, color: colors.accent }}>{t(expanded ? "collapse" : "expand")}</Text>
        </Pressable>}
      </View> : <TextInput multiline autoFocus ref={firstInput} value={source} editable={!busy} onChangeText={form.setSource} style={{ ...input, maxHeight: 110 }}
        accessibilityLabel={t("search")} placeholder={t("search")} placeholderTextColor={colors.foregroundMuted} />}
      <TextInput multiline autoFocus={!!original} ref={original ? firstInput : undefined} textAlignVertical="top" editable={!busy}
        style={{ ...input, minHeight: 88, maxHeight: 146 }} accessibilityLabel={t("reply")}
        value={reply} onChangeText={form.setReply} placeholder={t(canAsk ? "sideHint" : "reply")} placeholderTextColor={colors.foregroundMuted} />
      {!!error && <Text accessibilityRole="alert" style={{ ...text, color: colors.statusDanger }}>{error}</Text>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 4 }}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { Keyboard.dismiss(); close(); }} style={{ ...button, marginRight: "auto", paddingHorizontal: 8 }}>
          <Text style={{ ...text, color: colors.foregroundMuted }}>{t("cancel")}</Text>
        </Pressable>
        {canAsk && <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }} onPress={() => save(true)}
          style={{ ...button, paddingHorizontal: 10, opacity: disabled ? 0.45 : 1, borderColor: colors.border, borderWidth: 1 }}>
          <Text style={{ ...text, color: colors.accent }}>{t("side")}</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }} onPress={() => save()}
          style={({ pressed }) => ({ ...button, paddingHorizontal: 10, backgroundColor: colors.accent, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 })}>
          <Text style={{ ...text, color: colors.accentForeground, fontWeight: "600" }}>{t("add")}</Text>
        </Pressable>
      </View>
    </ScrollView>;
  }

  return client.addComposerPillItem({
    id: "quote-notes", title: messages.message("heading"),
    Component({ agentId, openPopover }) {
      const { t } = useTranslation(messages);
      const prefix = useRef("");
      const paste = async () => {
        await checkChat(t);
        // Read once on an explicit paste. If unavailable, let the user paste into the sheet.
        let original = "";
        try { original = (await Clipboard.getString()).trim(); } catch {}
        openPopover(props => <ReplySheet {...props} agentId={agentId} original={original} prefix={prefix} />);
      };
      return <ComposerPill icon="ClipboardPaste" label={t("paste")} onPress={paste} />;
    },
  });
}
