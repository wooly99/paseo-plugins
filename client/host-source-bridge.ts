import { z } from "zod";
import { currentHostId, resolveModuleIds, reason, type InstallationOwner, type StoreBinding } from "./host-draft-bridge";
import { fingerprint, type ExternalSnapshot, type FileIdentity, type WorkspaceIdentity } from "./external-origin";
import type { ExternalLiveSource, SourceGeometry } from "./quote-sources";

const callable = z.custom<(...args: unknown[]) => unknown>((x) => typeof x === "function");
const nonempty = z.string().min(1);
const targetSchema = z.object({ kind: nonempty }).passthrough();
const tabSchema = z.object({ tabId: nonempty, target: targetSchema });
const workspaceRefSchema = z.object({ serverId: nonempty, workspaceId: nonempty });
const mapSchema = z.custom<Map<string, unknown>>((x) => x instanceof Map);
const directorySchema = z.object({ agents: mapSchema, agentDetails: mapSchema, workspaces: mapSchema }).passthrough();
const layoutSchema = z.object({ root: z.unknown(), focusedPaneId: z.string().nullable().optional(), parentTabIdByTabId: z.record(z.string(), z.string()).optional() }).passthrough();
const storeSchema = z.object({ layoutByWorkspace: z.record(z.string(), z.unknown()), sheetsByWorkspace: z.record(z.string(), z.array(z.object({ tab: tabSchema, parentTabId: z.string().nullable().optional() }).passthrough())) }).passthrough();
export const SOURCE_MODULE_SIGNATURES = {
  routes: ["parseHostWorkspaceRouteFromPathname", "decodeWorkspaceIdFromPathSegment"],
  workspaceIdentity: ["normalizeWorkspaceOpaqueId", "resolveWorkspaceMapKeyByIdentity"],
  workspaceKey: ["buildWorkspaceTabPersistenceKey"],
  workspaceSelectors: ["selectWorkspaceDirectory", "selectWorkspaceExists"],
  layout: ["useWorkspaceLayoutStore", "collectAllTabs", "findPaneById"],
  sessions: ["useSessionStore", "normalizeWorkspaceDescriptor"],
  pane: ["PaneProvider", "usePaneContext", "PaneFocusProvider"],
  keys: ["buildDraftStoreKey", "buildNewWorkspaceDraftKey"],
};
const CAPABILITIES = {
  paths: { paths: ["normalizeWorkspaceFileLocation", "resolveWorkspaceFilePaths", "createWorkspaceFileTabTarget"] },
  opener: { opener: ["openWorkspaceTargetAtLocation", "openWorkspaceTargetBeside"] },
  editor: { editor: ["EditorView", "Decoration", "ViewPlugin"] },
};
function field(value: unknown, key: string): unknown { return value !== null && (typeof value === "object" || typeof value === "function") ? Reflect.get(value, key) : undefined; }
function functions(value: unknown, names: string[]) { return z.record(z.string(), callable).parse(Object.fromEntries(names.map((name) => [name, field(value, name)]))); }
function store(value: unknown) { return functions(value, ["getState", "subscribe"]); }
function visible(root: HTMLElement): boolean { return root.isConnected && root.getClientRects().length > 0 && !root.closest('[aria-hidden="true"]'); }
function sameTarget(a: unknown, b: unknown): boolean { return JSON.stringify(a) === JSON.stringify(b); }

export function readPaneContext(value: unknown) {
  // Paseo 0.22 nests the workspace reference. Older panes expose both IDs directly.
  const workspace = workspaceRefSchema.safeParse(field(value, "workspace") ?? value);
  const tab = tabSchema.safeParse(value);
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
  readonly label: string;
  readonly selectionToken: object;
  readonly root: HTMLElement;
  readonly snapshot: Promise<ExternalSnapshot>;
  readonly recipients: readonly StoreBinding[];
  readonly preferred: StoreBinding | null;
  readonly source: ExternalLiveSource;
  readonly validForAdd: () => boolean;
}
export type ExternalSelection = { kind: "offer"; offer: ExternalOffer } | { kind: "unavailable"; root: HTMLElement; reason: string } | null;
export interface SourceHost {
  capture(target?: EventTarget | null): ExternalSelection;
  observe(listener: (selection: ExternalSelection) => void): () => void;
  reveal(snapshot: ExternalSnapshot): Promise<{ kind: "highlighted" } | { kind: "opened"; reason: string } | { kind: "unavailable"; reason: string }>;
  dispose(): void;
}

export function createSourceHost(requireModule: (id: number) => unknown, source: string, installationOwner: InstallationOwner): SourceHost {
  const ids = resolveModuleIds(source, SOURCE_MODULE_SIGNATURES);
  const routes = functions(requireModule(ids.routes), ["parseHostWorkspaceRouteFromPathname"]);
  const identity = functions(requireModule(ids.workspaceIdentity), ["resolveWorkspaceMapKeyByIdentity"]);
  const workspaceKeys = functions(requireModule(ids.workspaceKey), ["buildWorkspaceTabPersistenceKey"]);
  const selectors = functions(requireModule(ids.workspaceSelectors), ["selectWorkspaceDirectory"]);
  const layoutModule = requireModule(ids.layout), layout = functions(layoutModule, ["collectAllTabs", "findPaneById"]), layoutStore = store(field(layoutModule, "useWorkspaceLayoutStore"));
  const sessions = store(field(requireModule(ids.sessions), "useSessionStore"));
  const PaneProvider = callable.parse(field(requireModule(ids.pane), "PaneProvider"));
  const keys = functions(requireModule(ids.keys), ["buildDraftStoreKey"]);
  const capabilities = new Map<string, unknown>();
  const capability = (name: keyof typeof CAPABILITIES): Record<string, number> => {
    if (!capabilities.has(name)) {
      try { capabilities.set(name, resolveModuleIds(source, CAPABILITIES[name])); } catch (error) { capabilities.set(name, error); }
    }
    const value = capabilities.get(name); if (value instanceof Error) throw value;
    return z.record(z.string(), z.number()).parse(value);
  };
  const pathFunctions = () => functions(requireModule(capability("paths").paths), ["resolveWorkspaceFilePaths", "normalizeWorkspaceFileLocation", "createWorkspaceFileTabTarget"]);
  let disposed = false, contextRevision = 0;
  const scope = (context?: z.infer<typeof workspaceRefSchema>): WorkspaceIdentity => {
    const route = workspaceRefSchema.parse(routes.parseHostWorkspaceRouteFromPathname(window.location.pathname));
    if (route.serverId !== installationOwner.hostId) throw new Error("原文不属于当前插件主机。");
    const state = z.object({ sessions: z.record(z.string(), z.unknown()) }).parse(sessions.getState());
    const session = directorySchema.parse(state.sessions[route.serverId]);
    const workspaceId = nonempty.parse(identity.resolveWorkspaceMapKeyByIdentity({ workspaces: session.workspaces, workspaceId: route.workspaceId }));
    if (context && (context.serverId !== route.serverId || identity.resolveWorkspaceMapKeyByIdentity({ workspaces: session.workspaces, workspaceId: context.workspaceId }) !== workspaceId)) throw new Error("原文不属于当前工作区。");
    const workspaceKey = nonempty.parse(workspaceKeys.buildWorkspaceTabPersistenceKey({ serverId: route.serverId, workspaceId }));
    const root = nonempty.parse(selectors.selectWorkspaceDirectory(state, route.serverId, workspaceId));
    return { serverId: route.serverId, workspaceId, workspaceKey, root };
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
    const context = readPaneContext(field(providers[0].memoizedProps, "value")), workspace = scope(context);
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
  const fileIdentity = (path: unknown, workspace: WorkspaceIdentity): FileIdentity => {
    const requestedPath = nonempty.parse(path), resolved = z.object({ absolutePath: nonempty, relativePath: z.string().nullable() }).nullable().parse(pathFunctions().resolveWorkspaceFilePaths({ path: requestedPath, workspaceRoot: workspace.root }));
    return { requestedPath, absolutePath: resolved?.absolutePath ?? null, relativePath: resolved?.relativePath ?? null };
  };
  const geometry = (root: HTMLElement): SourceGeometry => {
    if (!visible(root)) return { kind: "unavailable" };
    const r = root.getBoundingClientRect(), left = Math.max(0, r.left), right = Math.min(innerWidth, r.right), top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
    return right > left && bottom > top ? { kind: "visible", rects: [new DOMRect(left, top, right - left, Math.min(22, bottom - top))], bounds: { left, right, top, bottom } } : { kind: "offscreen" };
  };
  const selections = new WeakMap<HTMLElement, { evidence: readonly unknown[]; token: object }>();
  const makeOffer = (root: HTMLElement, captured: ReturnType<typeof contextFor>, evidence: readonly unknown[], snapshot: Promise<ExternalSnapshot>, valid: () => boolean, liveGeometry: () => SourceGeometry, reveal: ExternalLiveSource["reveal"]): ExternalSelection => {
    void snapshot.catch(() => {});
    const identity = [captured.workspace.workspaceKey, captured.context.tabId, JSON.stringify(captured.context.target), ...evidence];
    const previous = selections.get(root);
    const selectionToken = previous && identity.length === previous.evidence.length && identity.every((value, index) => Object.is(value, previous.evidence[index])) ? previous.token : {};
    selections.set(root, { evidence: identity, token: selectionToken });
    return { kind: "offer", offer: { root, selectionToken, label: captured.context.target.kind, snapshot, ...recipients(root, captured), validForAdd: valid, source: { valid, geometry: () => { try { return liveGeometry(); } catch { return { kind: "unavailable" }; } }, reveal } } };
  };

  const fileContext = (root: HTMLElement) => {
    const captured = contextFor(root), valid = sourceGuard(root, captured), { context, workspace } = captured;
    if (context.target.kind !== "file") throw new Error("原文文件标签无法验证。");
    const file = fileIdentity(field(context.target, "path"), workspace);
    return { captured, valid, context, workspace, file };
  };
  const captureFile = (root: HTMLElement): ExternalSelection => {
    const preview = root.querySelector<HTMLElement>('[data-testid="markdown-preview-frame"]');
    const selection = window.getSelection();
    const range = selection?.rangeCount === 1 && !selection.isCollapsed ? selection.getRangeAt(0).cloneRange() : null;
    if (!preview || !visible(preview) || !range || !preview.contains(range.startContainer) || !preview.contains(range.endContainer)) {
      const editorRoot = root.querySelector<HTMLElement>('[data-testid="file-source-editor"]');
      if (!editorRoot || !visible(editorRoot)) return null;
      const moduleIds = capability("editor"), EditorView = field(requireModule(moduleIds.editor), "EditorView"), find = callable.parse(field(EditorView, "findFromDOM"));
      const cm = editorRoot.querySelector(".cm-content") ?? editorRoot.querySelector(".cm-editor");
      if (!cm) return null;
      const view = find.call(EditorView, cm);
      const read = () => {
        const state = z.object({ selection: z.object({ ranges: z.array(z.unknown()), main: z.object({ from: z.number().int(), to: z.number().int() }) }) }).passthrough().parse(field(view, "state"));
        const doc = field(field(view, "state"), "doc"), slice = callable.parse(field(doc, "sliceString")), lineAt = callable.parse(field(doc, "lineAt")), toString = callable.parse(field(doc, "toString"));
        return { state, doc, slice, lineAt, content: z.string().parse(toString.call(doc)) };
      };
      const { state, doc, slice, lineAt, content } = read(), { from, to } = state.selection.main;
      if (state.selection.ranges.length !== 1) throw new Error("暂不支持多个不连续的代码选区。");
      if (from === to) return null;
      const { captured, valid, context, workspace, file } = fileContext(root);
      const text = z.string().parse(slice.call(doc, from, to)), lineStart = z.object({ number: z.number().int().positive() }).parse(lineAt.call(doc, from)).number, lineEnd = z.object({ number: z.number().int().positive() }).parse(lineAt.call(doc, to - 1)).number;
      const snapshot = fingerprint(content).then((version): ExternalSnapshot => ({ text, title: `${file.requestedPath}:${lineStart}-${lineEnd}`, origin: { kind: "file", workspace, tabId: context.tabId, file, from, to, lineStart, lineEnd, version } }));
      const sourceValid = () => valid() && field(view, "dom") instanceof HTMLElement && root.contains(z.instanceof(HTMLElement).parse(field(view, "dom")));
      const exact = () => { try { return sourceValid() && read().content === content; } catch { return false; } };
      const editorGeometry = () => {
        if (!exact()) return { kind: "unavailable" } satisfies SourceGeometry;
        const coords = callable.parse(field(view, "coordsAtPos")), a = coords.call(view, from), b = coords.call(view, to), bounds = geometry(root);
        if (bounds.kind !== "visible" || !a || !b) return geometry(root);
        const pa = z.object({ left: z.number(), top: z.number(), bottom: z.number() }).parse(a), pb = z.object({ right: z.number(), top: z.number(), bottom: z.number() }).parse(b);
        const top = Math.max(pa.top, bounds.bounds.top), bottom = Math.min(pb.bottom, bounds.bounds.bottom);
        return bottom > top ? { ...bounds, rects: [new DOMRect(Math.max(bounds.bounds.left, pa.left), top, Math.max(1, Math.min(bounds.bounds.right, pb.right) - pa.left), bottom - top)] } : { kind: "offscreen" } satisfies SourceGeometry;
      };
      return makeOffer(root, captured, [view, doc, from, to], snapshot, sourceValid, editorGeometry, async () => {
        if (!exact()) return { kind: "unavailable", reason: "文件内容或编辑器已变化，原文位置不可用。" };
        const dispatch = callable.parse(field(view, "dispatch")); dispatch.call(view, { selection: { anchor: from, head: to }, scrollIntoView: true });
        return { kind: "highlighted" };
      });
    }
    const text = range.toString(); if (!text.length) return null;
    const { captured, valid, context, workspace, file } = fileContext(root);
    const content = preview.textContent ?? "", start = range.startContainer, end = range.endContainer, startOffset = range.startOffset, endOffset = range.endOffset;
    const exact = () => valid() && preview.textContent === content && range.startContainer === start && range.endContainer === end && range.startOffset === startOffset && range.endOffset === endOffset && range.toString() === text;
    const snapshot = fingerprint(content).then((version): ExternalSnapshot => ({ text, title: `${file.requestedPath} · Markdown`, origin: { kind: "markdown", workspace, tabId: context.tabId, file, version } }));
    const markdownGeometry = (): SourceGeometry => {
      if (!exact()) return { kind: "unavailable" };
      const bounds = geometry(preview); if (bounds.kind !== "visible") return bounds;
      const pane = root.getBoundingClientRect();
      let left = Math.max(bounds.bounds.left, pane.left), right = Math.min(bounds.bounds.right, pane.right), top = Math.max(bounds.bounds.top, pane.top), bottom = Math.min(bounds.bounds.bottom, pane.bottom);
      for (let ancestor: HTMLElement | null = preview; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor), rect = ancestor.getBoundingClientRect();
        if (style.overflowX !== "visible") { left = Math.max(left, rect.left + ancestor.clientLeft); right = Math.min(right, rect.left + ancestor.clientLeft + ancestor.clientWidth); }
        if (style.overflowY !== "visible") { top = Math.max(top, rect.top + ancestor.clientTop); bottom = Math.min(bottom, rect.top + ancestor.clientTop + ancestor.clientHeight); }
      }
      if (right <= left || bottom <= top) return { kind: "offscreen" };
      const rects = Array.from(range.getClientRects(), (rect) => {
        const x = Math.max(left, rect.left), y = Math.max(top, rect.top);
        return new DOMRect(x, y, Math.min(right, rect.right) - x, Math.min(bottom, rect.bottom) - y);
      }).filter((rect) => rect.width > 0 && rect.height > 0);
      return rects.length ? { kind: "visible", rects, bounds: { left, right, top, bottom } } : { kind: "offscreen" };
    };
    return makeOffer(root, captured, [preview, content, start, end, startOffset, endOffset], snapshot, valid, markdownGeometry, async () => {
      if (!exact()) return { kind: "unavailable", reason: "Markdown 预览已变化，原文位置不可用。" };
      const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
      for (let ancestor = preview.parentElement; ancestor && root.contains(ancestor); ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor), rect = ancestor.getBoundingClientRect(), selected = range.getBoundingClientRect();
        if (/auto|scroll/.test(style.overflowY) && ancestor.scrollHeight > ancestor.clientHeight) ancestor.scrollTop += selected.top - rect.top - ancestor.clientTop - Math.min(40, ancestor.clientHeight / 4);
        if (/auto|scroll/.test(style.overflowX) && ancestor.scrollWidth > ancestor.clientWidth) ancestor.scrollLeft += selected.left - rect.left - ancestor.clientLeft;
      }
      return markdownGeometry().kind === "visible" ? { kind: "highlighted" } : { kind: "unavailable", reason: "Markdown 原文仍在预览可见区域外。" };
    });
  };

  const reveal: SourceHost["reveal"] = async (snapshot) => {
    const { origin } = snapshot;
    if (!scopeValid(origin.workspace)) return { kind: "unavailable", reason: "请返回原工作区后定位原文。" };
    if (origin.kind === "file") {
      for (const root of document.querySelectorAll<HTMLElement>('[data-testid="workspace-file-pane"]')) {
        try {
          const current = contextFor(root);
          if (!visible(root) || current.context.target.kind !== "file" || !sameTarget(current.workspace, origin.workspace) || field(current.context.target, "path") !== origin.file.requestedPath) continue;
          const cm = root.querySelector(".cm-content"); if (!cm) continue;
          const id = capability("editor"), EditorView = field(requireModule(id.editor), "EditorView"), find = callable.parse(field(EditorView, "findFromDOM")), view = find.call(EditorView, cm), doc = field(field(view, "state"), "doc");
          const content = z.string().parse(callable.parse(field(doc, "toString")).call(doc));
          if ((await fingerprint(content)).digest !== origin.version.digest || !scopeValid(origin.workspace) || field(field(view, "state"), "doc") !== doc || !visible(root) || !root.contains(z.instanceof(HTMLElement).parse(field(view, "dom")))) continue;
          if (field(contextFor(root).context.target, "path") !== origin.file.requestedPath) continue;
          if (z.string().parse(callable.parse(field(doc, "sliceString")).call(doc, origin.from, origin.to)) !== snapshot.text) continue;
          callable.parse(field(view, "dispatch")).call(view, { selection: { anchor: origin.from, head: origin.to }, scrollIntoView: true });
          return { kind: "highlighted" };
        } catch { continue; }
      }
    }
    if (!scopeValid(origin.workspace)) return { kind: "unavailable", reason: "工作区已切换。" };
    const target = pathFunctions().createWorkspaceFileTabTarget(pathFunctions().normalizeWorkspaceFileLocation({ path: origin.file.requestedPath }));
    if (!target) return { kind: "unavailable", reason: "原文路径无法验证。" };
    const opened = functions(requireModule(capability("opener").opener), ["openWorkspaceTargetAtLocation"]).openWorkspaceTargetAtLocation({ workspaceKey: origin.workspace.workspaceKey, target, location: "main" });
    return typeof opened === "string" && opened.length ? { kind: "opened", reason: "已打开文件，原文位置未验证。" } : { kind: "unavailable", reason: "无法打开原文标签。" };
  };
  const rootFor = (target?: EventTarget | null): HTMLElement | null => {
    const element = target instanceof HTMLElement ? target : target instanceof Node ? target.parentElement : null;
    return element?.closest<HTMLElement>('[data-testid="workspace-file-pane"]') ?? null;
  };
  const capture: SourceHost["capture"] = (target) => {
    if (disposed) return null;
    reconcileRoute();
    if (currentHostId(window.location.href) !== installationOwner.hostId) return null;
    const root = rootFor(target === undefined ? window.getSelection()?.anchorNode : target);
    if (!root || !visible(root)) return null;
    try {
      return captureFile(root);
    } catch (error) { return { kind: "unavailable", root, reason: reason(error) }; }
  };
  const cleanups = new Set<() => void>();
  return {
    capture, reveal,
    observe(listener) {
      let frame = 0, scanFrame = 0, activeRoot: HTMLElement | null = null, stopped = false;
      let lastSelection: ExternalSelection = null, refreshPending = false;
      const publish = (target?: EventTarget | null, refresh = true) => {
        if (stopped || disposed) return;
        if (target) activeRoot = rootFor(target);
        refreshPending ||= refresh;
        cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
          frame = 0; if (stopped) return;
          if (refreshPending) lastSelection = capture(activeRoot);
          refreshPending = false; listener(lastSelection);
        });
      };
      const scan = () => {
        scanFrame = 0; reconcileRoute();
        if (activeRoot && (!visible(activeRoot) || lastSelection?.kind === "offer" && !lastSelection.offer.validForAdd())) { activeRoot = null; lastSelection = null; listener(null); }
      };
      const scheduleScan = () => { if (!scanFrame && !stopped) scanFrame = requestAnimationFrame(scan); };
      const ignored = (target: EventTarget | null) => target instanceof Element && !!target.closest('[data-paseo-quote],[data-paseo-quote-editor],[data-paseo-quote-preview],[data-paseo-quote-source]');
      const pointer = (event: Event) => { if (!ignored(event.target)) publish(event.target); };
      const selection = () => { if (!ignored(document.activeElement) && rootFor(window.getSelection()?.anchorNode)) publish(window.getSelection()?.anchorNode); };
      const viewport = () => { scheduleScan(); if (activeRoot) publish(activeRoot, false); };
      const observer = new MutationObserver((records) => { if (records.some((entry) => { const target = entry.target instanceof Element ? entry.target : entry.target.parentElement; return target && !target.closest("[data-paseo-quote],[data-paseo-quote-chip],[data-paseo-quote-source],[data-paseo-quote-editor],[data-paseo-quote-preview]"); })) scheduleScan(); }); observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "aria-hidden"] });
      const unlayout = callable.parse(layoutStore.subscribe(scheduleScan)), unsession = callable.parse(sessions.subscribe(scheduleScan));
      document.addEventListener("pointerup", pointer, true); document.addEventListener("keyup", pointer, true); document.addEventListener("selectionchange", selection);
      window.addEventListener("resize", viewport); window.addEventListener("scroll", viewport, true); scheduleScan();
      const cleanup = () => {
        if (stopped) return; stopped = true; cancelAnimationFrame(frame); cancelAnimationFrame(scanFrame); observer.disconnect();
        unlayout(); unsession();
        document.removeEventListener("pointerup", pointer, true); document.removeEventListener("keyup", pointer, true); document.removeEventListener("selectionchange", selection);
        window.removeEventListener("resize", viewport); window.removeEventListener("scroll", viewport, true); cleanups.delete(cleanup);
      };
      cleanups.add(cleanup); return cleanup;
    },
    dispose() { disposed = true; unlayoutContext(); unsessionContext(); window.removeEventListener("popstate", reconcileRoute); window.removeEventListener("hashchange", reconcileRoute); focusHistory.clear(); for (const cleanup of cleanups) cleanup(); },
  };
}

export async function discoverSourceHost({ owner, signal }: { owner: InstallationOwner; signal: AbortSignal }): Promise<SourceHost> {
  const runtime = z.object({ __r: callable }).parse(globalThis), base = new URL(window.location.href);
  const urls = Array.from(document.scripts).flatMap((script) => { if (!script.src) return []; const url = new URL(script.src, base); return url.host === base.host && url.protocol === base.protocol ? [url.href] : []; });
  let editorSource = "";
  for (const url of urls) {
    const response = await fetch(url, { signal }); if (!response.ok) continue;
    const source = await response.text(); if (signal.aborted) throw new Error("注释插件已关闭。");
    // Paseo 0.22 loads CodeMirror in a shared script before the workspace bundle.
    if (!source.includes("useWorkspaceLayoutStore")) {
      if (source.includes("EditorView")) editorSource = source;
      continue;
    }
    return createSourceHost((id) => runtime.__r(id), editorSource + source, owner);
  }
  throw new Error("未找到工作区原文选择接口。");
}
