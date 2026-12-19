# Codex Style Annotations

[English](README.md) | [简体中文](README.zh-CN.md)

[wooly99](https://github.com/wooly99/paseo-plugins) independently maintains this fork of Codex Style Annotations. The Paseo plugin ID remains `quote-notes`.

Select text in a chat, file, or Markdown preview, add it to a Paseo conversation, and leave a comment.

![Selected text, an optional comment, and a compact draft annotation. Interface illustration with sample content.](assets/preview.png)

## Add context to a conversation

1. Select the text you want the agent to use.
2. Choose **Add to chat**. The annotation appears in the draft immediately.
3. Write a comment, then send the draft through Paseo's normal message controls. Closing the comment field while it is empty or contains only whitespace removes that annotation, including when you type and then erase everything.

For workspace selections, **Add to {chat}** names the receiving conversation. The toolbar defaults to the most recently focused chat in the same workspace. Use its arrow to choose another chat. The receiving composer does not need to be open.

Adding an annotation does not send a message. You can collect several selections before sending.

## Use text from your workspace

![File and Markdown selections with a toolbar that names the receiving chat.](assets/workspace-sources.png)

| Source | When to use it | What the annotation keeps |
| --- | --- | --- |
| Chat | Comment on a specific part of an agent's reply. | Selected rendered text and the host's Markdown serialization. |
| File editor | Ask about a function or request a change to selected code. | One continuous text range, a path, line numbers, and a document fingerprint. |
| Markdown preview | Ask for a rewrite of a paragraph as it appears in the preview. | Rendered text and a file path, without inferred source lines. |

Desktop selection capture does not read the clipboard. Browser-page capture is not supported.

Source navigation depends on the original content still being available. File highlighting requires matching content, including unsaved edits. Very long locator metadata can be refused.

Saved text remains readable when the source location is lost. Draft annotations remain editable and removable.

## Manage draft and sent annotations

![Illustrated draft and sent annotation views with sample content and labels shown in English.](assets/draft-and-sent.png)

The gallery illustrations use English labels for explanation. Some current runtime popovers still use Chinese labels. The capture below shows the actual draft summary with Chinese sample text in an isolated check.

![Actual draft-summary interface with Chinese sample text, captured at a device scale factor of 3.](assets/interface/draft-summary.png)

Draft annotations collapse into a count capsule. Hover or focus a draft capsule to preview its entries, or click to keep it open. Open an entry's edit card to change its comment or delete the annotation. Saving an empty or whitespace-only comment removes the annotation. Canceling an edit keeps the saved annotation. Click a summary entry to return to its source while its position is still available.

| Action | Keyboard behavior |
| --- | --- |
| Write a new comment | **Enter**, **Esc**, or leaving the field saves the text. **Shift+Enter** inserts a line break. Input-method composition does not confirm the comment. |
| Edit an existing comment | **Enter** inserts a line break. **Cmd+Enter** on macOS, or **Ctrl+Enter** elsewhere, saves the changes. |
| Discard an unsubmitted edit | Cancel, **Esc**, or clicking outside closes the edit card without saving those edits. |
| Read a sent annotation | Click its capsule, or press **Enter** or **Space**, to open the complete text. **Esc** closes the preview and returns focus. |

Sent annotations are read only. Their preview includes the comment as part of the complete text because Paseo no longer retains it as separate metadata after sending. Each sent entry has a copy control.

The capsule supports Paseo 0.22's compact attachments. Images and files sent with annotations keep their native controls. Unrecognized layouts retain Paseo's original attachment display.

If a save or deletion is unconfirmed, resolve the error before reloading or disabling the plugin. Retry text is held only in memory. Closing the card does not undo an operation already attempted.

## Choose sources and language

On desktop, open **Settings > Plugins > Codex Style Annotations > Annotation types**. Chat, files and read-only code, and Markdown previews each have a switch. All three start enabled. Settings belong to the host installation. Turning a type off affects new annotations. Saved annotations and chat side questions remain available.

Settings load at startup and are checked again before each addition. Read failures and save conflicts stay visible without resetting saved values.

Settings, the selection toolbar, and the side-question editor follow Paseo's English or Chinese language setting. Other languages use English. Some annotation popovers still use Chinese labels, including the comment edit card and annotation summaries.

## Ask a side question about chat text

Select chat text, choose **Ask in side pane**, and press Enter after typing your question. Paseo opens the child agent's native chat in a workspace pane on the right, keeping the main chat visible. Further questions open new tabs in that pane.

The child agent uses the parent's provider, model, mode, and thinking level. It receives the selection, the source message when available, and up to eight recent main-chat turns. Side questions require the [workspace layout API](https://paseo.sh/docs/reference/plugins#workspace-layout) in Paseo 0.19.0 or later and are available only for chat selections.

## On your phone

Connect to a host running the local `feat/mobile` checkout. In **Settings > Plugins**, allow **Codex Style Annotations** on this device if prompted.

1. Long-press a passage in chat, adjust the selection, and tap **Copy**.
2. Tap **Paste as quote** above the composer. Check the passage, write its reply and tap **Add to draft**. **Cancel** discards this change.
3. Repeat to add more quotes. Tap the note count to review the pairs. Tap a note to edit the reply or its trash icon to remove the pair.
4. Optionally add a message in the main composer. Send once to deliver each quote and its reply together in one attachment per pair.

Paseo 0.22 has no plugin hook for the native selection menu. The plugin reads the clipboard only when you tap **Paste as quote**. If access is unavailable, you can paste the passage directly into the sheet.

The native attachment summary represents the same notes. Quotes added through **+ > Attach Quote** can also receive a reply from the notes list. That picker sends the entered text to the connected host for preview.

The phone shows only the **Chat selections** switch, shared with desktop. File and Markdown settings stay on desktop.

## Install

Use Paseo 0.11.4 or later on desktop and Paseo 0.22.0 for the mobile preview. Enable plugins in **Settings > Plugins**. If the original `quote` plugin is installed, disable it before enabling this plugin.

The following command installs the stable desktop version. For mobile, use the local development instructions below.

```bash
paseo plugin install git:wooly99/paseo-plugins --ref main
```

If `quote-notes` is already installed, back up its settings before removing it to switch sources. Existing `quote` annotations remain readable, and edits preserve their identity.

For local development, run these commands from the repository root. Reload after each change.

```bash
paseo plugin install .
paseo plugin reload quote-notes
```

## Data access and compatibility

The plugin runs as trusted code. It reads selections, source context, same-workspace agents and drafts, sent attachments, annotation settings, and recent conversation text for side questions. Annotations use Paseo's native draft store. Sending a draft or asking a side question sends that content through the configured agent provider. Copy controls write to the clipboard.

Desktop adapters inspect private app interfaces and fetch Paseo's own JavaScript bundles from the same origin. A Paseo update can require an adapter update. The plugin adds no external backend and installs no software at runtime. Disabling it restores native attachment cards without deleting saved annotations.

Isolated Chromium checks with the Windows Paseo 0.22.0 renderer verified chat, file, and Markdown annotations in drafts, comment colors on dark and light backgrounds, reading and copying sent annotations, and opening and reusing the right pane. Android emulator checks with Paseo 0.22.0 covered copying selections, editing replies, deleting notes, and sending multiple pairs alongside a message. iOS remains untested.

## Develop

```bash
npm ci --ignore-scripts
npm run typecheck
npm test
```

The retained tests load native modules from the installed macOS Paseo bundle. Set `PASEO_BUNDLE` to use another bundle. Tests do not install the plugin or send agent messages. Runtime modules come from Paseo, so plugin installation requires no build command or dependency installation.

The gallery uses editable SVG sources and committed PNG exports. See [the asset notes](assets/README.md) for the render command and interface-image provenance.

## Credits and license

This fork builds on [Codex Style Annotations by xzthemeofsss](https://github.com/xzthemeofsss/paseo-plugins) and [paseo-quote by Chechulin Serhii](https://github.com/keefeere/paseo-quote). The original [MIT license](LICENSE) and copyright notice are preserved.
