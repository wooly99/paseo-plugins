import { hostScripts } from "./host-scripts";
import { z } from "zod";
import { currentHostId, resolveModuleIds, reason, type InstallationOwner, type StoreBinding } from "./host-draft-bridge";
import type { ExternalOrigin, ExternalSnapshot, WorkspaceIdentity } from "./external-origin";

const callable = z.custom<(...args: unknown[]) => unknown>((x) => typeof x === "function");
const nonempty = z.string().min(1);
const targetSchema = z.object({ kind: nonempty }).passthrough();
const tabSchema = z.object({ tabId: nonempty, target: targetSchema });
const workspaceRefSchema = z.object({ serverId: nonempty, workspaceId: nonempty });
const mapSchema = z.custom<Map<string, unknown>>((x) => x instanceof Map);
const directorySchema = z.object({ agents: mapSchema, agentDetails: mapSchema, workspaces: mapSchema }).passthrough();
const layoutSchema = z.object({ root: z.unknown(), focusedPaneId: z.string().nullable().optional(), parentTabIdByTabId: z.record(z.string(), z.string()).optional() }).passthrough();
const storeSchema = z.object({ layoutByWorkspace: z.record(z.string(), z.unknown()), sheetsByWorkspace: z.record(z.string(), z.array(z.object({ tab: tabSchema, parentTabId: z.string().nullable().optional() }).passthrough())) }).passthrough();
const SOURCE_MODULE_SIGNATURES = {
  routes: ["parseHostWorkspaceRouteFromPathname", "decodeWorkspaceIdFromPathSegment"],
  workspaceIdentity: ["normalizeWorkspaceOpaqueId", "resolveWorkspaceMapKeyByIdentity"],
  workspaceKey: ["buildWorkspaceTabPersistenceKey"],
  layout: ["useWorkspaceLayoutStore", "collectAllTabs", "findPaneById"],
  sessions: ["useSessionStore", "normalizeWorkspaceDescriptor"],
  pane: ["PaneProvider", "usePaneContext", "PaneFocusProvider"],
  keys: ["buildDraftStoreKey", "buildNewWorkspaceDraftKey"],
  opener: ["openWorkspaceTargetAtLocation", "openWorkspaceTargetBeside"],
  editor: ["EditorView", "Decoration", "ViewPlugin"],
};
function field(value: unknown, key: string): unknown { return value !== null && (typeof value === "object" || typeof value === "function") ? Reflect.get(value, key) : undefined; }
function functions(value: unknown, names: string[]) { return z.record(z.string(), callable).parse(Object.fromEntries(names.map((name) => [name, field(value, name)]))); }
function store(value: unknown) { return functions(value, ["getState", "subscribe"]); }
function visible(root: HTMLElement): boolean { return root.isConnected && root.getClientRects().length > 0 && !root.closest('[aria-hidden="true"]'); }
function sameTarget(a: unknown, b: unknown): boolean { return JSON.stringify(a) === JSON.stringify(b); }

export function readPaneContext(value: unknown, target = field(value, "target")) {
  // 0.22 nested the workspace reference. 0.23 moved target out of value.
  const workspace = workspaceRefSchema.safeParse(field(value, "workspace") ?? value);
  const tab = tabSchema.safeParse({ tabId: field(value, "tabId"), target });
  if (!workspace.success || !tab.success) throw new Error("无法确认文件所属的工作区或标签页，请重新打开文件后再试。");
  return { ...workspace.data, ...tab.data };
}

interface Fiber { type: unknown; stateNode: unknown; memoizedProps: unknown; child: unknown; sibling: unknown; return: unknown }
const fiberSchema = z.custom<Fiber>((value) => !!value && typeof value === "object" && "memoizedProps" in value && "return" in value);
function currentAncestors(root: HTMLElement): Fiber[] {
  const keys = Object.getOwnPropertyNames(root).filter((key) => key.startsWith("__reactFiber$"));
  if (keys.length !== 1) throw new Error("无法验证原文组件。");
  let seed = fiberSchema.parse(field(root, keys[0]));
  let depth = 0;
  while (seed.return) { if (++depth > 1000) throw new Error("原文组件层级异常。"); seed = fiberSchema.parse(seed.return); }
  const current = fiberSchema.parse(field(seed.stateNode, "current"));
  const stack = [{ fiber: current, ancestors: [] as Fiber[] }], seen = new Set<Fiber>();
  while (stack.length) {
    const entry = stack.pop(); if (!entry || seen.has(entry.fiber)) continue;
    seen.add(entry.fiber); if (seen.size > 100_000) throw new Error("原文组件数量异常。");
    if (entry.fiber.stateNode === root) return entry.ancestors;
    if (entry.fiber.sibling) stack.push({ fiber: fiberSchema.parse(entry.fiber.sibling), ancestors: entry.ancestors });
    if (entry.fiber.child) stack.push({ fiber: fiberSchema.parse(entry.fiber.child), ancestors: [...entry.ancestors, entry.fiber] });
  }
  throw new Error("无法确认原文所属标签。");
}
export interface ExternalOffer {
  readonly root: HTMLElement;
  readonly snapshot: ExternalSnapshot;
  readonly recipients: readonly StoreBinding[];
  readonly preferred: StoreBinding | null;
  readonly anchor: DOMRect;
  readonly validForAdd: () => boolean;
}
export type ExternalSelection = { kind: "offer"; offer: ExternalOffer } | { kind: "unavailable"; root: HTMLElement; reason: string } | null;
export interface SourceHost {
  observe(listener: (selection: ExternalSelection) => void): () => void;
  openFile(origin: ExternalOrigin): void;
  dispose(): void;
}

function createSourceHost(requireModule: (id: number) => unknown, source: string, installationOwner: InstallationOwner): SourceHost {
  const ids = resolveModuleIds(source, SOURCE_MODULE_SIGNATURES, ["editor", "opener"]);
  const routes = functions(requireModule(ids.routes), ["parseHostWorkspaceRouteFromPathname"]);
  const identity = functions(requireModule(ids.workspaceIdentity), ["resolveWorkspaceMapKeyByIdentity"]);
  const workspaceKeys = functions(requireModule(ids.workspaceKey), ["buildWorkspaceTabPersistenceKey"]);
  const layoutModule = requireModule(ids.layout), layout = functions(layoutModule, ["collectAllTabs", "findPaneById"]), layoutStore = store(field(layoutModule, "useWorkspaceLayoutStore"));
  const sessions = store(field(requireModule(ids.sessions), "useSessionStore"));
  const PaneProvider = callable.parse(field(requireModule(ids.pane), "PaneProvider"));
  const keys = functions(requireModule(ids.keys), ["buildDraftStoreKey"]);
  let disposed = false, contextRevision = 0;
  const scope = (context?: z.infer<typeof workspaceRefSchema>): WorkspaceIdentity => {
    const route = workspaceRefSchema.parse(routes.parseHostWorkspaceRouteFromPathname(window.location.pathname));
    if (route.serverId !== installationOwner.hostId) throw new Error("原文不属于当前插件主机。");
    const state = z.object({ sessions: z.record(z.string(), z.unknown()) }).parse(sessions.getState());
    const session = directorySchema.parse(state.sessions[route.serverId]);
    const workspaceId = nonempty.parse(identity.resolveWorkspaceMapKeyByIdentity({ workspaces: session.workspaces, workspaceId: route.workspaceId }));
    if (context && (context.serverId !== route.serverId || identity.resolveWorkspaceMapKeyByIdentity({ workspaces: session.workspaces, workspaceId: context.workspaceId }) !== workspaceId)) throw new Error("原文不属于当前工作区。");
    const workspaceKey = nonempty.parse(workspaceKeys.buildWorkspaceTabPersistenceKey({ serverId: route.serverId, workspaceId }));
    return { serverId: route.serverId, workspaceId, workspaceKey };
  };
  const directory = (workspace: WorkspaceIdentity) => {
    const state = z.object({ sessions: z.record(z.string(), z.unknown()) }).parse(sessions.getState());
    return directorySchema.parse(state.sessions[workspace.serverId]);
  };
  const tabs = (workspace: WorkspaceIdentity) => {
    const state = storeSchema.parse(layoutStore.getState()), tree = layoutSchema.parse(state.layoutByWorkspace[workspace.workspaceKey]);
    return { tabs: [...z.array(tabSchema).parse(layout.collectAllTabs(tree.root)), ...(state.sheetsByWorkspace[workspace.workspaceKey] ?? []).map((sheet) => sheet.tab)], parents: { ...tree.parentTabIdByTabId, ...Object.fromEntries((state.sheetsByWorkspace[workspace.workspaceKey] ?? []).filter((sheet) => sheet.parentTabId).map((sheet) => [sheet.tab.tabId, sheet.parentTabId])) } };
  };
  const focusHistory = new Map<string, string[]>();
  let lastFocus: string | null = null;
  const sampleFocus = () => {
    if (disposed) return;
    try {
      const workspace = scope(), state = storeSchema.parse(layoutStore.getState());
      const tree = layoutSchema.parse(state.layoutByWorkspace[workspace.workspaceKey]);
      const pane = z.object({ focusedTabId: z.string().nullable() }).nullable().parse(layout.findPaneById(tree.root, tree.focusedPaneId));
      const tab = pane && z.array(tabSchema).parse(layout.collectAllTabs(tree.root)).find((item) => item.tabId === pane.focusedTabId);
      const agentId = tab?.target.kind === "agent" ? nonempty.parse(field(tab.target, "agentId")) : null;
      const focus = JSON.stringify([workspace.workspaceKey, pane?.focusedTabId ?? null, agentId]);
      if (focus === lastFocus) return;
      lastFocus = focus;
      if (!agentId) return;
      const history = focusHistory.get(workspace.workspaceKey) ?? [];
      focusHistory.set(workspace.workspaceKey, [agentId, ...history.filter((id) => id !== agentId)]);
    } catch { lastFocus = null; }
  };
  const unlayoutContext = callable.parse(layoutStore.subscribe(() => { contextRevision++; sampleFocus(); }));
  const unsessionContext = callable.parse(sessions.subscribe(() => { contextRevision++; }));
  let routePathname = window.location.pathname;
  const reconcileRoute = () => {
    if (window.location.pathname !== routePathname) { routePathname = window.location.pathname; contextRevision++; }
    sampleFocus();
  };
  window.addEventListener("popstate", reconcileRoute);
  window.addEventListener("hashchange", reconcileRoute);
  sampleFocus();
  const contextFor = (root: HTMLElement) => {
    const providers = currentAncestors(root).filter((fiber) => fiber.type === PaneProvider);
    if (providers.length !== 1) throw new Error("原文所属标签不明确。");
    const props = providers[0].memoizedProps;
    const context = readPaneContext(field(props, "value"), field(props, "target")), workspace = scope(context);
    const tab = tabs(workspace).tabs.find((candidate) => candidate.tabId === context.tabId);
    if (!tab || !sameTarget(tab.target, context.target)) throw new Error("原文标签已切换。");
    return { context, workspace };
  };
  const scopeValid = (workspace: WorkspaceIdentity) => {
    try { return !disposed && sameTarget(scope(), workspace); } catch { return false; }
  };
  const sourceGuard = (root: HTMLElement, captured: ReturnType<typeof contextFor>) => {
    let checkedRevision = -1, current = false;
    return () => {
      if (!visible(root) || !scopeValid(captured.workspace)) return false;
      if (checkedRevision !== contextRevision) {
        checkedRevision = contextRevision;
        try { current = sameTarget(contextFor(root), captured); } catch { current = false; }
      }
      return current;
    };
  };
  const recipients = (root: HTMLElement, captured: ReturnType<typeof contextFor>) => {
    const { workspace, context } = captured, session = directory(workspace), sourceTabs = tabs(workspace);
    const agents = new Map([...session.agentDetails, ...session.agents]);
    const result: StoreBinding[] = [];
    for (const [agentId, raw] of agents) {
      const agent = z.object({ workspaceId: nonempty, title: z.string().nullable().optional(), name: z.string().nullable().optional() }).passthrough().safeParse(raw);
      if (!agent.success || identity.resolveWorkspaceMapKeyByIdentity({ workspaces: session.workspaces, workspaceId: agent.data.workspaceId }) !== workspace.workspaceId) continue;
      const draftKey = nonempty.parse(keys.buildDraftStoreKey({ serverId: workspace.serverId, agentId }));
      const pane = root.closest('[data-testid^="workspace-pane-"]');
      const binding: StoreBinding = { kind: "store", hostId: workspace.serverId, agentId, draftKey, label: agent.data.title || agent.data.name || agentId, anchor: root, pane: pane instanceof HTMLElement ? pane : root,
        validate: () => {
          if (!scopeValid(workspace)) return false;
          const latest = directory(workspace), current = latest.agents.get(agentId) ?? latest.agentDetails.get(agentId);
          return field(current, "workspaceId") !== undefined && identity.resolveWorkspaceMapKeyByIdentity({ workspaces: latest.workspaces, workspaceId: field(current, "workspaceId") }) === workspace.workspaceId
            && keys.buildDraftStoreKey({ serverId: workspace.serverId, agentId }) === draftKey;
        } };
      result.push(binding);
    }
    const parentId = sourceTabs.parents[context.tabId], parent = sourceTabs.tabs.find((tab) => tab.tabId === parentId);
    result.sort((a, b) => a.agentId < b.agentId ? -1 : a.agentId > b.agentId ? 1 : 0);
    const history = (focusHistory.get(workspace.workspaceKey) ?? []).filter((id) => result.some((binding) => binding.agentId === id));
    focusHistory.set(workspace.workspaceKey, history);
    const recent = result.find((binding) => binding.agentId === history[0]);
    const parentBinding = parent?.target.kind === "agent" ? result.find((binding) => binding.agentId === field(parent.target, "agentId")) : undefined;
    const preferred = recent ?? parentBinding ?? result[0] ?? null;
    return { recipients: result, preferred };
  };
  const captureFile = (root: HTMLElement): ExternalSelection => {
    const preview = root.querySelector<HTMLElement>('[data-testid="markdown-preview-frame"]');
    const selection = window.getSelection();
    const range = selection?.rangeCount === 1 && !selection.isCollapsed ? selection.getRangeAt(0).cloneRange() : null;
    const fileInfo = () => {
      const captured = contextFor(root);
      if (captured.context.target.kind !== "file") throw new Error("原文文件标签无法验证。");
      const file = { requestedPath: nonempty.parse(captured.context.target.path) };
      return { captured, file, workspace: captured.workspace };
    };
    const isPreview = preview && visible(preview) && range && preview.contains(range.startContainer) && preview.contains(range.endContainer);
    if (isPreview) {
      const text = range.toString();
      if (!text.trim()) return null;
      const { file, workspace, captured } = fileInfo();
      const snapshot: ExternalSnapshot = { text, title: `${file.requestedPath} · Markdown`, origin: { kind: "markdown", workspace, file } };
      const anchor = range.getClientRects()[0] ?? range.getBoundingClientRect();
      return offer(captured, snapshot, anchor);
    }
    const editor = root.querySelector<HTMLElement>('[data-testid="file-source-editor"]');
    const cm = editor?.querySelector(".cm-content, .cm-editor");
    if (!cm || !editor || !visible(editor)) return null;
    if (ids.editor === undefined) throw new Error("未找到文本编辑器接口。");
    const EditorView = field(requireModule(ids.editor), "EditorView");
    const view = callable.parse(field(EditorView, "findFromDOM")).call(EditorView, cm);
    const state = field(view, "state"), doc = field(state, "doc");
    const { ranges, main: { from, to } } = z.object({
      ranges: z.array(z.unknown()), main: z.object({ from: z.number(), to: z.number() }),
    }).parse(field(state, "selection"));
    if (from === to) return null;
    if (ranges.length !== 1) throw new Error("请一次选择一个连续区域。");
    const { file, workspace, captured } = fileInfo();
    const text = z.string().parse(callable.parse(field(doc, "sliceString")).call(doc, from, to));
    const lineAt = (pos: number) => z.object({ number: z.number() }).parse(callable.parse(field(doc, "lineAt")).call(doc, pos)).number;
    const lineStart = lineAt(from), lineEnd = lineAt(to - 1);
    const lines = lineStart === lineEnd ? String(lineStart) : `${lineStart}-${lineEnd}`;
    const snapshot: ExternalSnapshot = { text, title: `${file.requestedPath}:${lines}`, origin: { kind: "file", workspace, file, lineStart, lineEnd } };
    const coords = z.object({ left: z.number(), top: z.number(), bottom: z.number() }).nullable().parse(
      callable.parse(field(view, "coordsAtPos")).call(view, from));
    const anchor = coords ? DOMRect.fromRect({ x: coords.left, y: coords.top, height: coords.bottom - coords.top }) : editor.getBoundingClientRect();
    return offer(captured, snapshot, anchor);

    function offer(captured: ReturnType<typeof contextFor>, snapshot: ExternalSnapshot, anchor: DOMRect): ExternalSelection {
      return { kind: "offer", offer: { root, anchor, snapshot, ...recipients(root, captured), validForAdd: sourceGuard(root, captured) } };
    }
  };

  // Compatibility with desktop releases predating the workspace layout API.
  const openFile = (origin: ExternalOrigin) => {
    const workspace = scope(origin.workspace);
    const target = { kind: "file", path: origin.file.requestedPath,
      ...(origin.kind === "file" && { lineStart: origin.lineStart, lineEnd: origin.lineEnd }) };
    if (ids.opener === undefined) throw new Error("未找到文件打开接口。");
    functions(requireModule(ids.opener), ["openWorkspaceTargetAtLocation"])
      .openWorkspaceTargetAtLocation({ workspaceKey: workspace.workspaceKey, target, location: "main" });
  };
  const rootFor = (target?: EventTarget | null): HTMLElement | null => {
    const element = target instanceof HTMLElement ? target : target instanceof Node ? target.parentElement : null;
    return element?.closest<HTMLElement>('[data-testid="workspace-file-pane"]') ?? null;
  };
  const capture = (root: HTMLElement): ExternalSelection => {
    if (disposed) return null;
    reconcileRoute();
    if (currentHostId(window.location.href) !== installationOwner.hostId) return null;
    if (!visible(root)) return null;
    try {
      return captureFile(root);
    } catch (error) { return { kind: "unavailable", root, reason: reason(error) }; }
  };
  const cleanups = new Set<() => void>();
  return {
    openFile,
    observe(listener) {
      let frame = 0;
      const publish = (event: Event) => {
        if (event instanceof KeyboardEvent && event.key === "Escape") return;
        const root = rootFor(event.target);
        if (!root || disposed) return;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => listener(capture(root)));
      };
      document.addEventListener("pointerup", publish, true);
      document.addEventListener("keyup", publish, true);
      const cleanup = () => {
        cancelAnimationFrame(frame);
        document.removeEventListener("pointerup", publish, true);
        document.removeEventListener("keyup", publish, true);
        cleanups.delete(cleanup);
      };
      cleanups.add(cleanup); return cleanup;
    },
    dispose() { disposed = true; unlayoutContext(); unsessionContext(); window.removeEventListener("popstate", reconcileRoute); window.removeEventListener("hashchange", reconcileRoute); focusHistory.clear(); for (const cleanup of cleanups) cleanup(); },
  };
}

export async function discoverSourceHost({ owner, signal }: { owner: InstallationOwner; signal: AbortSignal }): Promise<SourceHost> {
  const runtime = z.object({ __r: callable }).parse(globalThis);
  let editorSource = "";
  for await (const source of hostScripts(signal)) {
    // Paseo 0.22 loads CodeMirror in a shared script before the workspace bundle.
    if (!source.includes("useWorkspaceLayoutStore")) {
      if (source.includes("EditorView")) editorSource = source;
      continue;
    }
    // In 0.23 Metro loads the file pane on demand and removes its script
    // tag. Resolve CodeMirror from that same bundle, without executing it.
    const pane = source.match(/"(\/_expo\/static\/js\/web\/pane-[\w-]+\.js)"/)?.[1];
    if (pane && !editorSource) {
      const response = await fetch(pane, { signal }).catch(() => null);
      if (signal.aborted) throw new Error("引用插件已关闭。");
      if (response?.ok) editorSource = await response.text();
    }
    return createSourceHost((id) => runtime.__r(id), editorSource + source, owner);
  }
  throw new Error("未找到工作区原文选择接口。");
}
