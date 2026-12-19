import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { installMobile } from "./client/mobile";
import { installSelectionBar } from "./client/web";
import { createAnnotationPreferences } from "./client/annotation-preferences";
import { installAnnotationSettings } from "./client/annotation-settings";
import { createSettingsLanguage } from "./client/settings-language";
import { installPluginCardName } from "./client/plugin-card-name";

export default function contribute(client: PluginClientContext) {
  const preferences = createAnnotationPreferences(client);
  const web = Platform.OS === "web";
  const language = web ? createSettingsLanguage() : {
    getSnapshot: () => /^zh/i.test(client.i18n?.locale ?? "") ? "zh" as const : "en" as const,
    subscribe: () => () => {}, dispose() {},
  };
  const removeSettings = installAnnotationSettings(client, preferences, language);
  const removeBar = web ? installSelectionBar(client, preferences, language) : installMobile(client, preferences);
  const removeCardName = web ? installPluginCardName() : undefined;
  return () => {
    removeCardName?.();
    removeBar();
    removeSettings(); language.dispose(); preferences.dispose();
  };
}
