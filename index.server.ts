import type { PluginServerContext } from "@getpaseo/plugin/server";
import { preferences } from "./shared/preferences";
import { mobileQuote } from "./shared/quote";
import { quoteSearch } from "./shared/quote-search";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(preferences);
  server.handle(quoteSearch, async ({ query }) => {
    if (!query.trim()) return { items: [] };
    const state = await settings.read();
    if (state.status !== "ready" || !state.values.chat) return { items: [] };
    return { items: [mobileQuote({ text: query, code: null }, "")] };
  });
  return () => {};
}
