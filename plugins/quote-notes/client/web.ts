import type { PluginClientContext } from "@getpaseo/plugin/client";
import { createSideChats } from "./actions";
import type { AnnotationPreferences } from "./annotation-preferences";
import { ANNOTATION_ICON, annotationPalette } from "./annotation-visuals";
import { decodeExternal, encodeExternal, type ExternalOrigin } from "./external-origin";
import {
  bindComposer, bindingElement, bindingStatus, COMPOSER_INPUT, composerText, currentHostId, discoverDraftHost, discoverInstallationOwner,
  makeQuote, mutateQuotes, readQuotes, reason, writeQuoteComment,
  type ComposerBinding, type DraftBinding, type DraftHost, type InstallationOwner, type QuoteAttachment, type QuoteRef, type WriteOutcome,
} from "./host-draft-bridge";
import { discoverSourceHost, type ExternalOffer, type ExternalSelection, type SourceHost } from "./host-source-bridge";
import { createReply, mergeQuotes, originalText, zh, en } from "./reply";
import type { DraftPills } from "./draft-pills";
import { installSentQuotes } from "./sent-quotes";
import type { SettingsLanguage } from "./settings-language";
import { decodeAnnotation, encodeAnnotation, formatQuote } from "../shared/quote";
import type { AnnotationKind } from "../shared/preferences";

const PANE = '[data-testid^="workspace-pane-"]';
const CHAT = '[data-testid="agent-chat-scroll"]';
const TAB = '[data-testid^="workspace-tab-agent_"][aria-selected="true"]';
const TAB_PREFIX = "workspace-tab-agent_";
const GAP = 8;

const messages = {
  zh: { ...zh, receiver: "切换接收对话", to: "引用到", noChat: "当前工作区没有接收对话",
    edit: "编辑回复", retry: "重试", loading: "正在读取设置…", disabledKind: "已关闭此来源的引用",
    sending: "正在发送…", saving: "正在保存…" },
  en: { ...en, receiver: "Change receiving chat", to: "Quote to", noChat: "No chat in this workspace",
    edit: "Edit reply", retry: "Retry", loading: "Loading settings…", disabledKind: "This quote source is off",
    sending: "Sending…", saving: "Saving…" },
};
type Copy = typeof messages.en;
const CSS = `
:host{all:initial;font:13px/1.5 var(--quote-font,system-ui,sans-serif);color:var(--quote-fg)}
*{box-sizing:border-box} [hidden]{display:none!important}
button,select{appearance:none;font:inherit;color:inherit;cursor:pointer;border:0;background:none;border-radius:7px;padding:5px 9px}
button{display:inline-flex;align-items:center;justify-content:center;gap:6px}
button:hover:not(:disabled){background:var(--quote-hover)}
button:focus-visible,select:focus-visible{outline:2px solid var(--quote-muted);outline-offset:1px}
button:disabled{opacity:.44;cursor:default}
.panel{border-radius:14px;background:var(--quote-bg);border:1px solid var(--quote-border);box-shadow:0 8px 32px #0003,0 1px 4px #0001;overflow:auto;overscroll-behavior:contain}
.bar{border-radius:10px;display:flex;align-items:center;padding:3px;font-weight:500;max-width:min(420px,calc(100vw - 16px))}
.bar .label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.bar .label{max-width:230px}.bar svg{flex:none}
.switch{position:relative;flex:none;align-self:stretch;width:26px;display:grid;place-items:center;border-radius:7px;color:var(--quote-muted)}
.switch::before{content:"";position:absolute;left:0;height:14px;border-left:1px solid var(--quote-border)}
.switch:hover,.switch:focus-within{background:var(--quote-hover);color:var(--quote-fg)}
select{position:absolute;inset:0;width:100%;height:100%;padding:0;opacity:0}.switch:focus-within{outline:1px solid var(--quote-muted)}
option{background:var(--quote-bg);color:var(--quote-fg)}.status{color:var(--quote-muted);font-size:12px;padding:3px 6px;overflow-wrap:anywhere}.status:empty{display:none}
.editor{display:flex;flex-direction:column;gap:12px;padding:15px;max-height:inherit}.editor>*{flex-shrink:0}
header{display:flex;align-items:center;gap:7px;font-weight:600}
.excerpt{border-left:3px solid var(--quote-accent);padding-left:10px;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--quote-muted);user-select:text;-webkit-user-select:text;max-height:min(160px,26vh);overflow:auto}
.excerpt.short{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.expand{align-self:flex-start;padding:0;color:var(--quote-muted);font-size:12px;margin-top:-6px}
.field{background:var(--quote-hover);border-radius:9px;border:1px solid var(--quote-border)}.field:focus-within{border-color:var(--quote-accent)}
.footer{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.footer button{padding:7px 12px;font-weight:500}
.footer .push{flex:1}button.primary,button.primary:hover:not(:disabled){background:var(--quote-accent);color:var(--quote-on-accent)}
.secondary{border:1px solid var(--quote-border)}
[data-action=delete]:hover{color:var(--quote-danger, var(--quote-fg))}
`;

function surface(name: string, html: string) {
  const element = document.createElement("div");
  element.setAttribute(`data-paseo-quote${name}`, "");
  // Paseo checks the composed event target in capture phase for keyboard shortcuts.
  element.setAttribute("contenteditable", "true");
  element.setAttribute("aria-readonly", "true");
  element.addEventListener("beforeinput", e => {
    if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault();
  }, true);
  const root = element.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${CSS}</style>${html}`;
  return { element, root };
}

function place(element: HTMLElement, anchor: DOMRect, pane: HTMLElement, editor = false) {
  const box = pane.getBoundingClientRect();
  const left = Math.max(0, box.left) + GAP, right = Math.min(window.innerWidth, box.right || window.innerWidth) - GAP;
  const top = Math.max(0, box.top) + GAP, bottom = Math.min(window.innerHeight, box.bottom || window.innerHeight) - GAP;
  const width = Math.max(0, right - left);
  Object.assign(element.style, {
    display: "block", position: "fixed", zIndex: "2147483646", width: editor ? `${Math.min(416, width)}px` : "max-content",
    maxWidth: `${width}px`, maxHeight: `${Math.max(0, bottom - top)}px`,
  });
  const x = anchor.left + (anchor.width - element.offsetWidth) / 2;
  const above = anchor.top - element.offsetHeight - GAP;
  const below = anchor.bottom + GAP;
  element.style.left = `${Math.max(left, Math.min(x, right - element.offsetWidth))}px`;
  element.style.top = `${Math.max(top, Math.min(above >= top ? above : below, bottom - element.offsetHeight))}px`;
}

function visible<T extends HTMLElement>(root: Element, selector: string) {
  const matches = Array.from(root.querySelectorAll<T>(selector)).filter(el => el.getClientRects().length);
  return matches.length === 1 ? matches[0] : null;
}

// Read the shortcut shown by Paseo's send button. Its label varies by
// language and by the selected action (send, queue, steer or interrupt).
function sendKeys(button: HTMLElement) {
  const key = Object.keys(button).find(k => k.startsWith("__reactFiber$"));
  if (!key) return;
  for (let node = Reflect.get(button, key); node; node = node.return) {
    const props = node.memoizedProps;
    if (props?.onDefaultSendAction && Array.isArray(props.sendKeys?.[0])) return props.sendKeys[0] as string[];
    if (props?.onSubmit) break;
  }
}

function bindingFor(pane: HTMLElement, client?: PluginClientContext) {
  const input = visible(pane, COMPOSER_INPUT);
  if (!input) return null;
  // The compact web layout removes the tab strip. Resolve this particular
  // pane's active tab again on write, even when a different pane has focus.
  const compactAgent = () => {
    const workspace = window.location.pathname.match(/^\/h\/[^/]+\/workspace\/([^/]+)/)?.[1];
    if (!workspace || !client?.workspaceLayout || pane.querySelector(TAB)) return;
    try {
      const { tabs, panes } = client.workspaceLayout(decodeURIComponent(workspace)).get();
      const id = panes.find(p => pane.dataset.testid === "workspace-pane-" + p.id)?.activeTabId;
      const tab = tabs.find(t => t.id === id && t.panelId === "paseo/agent");
      if (typeof tab?.params.agentId === "string") return tab.params.agentId;
    } catch { return; }
  };
  const agentId = visible(pane, TAB)?.dataset.testid?.slice(TAB_PREFIX.length) ?? compactAgent();
  return agentId ? bindComposer(input, visible(pane, CHAT), agentId, compactAgent) : null;
}

// Ask the chat's copy handler to serialize Markdown without touching the clipboard.
function markdown(target: Element) {
  if (typeof DataTransfer === "undefined" || typeof ClipboardEvent === "undefined") return;
  const clipboardData = new DataTransfer();
  const event = new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData });
  target.dispatchEvent(event);
  if (event.defaultPrevented) return clipboardData.getData("text/plain");
}
function elementOf(node: Node) { return node instanceof Element ? node : node.parentElement; }

interface Selection {
  anchor: DOMRect;
  binding: DraftBinding;
  kind: AnnotationKind;
  preview: string;
  quote: string;
  file?: ExternalOffer;
}

function readChat(client?: PluginClientContext): Selection | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return null;
  const range = selection.getRangeAt(0), start = elementOf(range.startContainer);
  const transcript = start?.closest(CHAT), pane = transcript?.closest<HTMLElement>(PANE);
  if (!start || !pane || !transcript?.contains(range.endContainer)) return null;
  const binding = bindingFor(pane, client);
  if (!binding || binding.anchor !== transcript || bindingStatus(binding) !== "ready") return null;
  const preview = selection.toString().trim();
  const anchor = range.getClientRects()[0] ?? range.getBoundingClientRect();
  if (!preview || (!anchor.width && !anchor.height)) return null;
  const common = elementOf(range.commonAncestorContainer);
  const block = common?.closest('[data-paseo-markdown-tag="pre"]');
  const code = block || common?.closest('[data-paseo-markdown-tag="code"],[data-pmono]')
    ? { language: block?.getAttribute("data-paseo-markdown-language") ?? null } : null;
  const quote = formatQuote({ text: markdown(start) || selection.toString(), code });
  return { binding, kind: "chat", anchor, quote, preview };
}

type Options = {
  pills?: DraftPills;
  owner: InstallationOwner;
  preferences?: AnnotationPreferences;
  language?: SettingsLanguage;
  client?: PluginClientContext;
  discover?: (signal: AbortSignal) => Promise<DraftHost>;
  discoverSources?: typeof discoverSourceHost;
};

export function installSelectionBar(client: PluginClientContext, preferences: AnnotationPreferences, language: SettingsLanguage, pills: DraftPills) {
  if (typeof document === "undefined") return () => {};
  const lifetime = new AbortController();
  let dispose = () => {};
  void discoverInstallationOwner({ client, signal: lifetime.signal }).then(owner => {
    if (lifetime.signal.aborted) return;
    const plugin = installQuoteComposer({ client, owner, preferences, language, pills });
    const removeSent = installSentQuotes({ owner, openFile: plugin.openFile, language });
    dispose = () => { plugin.dispose(); removeSent(); };
  }).catch(error => { if (!lifetime.signal.aborted) console.warn("annotation_initialization_failed", error); });
  return () => { lifetime.abort(); dispose(); };
}

export function installQuoteComposer({ owner, preferences, client, language, pills, discover = discoverDraftHost, discoverSources = discoverSourceHost }: Options) {
  const lifetime = new AbortController();
  const current = () => !lifetime.signal.aborted && currentHostId(window.location.href) === owner.hostId;
  const locale = () => language?.getSnapshot() ?? "zh";
  const copy = (): Copy => messages[locale()];
  const side = client && createSideChats(client, locale);
  const hidden = new Set<HTMLElement>();
  const marker = crypto.randomUUID();
  const styles = document.createElement("style");
  styles.textContent = `[data-paseo-quote-hidden="${marker}"]{display:none!important}`;
  document.head.append(styles);
  let host: DraftHost | undefined;
  let sourceHost: SourceHost | undefined;
  let stopDrafts = () => {};
  let stopFiles = () => {};
  const ready = discover(lifetime.signal).then(value => {
    if (!lifetime.signal.aborted) { host = value; stopDrafts = host.subscribe(schedule); schedule(); }
  }).catch(reason);
  const entriesFor = (binding: DraftBinding) => host ? readQuotes(host.read(host.key(binding.hostId, binding.agentId))) : [];

  async function add(selected: Selection, attachment: QuoteAttachment, comment: string): Promise<WriteOutcome> {
    const failure = await ready;
    if (!host) return { kind: "not-written", reason: failure || "草稿接口不可用" };
    const policy = await preferences?.check(selected.kind);
    if (policy && !policy.allowed) return { kind: "not-written", reason: policy.reason };
    const { binding, file, quote } = selected;
    const valid = () => current() && binding.hostId === owner.hostId && (!file || (file.recipients.some(r => r === binding) &&
      file.snapshot.origin.workspace.serverId === owner.hostId && file.validForAdd())) && (!preferences || preferences.enabled(selected.kind));
    const item = { ...attachment.item, ...encodeAnnotation({ quote, comment }) };
    return mutateQuotes({ host, binding, change: { kind: "add", attachment: { ...attachment, item } }, isCurrent: valid });
  }
  async function setComment(ref: QuoteRef, comment: string): Promise<WriteOutcome> {
    if (!host) return { kind: "not-written", reason: copy().changed };
    const outcome = writeQuoteComment({ host, ref, comment, isCurrent: current });
    if (outcome.kind !== "committed") return outcome;
    try { await host.flush(); return outcome; }
    catch (cause) { return { kind: "uncertain", reason: `保存结果未确认。${reason(cause)}` }; }
  }
  function remove(ref: QuoteRef) {
    return mutateQuotes({ host: host!, binding: ref.binding, change: { kind: "remove", id: ref.id }, isCurrent: current });
  }

  function openFile(origin: ExternalOrigin) {
    if (!current() || origin.workspace.serverId !== owner.hostId) throw new Error(copy().changed);
    if (!client?.workspaceLayout) {
      if (!sourceHost) throw new Error(copy().failed);
      return sourceHost.openFile(origin);
    }
    const params = { path: origin.file.requestedPath, ...(origin.kind === "file" && { lineStart: origin.lineStart, lineEnd: origin.lineEnd }) };
    client.workspaceLayout(origin.workspace.workspaceId).open({ panelId: "paseo/file", params });
  }

  let editor: { element: HTMLElement; ref: QuoteRef; editing: boolean; cancel(): void; position(): void } | undefined;
  function closeEditor(focus = false) {
    if (!editor) return;
    const { element, ref } = editor;
    editor = undefined;
    element.remove();
    if (focus && bindingStatus(ref.binding) === "ready") bindingElement(ref.binding).focus({ preventScroll: true });
  }

  function openEditor(binding: DraftBinding, attachment: QuoteAttachment, anchor: DOMRect, selection?: Selection) {
    if (editor || !current() || bindingStatus(binding) !== "ready") return;
    const { item } = attachment, decoded = decodeAnnotation(item);
    if (decoded.kind !== "editable") return;
    const external = decodeExternal(item);
    const ref = { binding, id: item.id };
    const t = copy();
    const ask = selection?.kind === "chat" && side?.canAsk(binding.agentId);
    const form = createReply(selection?.preview ?? external?.text ?? originalText(decoded.annotation.quote), selection ? undefined : decoded.annotation.comment);
    const { element, root } = surface("-editor", `
      <section class="panel editor" contenteditable="false" role="dialog" aria-label="${t.heading}">
        <header>${ANNOTATION_ICON}${selection ? t.heading : t.edit}</header>
        <div class="excerpt"></div><button class="expand" type="button"></button>
        <div class="field"><slot name="reply"></slot></div>
        <div class="status" role="status"></div>
        <div class="footer">
          ${selection ? "" : `<button data-action="delete">${t.remove}</button>`}
          <button data-action="cancel">${t.cancel}</button><span class="push"></span>
          ${ask ? `<button class="secondary" data-action="ask">${t.side}</button>` : ""}
          <button data-action="save" class="primary">${selection ? t.add : t.save}</button>
          <button data-action="retry" class="primary" hidden>${t.retry}</button>
        </div>
      </section>`);
    const field = document.createElement("textarea");
    field.slot = "reply";
    field.rows = 3;
    field.value = form.get().reply;
    field.setAttribute("aria-label", t.reply);
    field.setAttribute("data-paseo-quote-comment", "");
    field.placeholder = ask ? t.sideHint : t.reply;
    field.style.cssText = "all:unset!important;display:block!important;box-sizing:border-box!important;width:100%!important;padding:10px!important;min-height:80px!important;max-height:180px!important;overflow:auto!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important;cursor:text!important;user-select:text!important;-webkit-user-select:text!important;font:14px/20px var(--quote-font)!important;color:var(--quote-fg)!important";
    element.append(field);
    document.body.append(element);
    annotationPalette(element, bindingElement(binding));
    const status = root.querySelector<HTMLElement>(".status")!;
    const excerpt = root.querySelector<HTMLElement>(".excerpt")!;
    const expand = root.querySelector<HTMLButtonElement>(".expand")!;
    const action = (key: string) => root.querySelector<HTMLButtonElement>(`[data-action="${key}"]`)!;
    excerpt.textContent = form.get().source;
    let composing = false;
    let sending = false;
    let deleting = false;
    let retry: (() => Promise<WriteOutcome>) | undefined;
    const cancel = () => { if (!composing && !form.get().busy && !deleting) closeEditor(); };
    const position = () => place(element, anchor, binding.pane, true);
    editor = { element, ref, editing: !selection, cancel, position };
    const render = () => {
      const state = form.get(), busy = state.busy || deleting;
      expand.hidden = !form.long();
      expand.textContent = state.expanded ? t.collapse : t.expand;
      excerpt.classList.toggle("short", form.long() && !state.expanded);
      field.disabled = busy || !!retry;
      action("cancel").disabled = busy;
      action("save").disabled = busy || !form.canSubmit() || (!!selection && !!preferences && !preferences.enabled(selection.kind));
      if (ask) action("ask").disabled = !form.canSubmit();
      if (!selection) action("delete").disabled = busy;
      for (const name of ["save", "ask", "delete"]) if (action(name)) action(name).hidden = !!retry;
      action("retry").hidden = !retry;
      action("retry").disabled = busy;
      status.textContent = busy ? (sending ? t.sending : t.saving) : state.error ||
        (ask && preferences && !preferences.enabled("chat") ? t.disabled : "");
    };
    form.subscribe(render);
    render();
    expand.onclick = () => { form.toggle(); position(); };
    const finish = () => { if (editor?.element === element) closeEditor(!sending); };
    async function write(command: () => Promise<WriteOutcome>) {
      const outcome = await command();
      if (outcome.kind === "committed") return;
      if (outcome.kind === "uncertain") {
        // The write might have succeeded. A retry must never recreate a sent quote.
        const removed = deleting;
        retry = async () => {
          if (!host || bindingStatus(binding) !== "ready") throw new Error(t.changed);
          await host.flush();
          const saved = entriesFor(binding).find(entry => entry.item.id === ref.id);
          if (removed ? saved : saved?.item.subtitle !== form.get().reply.trim()) throw new Error(t.changed);
          return { kind: "committed" };
        };
      }
      throw new Error(outcome.reason);
    }
    const submit = async (asQuestion = false) => {
      if (composing || deleting || retry || form.get().busy || editor?.element !== element) return;
      if (!asQuestion && selection && preferences && !preferences.enabled(selection.kind)) return;
      sending = asQuestion;
      form.setReply(field.value);
      const done = await form.submit(async comment => {
        if (bindingStatus(binding) !== "ready" || !current()) throw new Error(t.changed);
        if (asQuestion && ask && selection) return side!.ask(binding.agentId, selection.quote, comment);
        await write(() => selection ? add(selection, attachment, comment) : setComment(ref, comment));
      });
      if (done) finish();
      else if (element.isConnected) position();
    };
    const runRemovalOrRetry = async (command: () => Promise<WriteOutcome>) => {
      if (composing || deleting || form.get().busy) return;
      deleting = true;
      render();
      try { await write(command); finish(); }
      catch (error) { deleting = false; render(); status.textContent = reason(error); position(); }
    };
    action("cancel").onclick = cancel;
    action("save").onclick = () => void submit();
    if (ask) action("ask").onclick = () => void submit(true);
    if (!selection) action("delete").onclick = () => void runRemovalOrRetry(() => remove(ref));
    action("retry").onclick = () => { if (retry) void runRemovalOrRetry(retry); };
    field.oninput = () => {
      form.setReply(field.value);
      field.style.setProperty("height", "80px", "important");
      field.style.setProperty("height", `${Math.min(180, Math.max(80, field.scrollHeight))}px`, "important");
      position();
    };
    field.addEventListener("compositionstart", () => { composing = true; });
    field.addEventListener("compositionend", () => { composing = false; form.setReply(field.value); });
    element.addEventListener("keydown", event => {
      event.stopPropagation();
      if (composing || event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") { event.preventDefault(); cancel(); }
      if (event.target === field && event.key === "Enter" && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        void submit();
      }
    });
    position();
    field.focus({ preventScroll: true });
  }

  const drafts = new Map<string, { input: HTMLElement; key: string }>();
  function submit(event: MouseEvent | KeyboardEvent) {
    if (!drafts.size || !client?.composers || !current() || event.defaultPrevented || !(event.target instanceof Element)) return;
    const key = event instanceof window.KeyboardEvent ? event : undefined;
    if (key && (key.key !== "Enter" || key.shiftKey || key.isComposing || key.keyCode === 229)) return;
    const root = event.target.closest('[data-testid="message-input-root"]');
    const pane = root?.closest<HTMLElement>(PANE);
    if (!root || !pane) return;
    const binding = bindingFor(pane, client);
    if (!binding || !root.contains(binding.input) || bindingStatus(binding) !== "ready") return;
    const { input, agentId } = binding;
    if (drafts.get(agentId)?.input !== input || (key && !input.contains(event.target))) return;
    const button = key ? Array.from(root.querySelectorAll<HTMLElement>('[role="button"]')).find(sendKeys)
      : event.target.closest<HTMLElement>('[role="button"]');
    if (!button || button.matches(':disabled,[aria-disabled="true"]')) return;
    const keys = sendKeys(button);
    if (!keys?.includes("Enter")) return;
    if (key && ((keys.includes("mod") && !key.ctrlKey && !key.metaKey) ||
      document.querySelector('[data-testid="composer-autocomplete-popover"]'))) return;
    const [composer] = client.composers({ agentId });
    const text = composer && mergeQuotes(composer, { prompt: composerText(input), locale: locale() });
    if (!text) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // Wait for Paseo to render the new attachment list before replaying
    // the same send gesture. Preserve the original queue/steer behavior.
    queueMicrotask(() => {
      if (!current() || bindingStatus(binding) !== "ready" || composerText(input) !== text || entriesFor(binding).length) return;
      if (key) input.dispatchEvent(new window.KeyboardEvent("keydown", key));
      else if (root.contains(button) && sendKeys(button)) button.click();
    });
  }
  document.addEventListener("keydown", submit, true);
  document.addEventListener("click", submit, true);

  function showDraft(binding: ComposerBinding, entries: QuoteAttachment[]) {
    const { agentId, input } = binding;
    const key = JSON.stringify([locale(), entries.map(entry => entry.item)]);
    const previous = drafts.get(agentId);
    if (previous?.input === input && previous.key === key) return;
    const lookup = (id: string) => entries.find(entry => entry.item.id === id)!;
    pills!.set(agentId, {
      items: entries.map(entry => entry.item),
      edit: ({ item }) => openEditor(binding, lookup(item.id), input.getBoundingClientRect()),
      async remove(item) {
        const result = await remove({ binding, id: lookup(item.id).item.id });
        if (result.kind !== "committed") throw new Error(result.reason);
      },
      openFile,
    });
    drafts.set(agentId, { input, key });
  }

  const concealNativePills = (binding: ComposerBinding, entries: QuoteAttachment[]) => {
    const root = binding.input.closest('[data-testid="message-input-root"]');
    if (!root) return;
    const pillSelector = '[data-testid="composer-plugin-resource-attachment-pill"]';
    for (const tray of root.querySelectorAll<HTMLElement>('[data-testid="composer-attachment-tray"]')) {
      // In 0.22, one line wraps all chips. The measuring pass omits their test IDs.
      const line = tray.querySelector(':scope > [data-testid="attachment-line"]');
      const group = line?.firstElementChild;
      if (group) {
        const chips = Array.from(group.children);
        for (const chip of chips) {
          if (!(chip instanceof HTMLElement) || (!chip.matches(pillSelector) && group.getAttribute("aria-hidden") !== "true")) continue;
          const type = chip.querySelector('[role="button"]')?.lastElementChild?.textContent;
          if (entries.some(({ item }) => type === item.identifier && (type === `quote-${item.id}` || chip.textContent?.includes(item.title)))) hidden.add(chip);
        }
        if (chips.length && chips.every((chip) => chip instanceof HTMLElement && hidden.has(chip))) hidden.add(tray);
        continue;
      }
      const pills = Array.from(tray.querySelectorAll<HTMLElement>(pillSelector));
      for (const entry of entries) {
        const matching = pills.filter((pill) => pill.textContent?.includes(entry.item.identifier));
        if (matching.length !== 1) continue;
        let frame = matching[0];
        while (frame.parentElement && frame.parentElement !== tray) frame = frame.parentElement;
        const count = frame.querySelectorAll('[data-testid$="-attachment-pill"]').length
          + Number(frame.matches('[data-testid$="-attachment-pill"]'));
        if (frame.parentElement === tray && count === 1) hidden.add(frame);
      }
      if (tray.children.length && Array.from(tray.children).every((child) => child instanceof HTMLElement && hidden.has(child))) hidden.add(tray);
    }
  };

  let scheduled = false;
  function schedule() {
    if (!scheduled && !lifetime.signal.aborted) { scheduled = true; queueMicrotask(sync); }
  }
  function sync() {
    scheduled = false;
    if (lifetime.signal.aborted) return;
    if (selected && (!current() || !selected.binding.pane.isConnected)) hide();
    if (editor && (!current() || bindingStatus(editor.ref.binding) === "scope-changed" ||
      (editor.editing && !editor.element.querySelector("textarea")?.disabled &&
       !entriesFor(editor.ref.binding).some(e => e.item.id === editor?.ref.id)))) closeEditor();

    const previous = new Set(hidden);
    hidden.clear();
    const active = new Set<string>();
    if (current() && host && pills) for (const pane of document.querySelectorAll<HTMLElement>(PANE)) {
      const binding = bindingFor(pane, client);
      if (!binding || binding.hostId !== owner.hostId || !host.hasAgent(binding.hostId, binding.agentId)) continue;
      const entries = entriesFor(binding);
      if (!entries.length) continue;
      showDraft(binding, entries);
      active.add(binding.agentId);
      concealNativePills(binding, entries);
    }
    for (const agentId of drafts.keys()) if (!active.has(agentId)) {
      pills?.set(agentId);
      drafts.delete(agentId);
    }
    for (const node of previous) if (!hidden.has(node)) node.removeAttribute("data-paseo-quote-hidden");
    for (const node of hidden) node.setAttribute("data-paseo-quote-hidden", marker);
  }

  const mounts = PANE + "," + COMPOSER_INPUT + "," + TAB;
  const observer = new MutationObserver(records => {
    if (records.some(record => {
      const el = record.target;
      if (!(el instanceof Element) || el.closest(CHAT + ",[data-paseo-quote-editor],[data-paseo-quote]")) return false;
      if (el.closest('[data-testid="message-input-root"]') || el.matches(PANE + "," + TAB)) return true;
      if (record.type === "attributes") return el === document.body;
      return [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element && (node.matches(mounts) || node.querySelector(mounts)));
    })) schedule();
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected", "data-testid", "class", "style", "disabled", "readonly", "contenteditable", "aria-readonly"] });

  const bar = surface("", `<div class="panel bar" role="toolbar" contenteditable="false">
    <button data-action="quote">${ANNOTATION_ICON}<span class="label"></span></button>
    <div class="switch">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>
      <select data-receiver></select>
    </div>
    <span class="status" role="status"></span></div>`);
  const quote = bar.root.querySelector<HTMLButtonElement>("button")!;
  const receiver = bar.root.querySelector<HTMLSelectElement>("select")!;
  const status = bar.root.querySelector<HTMLElement>(".status")!;
  let selected: Selection | undefined;
  const hide = () => { bar.element.remove(); selected = undefined; };
  const update = () => {
    if (!selected) return;
    const { binding, kind, file, anchor } = selected;
    const t = copy();
    const state = preferences?.state();
    const enabled = !preferences || preferences.enabled(kind);
    quote.disabled = !enabled && !(kind === "chat" && side?.canAsk(binding.agentId));
    status.textContent = !quote.disabled ? "" : state?.status === "loading" ? t.loading : state?.status === "error" ? state.error : t.disabledKind;
    const title = "label" in binding ? `${t.to} ${binding.label}` : t.quote;
    quote.querySelector(".label")!.textContent = title;
    quote.title = title;
    receiver.parentElement!.hidden = !file || file.recipients.length < 2;
    receiver.title = t.receiver;
    receiver.setAttribute("aria-label", t.receiver);
    place(bar.element, anchor, binding.pane);
  };
  function show(next: Selection) {
    if (editor || !current()) return;
    selected = next;
    if (next.file) {
      receiver.replaceChildren(...next.file.recipients.map((recipient, i) => {
        const option = document.createElement("option");
        option.value = String(i); option.textContent = recipient.label; option.selected = recipient === next.binding;
        return option;
      }));
    }
    document.body.append(bar.element);
    annotationPalette(bar.element, bindingElement(next.binding));
    update();
    void preferences?.refresh();
  }
  receiver.onchange = () => {
    if (!selected?.file) return;
    selected.binding = selected.file.recipients[Number(receiver.value)]!;
    update();
  };
  bar.element.addEventListener("mousedown", event => { if (!event.composedPath().includes(receiver)) event.preventDefault(); });
  quote.onclick = () => {
    if (!selected || !current()) return;
    const next = selected;
    const { binding, file } = next;
    if (file && !file.validForAdd()) { hide(); return; }
    const attachment = makeQuote(next.quote, file?.snapshot.title ?? next.preview, window.location.href);
    if (file) {
      const encoded = encodeExternal(file.snapshot, window.location.href);
      attachment.item.url = encoded.url;
      attachment.item.title = file.snapshot.title.slice(0, 128);
      attachment.item.text = next.quote = encoded.text;
    }
    hide();
    window.getSelection()?.removeAllRanges();
    openEditor(binding, attachment, next.anchor, next);
  };
  function showFile(value: ExternalSelection) {
    if (editor || !current()) return;
    if (!value) { if (selected?.file) hide(); return; }
    if (value.kind === "offer" && value.offer.preferred) {
      const file = value.offer;
      const binding = value.offer.preferred;
      show({ anchor: file.anchor, binding, file, preview: file.snapshot.text, kind: file.snapshot.origin.kind, quote: file.snapshot.text });
      return;
    }
    hide();
    const root = value.kind === "offer" ? value.offer.root : value.root;
    document.body.append(bar.element);
    annotationPalette(bar.element, root);
    quote.disabled = true;
    quote.querySelector(".label")!.textContent = copy().quote;
    receiver.parentElement!.hidden = true;
    status.textContent = value.kind === "offer" ? copy().noChat : value.reason;
    place(bar.element, root.getBoundingClientRect(), root);
  }
  void discoverSources({ owner, signal: lifetime.signal }).then(sources => {
    if (lifetime.signal.aborted) { sources.dispose(); return; }
    sourceHost = sources;
    stopFiles = sources.observe(showFile);
  }).catch(error => { if (!lifetime.signal.aborted && client) console.warn("quote_file_selection_unavailable", error); });

  let pending = 0;
  const select = (event: Event) => {
    if (editor || !current() || event.composedPath().includes(bar.element)) return;
    if (event instanceof window.KeyboardEvent && event.key === "Escape") { hide(); return; }
    if (!(event.target instanceof Element) || !event.target.closest(CHAT)) return;
    if (!pending) pending = window.setTimeout(() => {
      pending = 0;
      if (editor || !current()) return;
      const next = readChat(client);
      if (next) show(next); else hide();
    }, 0);
  };
  const outside = (event: PointerEvent) => {
    if (editor && !event.composedPath().includes(editor.element)) editor.cancel();
    if (!event.composedPath().includes(bar.element)) hide();
  };
  const viewport = () => { hide(); editor?.position(); schedule(); };
  const scroll = () => { if (selected) hide(); };
  document.addEventListener("pointerup", select, true);
  document.addEventListener("pointerdown", outside, true);
  document.addEventListener("keyup", select, true);
  window.addEventListener("popstate", viewport);
  window.addEventListener("resize", viewport);
  window.addEventListener("scroll", scroll, true);
  const unsubscribe = preferences?.subscribe(update);
  const stopLanguage = language?.subscribe(() => { update(); schedule(); });
  return {
    openFile,
    dispose() {
      lifetime.abort(); observer.disconnect(); stopDrafts(); stopFiles(); sourceHost?.dispose(); unsubscribe?.(); stopLanguage?.();
      window.clearTimeout(pending);
      document.removeEventListener("keydown", submit, true);
      document.removeEventListener("click", submit, true);
      document.removeEventListener("pointerup", select, true);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keyup", select, true);
      window.removeEventListener("popstate", viewport);
      window.removeEventListener("resize", viewport);
      window.removeEventListener("scroll", scroll, true);
      hide(); closeEditor(); styles.remove();
      for (const agentId of drafts.keys()) pills?.set(agentId);
      drafts.clear();
      for (const node of hidden) node.removeAttribute("data-paseo-quote-hidden");
    },
  };
}
