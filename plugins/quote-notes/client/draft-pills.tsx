import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { Pressable, ScrollView as NativeScrollView, Text, View } from "react-native";
import type { PluginAttachmentItem, PluginTheme } from "@getpaseo/plugin";
import type { PluginClientContext, PluginPopoverProps } from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView as PaseoScrollView } from "@getpaseo/plugin/client/ui";
import { decodeAnnotation, type Annotation } from "../shared/quote";
import { decodeExternal, type ExternalOrigin } from "./external-origin";
import { en, originalText, quoteCount, zh } from "./reply";
import type { SettingsLanguage } from "./settings-language";

// Paseo 0.11 exposes neither ScrollView nor Icon through the UI module.
const ScrollView = PaseoScrollView ?? NativeScrollView;

export type Edit = { item: PluginAttachmentItem; annotation: Annotation };
export type DraftMenu = {
  items: readonly PluginAttachmentItem[];
  edit(entry: Edit): void;
  remove(item: PluginAttachmentItem): Promise<void> | void;
  merge?(): void;
  openFile?(origin: ExternalOrigin): void;
};

export function QuoteCount({ count, locale, open }: { count: number; locale: string; open(): void }) {
  return count ? <ComposerPill icon="MessageSquareQuote" label={quoteCount(count, locale)} onPress={open} /> : null;
}

export function QuoteList({ menu, theme, close, locale }: {
  menu: DraftMenu; theme: PluginTheme; close(): void; locale: string;
}) {
  const [error, setError] = useState("");
  const { colors } = theme;
  const copy = locale.startsWith("zh") ? zh : en;
  const text = { color: colors.foreground, fontSize: theme.fontSize?.base ?? 15 };
  const report = (cause: unknown) => setError(cause instanceof Error ? cause.message : copy.failed);
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 10 }}>
    {!!error && <Text accessibilityRole="alert" style={{ ...text, color: colors.statusDanger }}>{error}</Text>}
    {menu.items.map(item => {
      const decoded = decodeAnnotation(item);
      const file = menu.openFile && decodeExternal(item);
      const original = file?.text ?? (decoded.kind === "editable" ? originalText(decoded.annotation.quote) : item.title);
      const remove = async () => {
        try {
          await menu.remove(item);
          if (menu.items.length === 1) close();
        } catch (cause) { report(cause); }
      };
      return <View key={item.id} style={{ backgroundColor: colors.surface1, borderRadius: 12, paddingLeft: 12, flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          {file && <Pressable accessibilityRole="button" onPress={() => {
            try { menu.openFile!(file.origin); close(); } catch (cause) { report(cause); }
          }} style={{ paddingTop: 12 }}>
            <Text numberOfLines={1} style={{ ...text, color: colors.accent, fontWeight: "600" }}>{item.title}</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" disabled={decoded.kind !== "editable"} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 }}
            onPress={() => { if (decoded.kind === "editable") menu.edit({ item, annotation: decoded.annotation }); }}>
            <View style={{ flex: 1, gap: 8 }}>
              <Text numberOfLines={2} style={{ ...text, color: colors.foregroundMuted, borderLeftWidth: 2, borderColor: colors.accent, paddingLeft: 8 }}>{original}</Text>
              <Text numberOfLines={3} style={text}>{decoded.kind === "editable" ? decoded.annotation.comment || copy.missing : decoded.reason}</Text>
            </View>
            {decoded.kind === "editable" && Icon && <Icon name="Pencil" size={16} color={colors.foregroundMuted} />}
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.remove + " " + item.title} onPress={remove}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          {Icon ? <Icon name="Trash2" size={17} color={colors.foregroundMuted} />
            : <Text style={{ color: colors.foregroundMuted, fontSize: 20 }}>×</Text>}
        </Pressable>
      </View>;
    })}
    {menu.merge && <Pressable accessibilityRole="button" style={{ padding: 12 }} onPress={menu.merge}>
      <Text style={{ ...text, color: colors.accent }}>{copy.mergeQuotes}</Text>
    </Pressable>}
  </ScrollView>;
}

// Desktop can also see legacy drafts and quotes added while a file tab is active.
export function installDesktopPills(client: PluginClientContext, language: SettingsLanguage) {
  const menus = new Map<string, DraftMenu>();
  const listeners = new Set<() => void>();
  const legacy = new Map<string, ReturnType<PluginClientContext["addComposerPill"]>>();
  const accents = document.createElement("style");
  document.head.append(accents);
  const rule = accents.sheet!;
  rule.insertRule("[data-paseo-quote],[data-paseo-quote-editor],[data-paseo-sent-quotes] {}");
  const palette = (rule.cssRules[0] as CSSStyleRule).style;
  function useMenu(id: string, theme: PluginTheme) {
    const { accent, accentForeground, statusDanger } = theme.colors;
    useLayoutEffect(() => {
      palette.setProperty("--paseo-quote-accent", accent);
      palette.setProperty("--paseo-quote-on-accent", accentForeground);
      palette.setProperty("--quote-danger", statusDanger);
    }, [accent, accentForeground, statusDanger]);
    const menu = useSyncExternalStore(subscribe, () => menus.get(id));
    const locale = useSyncExternalStore(language.subscribe, language.getSnapshot);
    return { menu, locale };
  }
  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
  function List({ agentId, theme, close }: Pick<PluginPopoverProps, "theme" | "close"> & { agentId: string }) {
    const { menu, locale } = useMenu(agentId, theme);
    if (!menu) return null;
    return <QuoteList theme={theme} locale={locale} close={close} menu={{ ...menu, edit(entry) {
      close();
      requestAnimationFrame(() => menu.edit(entry));
    } }} />;
  }
  const unregister = typeof client.addComposerPillItem !== "function" ? undefined : client.addComposerPillItem({
    id: "draft-notes", title: language.getSnapshot() === "zh" ? zh.notes : en.notes,
    Component({ agentId, openPopover, theme }) {
      const { menu, locale } = useMenu(agentId, theme);
      return <QuoteCount count={menu?.items.length ?? 0} locale={locale}
        open={() => openPopover(props => <List {...props} agentId={agentId} />)} />;
    },
  });
  return {
    set(agentId: string, menu?: DraftMenu) {
      if (menu) menus.set(agentId, menu);
      else menus.delete(agentId);
      for (const notify of listeners) notify();
      if (unregister) return;
      // Older desktop releases have only the per-agent registration.
      const pill = legacy.get(agentId);
      if (!menu) { pill?.remove(); legacy.delete(agentId); return; }
      const label = quoteCount(menu.items.length, language.getSnapshot());
      if (pill) { pill.update({ label, title: label }); return; }
      const workspaceId = decodeURIComponent(location.pathname.split("/workspace/")[1].split("/")[0]);
      legacy.set(agentId, client.addComposerPill({
        id: "draft-notes-" + agentId, workspaceId, agentId,
        button: { label, title: label, icon: "MessageSquareQuote", behavior: {
          kind: "popover", Content: props => <List {...props} agentId={agentId} />,
        } },
      }));
    },
    dispose() {
      unregister?.();
      for (const pill of legacy.values()) pill.remove();
      menus.clear(); legacy.clear(); listeners.clear(); accents.remove();
    },
  };
}
export type DraftPills = Pick<ReturnType<typeof installDesktopPills>, "set">;
