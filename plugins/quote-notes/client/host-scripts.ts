// Discovery runs concurrently for the registry, language, drafts and views.
// Share each large bundle during startup, then release its source text.
const loading = new WeakMap<HTMLScriptElement, Promise<string>>();

export async function* hostScripts(signal: AbortSignal) {
  const base = new URL(window.location.href);
  for (const script of Array.from(document.scripts)) {
    if (signal.aborted) throw new Error("引用插件已关闭。");
    if (!script.src) continue;
    const url = new URL(script.src, base);
    if (url.protocol !== base.protocol || url.host !== base.host) continue;
    let task = loading.get(script);
    if (!task) {
      task = fetch(url.href, { signal }).then(response => response.ok ? response.text() : "")
        .finally(() => setTimeout(() => loading.delete(script), 1000));
      loading.set(script, task);
    }
    const source = await task;
    if (signal.aborted) throw new Error("引用插件已关闭。");
    if (source) yield source;
  }
}
