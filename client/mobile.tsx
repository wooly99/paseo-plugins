import { useState, useSyncExternalStore } from "react";
import { Pressable, Text, View, type TextStyle } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { defineTranslations, useComposers, useTranslation, type PluginClientContext, type PluginComposer, type PluginPopoverProps } from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import type { PluginAttachmentItem } from "@getpaseo/plugin";
import { decodeAnnotation, encodeAnnotation, formatQuote, mobileQuote, QUOTE_SOURCE } from "../shared/quote";
import { quoteSearch } from "../shared/quote-search";
import type { AnnotationKind } from "../shared/preferences";
import type { AnnotationPreferences } from "./annotation-preferences";
import { readTurns, startSideChat } from "./actions";
import { mobileCopy } from "./mobile-copy";

function notes(composer?: PluginComposer) {
  return (composer?.attachments ?? []).flatMap(({ sourceId, item }) =>
    sourceId === QUOTE_SOURCE && item.resourceType === "quote" ? [item] : []);
}

export function installMobile(client: PluginClientContext, preferences: AnnotationPreferences) {
  if (typeof client.addComposerPillItem !== "function" || typeof useComposers !== "function") return () => {};
  const messages = defineTranslations({ resources: { ...mobileCopy, "zh-CN": mobileCopy.zh } });
  const removeSource = client.addAttachmentSource({
    id: QUOTE_SOURCE, title: messages.message("quote"), icon: "MessageSquareQuote", search: quoteSearch,
    pickerTitle: messages.message("picker"), searchPlaceholder: messages.message("search"),
  });

  function Sheet({ agentId, host, theme, layout, close }: PluginPopoverProps & { agentId: string }) {
    const { t, locale } = useTranslation(messages);
    const [composer] = useComposers({ agentId });
    const drafts = notes(composer);
    const policy = useSyncExternalStore(preferences.subscribe, preferences.state);
    const [kind, setKind] = useState<AnnotationKind>("chat");
    const [picking, setPicking] = useState(false);
    const [asking, setAsking] = useState(false);
    const [editing, setEditing] = useState<PluginAttachmentItem>();
    const [source, setSource] = useState("");
    const [selection, setSelection] = useState({ start: 0, end: 0 });
    const [comment, setComment] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const recent = useQuery({
      queryKey: ["quote-notes", "messages", host.id, agentId],
      queryFn: async () => (await readTurns(client.paseo.agents.ref(agentId), 60)).filter((turn) => turn.text.trim()).slice(-12).reverse(),
      enabled: picking, retry: false, gcTime: 0,
    });
    const colors = theme.colors;
    const text: TextStyle = { fontSize: theme.fontSize?.base ?? 15, color: colors.foreground };
    const label: TextStyle = { fontSize: theme.fontSize?.sm ?? 13, color: colors.foregroundMuted, fontWeight: "500" };
    const input = { ...text, borderColor: colors.border, backgroundColor: colors.surface1, padding: 12, borderRadius: 10, borderWidth: 1 };
    const row = { flexDirection: "row", alignItems: "center", gap: 8 } as const;
    const decoded = editing && decodeAnnotation(editing);
    const disabled = !asking && !editing && policy.status === "ready" && !policy.values[kind];
    const selected = source.slice(selection.start, selection.end);
    const canTrim = !!selected.trim() && selected !== source;
    const canSubmit = !busy && !disabled && !!composer && !!source.trim() && !!comment.trim();
    const changeSource = (value: string) => {
      setSource(value); setSelection({ start: 0, end: 0 }); setError("");
    };
    const edit = (item: PluginAttachmentItem) => {
      const result = decodeAnnotation(item);
      if (result.kind !== "editable") { setError(result.reason); return; }
      setEditing(item); setAsking(false); changeSource(result.annotation.quote); setComment(result.annotation.comment);
    };
    const current = () => {
      const [live] = client.composers({ agentId });
      if (!live || (editing && !notes(live).some((item) => item.id === editing.id && item.text === editing.text))) throw new Error(t("changed"));
      return live;
    };
    const submit = async (remove = false) => {
      if (busy || (!remove && !canSubmit)) return;
      setBusy(true); setError("");
      try {
        const passage = { text: source, code: kind === "file" ? { language: null } : null };
        if (asking) {
          const child = await startSideChat(client.paseo, { agentId, quote: formatQuote(passage), question: comment });
          client.workspaceLayout(child.workspaceId).open({ panelId: "paseo/agent", params: { agentId: child.agentId } });
        } else if (editing && decoded?.kind === "editable") {
          const live = current();
          // The native composer ignores addAttachment for an existing ID.
          live.removeAttachment({ sourceId: QUOTE_SOURCE, itemId: editing.id });
          if (!remove) {
            const item = { ...editing, ...encodeAnnotation({ ...decoded.annotation, comment: comment.trim() }) };
            try { live.addAttachment({ sourceId: QUOTE_SOURCE, item }); }
            catch (cause) { live.addAttachment({ sourceId: QUOTE_SOURCE, item: editing }); throw cause; }
          }
        } else {
          const check = await preferences.check(kind);
          if (!check.allowed) throw new Error(preferences.state().status === "ready" ? t("disabled") : t("failed"));
          current().addAttachment({ sourceId: QUOTE_SOURCE, item: mobileQuote(passage, comment, locale.startsWith("zh") ? "zh" : "en") });
        }
        close();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause)); setBusy(false);
      }
    };
    const action = (name: string, onPress: () => void, options: { active?: boolean; primary?: boolean; danger?: boolean; disabled?: boolean; icon?: string } = {}) => {
      const { active, primary, danger, icon } = options;
      const color = primary ? colors.accentForeground : danger ? colors.statusDanger : active ? colors.foreground : colors.foregroundMuted;
      return <Pressable key={name} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: active, disabled: busy || options.disabled }}
        disabled={busy || options.disabled} onPress={onPress} style={({ pressed }) => ({
          ...row, justifyContent: "center", minHeight: 44, paddingHorizontal: 10, borderRadius: 10, flexShrink: 1,
          flexGrow: active === undefined ? 0 : 1,
          opacity: busy || options.disabled ? 0.45 : pressed ? 0.68 : 1,
          backgroundColor: primary ? colors.accent : active ? colors.surface2 : "transparent",
        })}>
        {icon && <Icon name={icon} color={color} size={16} />}
        <Text style={{ ...text, fontWeight: "600", color, flexShrink: 1 }}>{name}</Text>
      </Pressable>;
    };
    const container = { padding: layout.compact ? 12 : 16, gap: 10, backgroundColor: colors.surface0 };
    if (picking) return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={container}>
      <View style={{ ...row, justifyContent: "space-between" }}>
        <Text style={{ ...text, fontWeight: "600" }}>{t("latest")}</Text>
        {action(t("cancel"), () => setPicking(false))}
      </View>
      {recent.isPending ? <Text style={label}>{t("loading")}</Text> : recent.isError ?
        action(t("retry"), () => void recent.refetch(), { icon: "RefreshCw" }) :
        !recent.data.length ? <Text style={label}>{t("empty")}</Text> :
        recent.data.map((turn, index) => <Pressable key={index} accessibilityRole="button" onPress={() => {
          changeSource(turn.text); setPicking(false);
        }} style={{ gap: 5, borderRadius: 10, padding: 12, backgroundColor: colors.surface1 }}>
          <Text style={label}>{t(turn.role)}</Text>
          <Text style={text} numberOfLines={3}>{turn.text}</Text>
        </Pressable>)}
    </ScrollView>;

    return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={container}>
      {editing ? <View style={{ ...row, justifyContent: "space-between" }}>
        <Text style={{ ...text, fontWeight: "600" }}>{t("edit")}</Text>
        {action(t("cancel"), close)}
      </View> :
        <View style={{ ...row, gap: 2, padding: 3, backgroundColor: colors.surface1, borderRadius: 12 }}>
          {action(t("note"), () => { setAsking(false); setError(""); }, { active: !asking, icon: "MessageSquareQuote" })}
          {action(t("ask"), () => { setAsking(true); setKind("chat"); setError(""); }, { active: asking, icon: "MessagesSquare" })}
        </View>}
      {!asking && !editing && <View style={row}>
        {(["chat", "file", "markdown"] as const).map((key) => action(t(key), () => { setKind(key); setError(""); }, { active: kind === key }))}
      </View>}
      <View style={{ ...row, justifyContent: "space-between", minHeight: editing ? 0 : 44 }}>
        <Text style={label}>{t("original")}</Text>
        {!editing && kind === "chat" && action(t("recent"), () => setPicking(true), { icon: "History" })}
      </View>
      {editing ? <Text selectable style={input}>{source}</Text> :
        <TextInput style={{ ...input, minHeight: 94, maxHeight: 168 }} multiline textAlignVertical="top" value={source}
          accessibilityLabel={t("original")} placeholder={t(kind === "chat" ? "paste" : "pasteFile")} placeholderTextColor={colors.foregroundMuted}
          onChangeText={changeSource} onSelectionChange={(event) => setSelection(event.nativeEvent.selection)}
          editable={!busy} autoCorrect={false} autoCapitalize="none" />}
      <TextInput style={{ ...input, minHeight: 76, maxHeight: 144 }} multiline textAlignVertical="top" value={comment}
        accessibilityLabel={t(asking ? "question" : "comment")} placeholder={t(asking ? "question" : "placeholder")}
        placeholderTextColor={colors.foregroundMuted} onChangeText={setComment} editable={!busy} />
      {asking && <Text style={label}>{t("sideInfo")}</Text>}
      {(!!error || disabled) && <Text accessibilityRole="alert" style={{ ...text, color: colors.statusDanger }}>{error || t("disabled")}</Text>}
      <View style={{ ...row, justifyContent: "space-between", flexWrap: "wrap" }}>
        {editing ? action(t("remove"), () => void submit(true), { danger: true }) :
          canTrim ? action(t("trim"), () => changeSource(selected), { icon: "Scissors" }) : action(t("cancel"), close)}
        {action(t(asking ? "send" : editing ? "save" : "add"), () => void submit(), { primary: true, disabled: !canSubmit })}
      </View>
      {!asking && !editing && drafts.length > 0 && <>
        <Text style={label}>{t("draft")} · {drafts.length}</Text>
        {drafts.map((item) => <Pressable key={item.id} accessibilityRole="button" disabled={busy}
          onPress={() => edit(item)} style={{ ...row, padding: 12, borderRadius: 10, backgroundColor: colors.surface1 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={text} numberOfLines={1}>{item.title}</Text>
            {item.subtitle && <Text style={label} numberOfLines={2}>{item.subtitle}</Text>}
          </View>
          <Icon name="Pencil" size={16} color={colors.foregroundMuted} />
        </Pressable>)}
      </>}
    </ScrollView>;
  }

  const removePill = client.addComposerPillItem({
    id: "quote-notes", title: messages.message("title"),
    Component({ agentId, openPopover }) {
      const { t } = useTranslation(messages);
      const [composer] = useComposers({ agentId });
      const count = notes(composer).length;
      return <ComposerPill icon="MessageSquareQuote" label={count ? `${t("title")} · ${count}` : t("title")}
        onPress={() => {
          void preferences.refresh();
          openPopover((props) => <Sheet {...props} agentId={agentId} />);
        }} />;
    },
  });
  return () => { removePill(); removeSource(); };
}
