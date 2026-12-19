import type { PluginClientContext } from "@getpaseo/plugin/client";
import { installSelectionBar } from "./client/web";
import { createAnnotationPreferences } from "./client/annotation-preferences";
import { installAnnotationSettings } from "./client/annotation-settings";
import { createSettingsLanguage } from "./client/settings-language";
import { installPluginCardName } from "./client/plugin-card-name";

export default function contribute(client: PluginClientContext) {
  const preferences = createAnnotationPreferences(client);
  const language = createSettingsLanguage();
  const removeSettings = installAnnotationSettings(client, preferences, language);
  const removeBar = installSelectionBar(client, preferences, language);
  const removeCardName = installPluginCardName();
  return () => {
    removeCardName();
    removeBar();
    removeSettings(); language.dispose(); preferences.dispose();
  };
}
