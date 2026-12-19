import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { installMobile } from "./client/mobile";
import { installDesktopPills } from "./client/draft-pills";
import { installSelectionBar } from "./client/web";
import { createAnnotationPreferences } from "./client/annotation-preferences";
import { installAnnotationSettings } from "./client/annotation-settings";
import { createSettingsLanguage } from "./client/settings-language";

export default function contribute(client: PluginClientContext) {
  const preferences = createAnnotationPreferences(client);
  const web = Platform.OS === "web";
  const language = web ? createSettingsLanguage() : {
    getSnapshot: () => /^zh/i.test(client.i18n?.locale ?? "") ? "zh" as const : "en" as const,
    subscribe: () => () => {}, dispose() {},
  };
  const removeSettings = installAnnotationSettings(client, preferences, language);
  const pills = web ? installDesktopPills(client, language) : undefined;
  const removeBar = pills ? installSelectionBar(client, preferences, language, pills) : installMobile(client, preferences);
  return () => {
    removeBar();
    pills?.dispose();
    removeSettings(); language.dispose(); preferences.dispose();
  };
}
