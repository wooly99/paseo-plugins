# Codex Style Annotations

Attach selected text from chats, files, or Markdown previews to a Paseo conversation with a comment. Open the draft capsule to review your selections before sending.

## Add context without retyping it

1. Select the passage or code you want the agent to use.
2. Choose **Add to chat**. The annotation appears in the native draft immediately.
3. Write a comment, then send the draft through Paseo's normal message controls. Closing an empty or whitespace-only comment removes the annotation, including after you erase everything you typed.

For workspace selections, the toolbar shows **Add to {chat}** and defaults to the most recently focused conversation in the same workspace. Use the arrow to choose another chat. The receiving composer does not need to be open. Adding an annotation does not send a message.

| Source | Example |
| --- | --- |
| Chat | Comment on a specific sentence in an agent's reply. |
| File editor | Select a function and describe the change you want. |
| Markdown preview | Select a rendered paragraph and ask for a rewrite. |

## Work with draft and sent annotations

Preview the draft capsule to read its entries, edit a comment, or remove an annotation. Saving an empty or whitespace-only comment removes the annotation. Canceling an edit keeps the saved annotation. Return to the source while its position is still available. Saved text remains readable after the source location is lost, and draft annotations remain editable.

Open a sent capsule to read or copy the complete text, including the comment. Sent annotations are read only. The capsule supports Paseo 0.22's compact attachments and leaves ordinary files and images in place.

On Paseo 0.19.0 or later, **Ask in side pane** opens a child agent's native chat in the right workspace pane. Further questions reuse that pane. The child agent uses the parent's provider, model, mode, and thinking level. It receives the selection, the source message when available, and up to eight recent main-chat turns.

## Mobile preview

In the Paseo 0.22.0 app, allow the plugin on this device. Select text in a chat, tap **Copy**, then tap **Paste as quote** above the composer. Write a reply and tap **Add to draft**. Repeat to add more pairs. Tap the note count to edit replies or remove notes. Each quote travels with its own reply when you send the draft, along with any text in the composer. Only the shared **Chat selections** switch appears on phones.

## Settings and requirements

Paseo 0.11.4 or later with native plugin Settings support is required. Disable the original `quote` plugin before enabling this plugin. Existing `quote` annotations remain readable, and editing preserves their identity. The runtime ID remains `quote-notes`. No additional account or token is required.

On desktop, open **Settings > Plugins > Codex Style Annotations > Annotation types** to choose capture sources. Chat, files and read-only code, and Markdown previews have separate switches, all enabled by default. These host settings affect new annotations. Saved annotations and chat side questions remain available. Read failures and save conflicts are visible and preserve saved values.

Settings, the selection toolbar, and the side-question editor follow Paseo's English or Chinese language setting. Other languages use English. Some annotation popovers still use Chinese labels, including the comment edit card and annotation summaries.

## Source and navigation limits

File capture keeps one continuous range, its path, lines, and a document fingerprint. Exact highlighting requires matching content, including unsaved edits. Markdown capture keeps rendered text and a path without inferred source lines.

Very long locator metadata can be refused. Browser-page capture and side questions from workspace selections are not supported.

Resolve unconfirmed saves or deletions before reloading or disabling the plugin. Retry text lives only in memory. Closing the edit card does not undo an operation already attempted.

## Data access and compatibility

The plugin runs as trusted code. It reads selections and source context, same-workspace agents and drafts, sent attachments, settings, and recent conversation text for desktop side questions. On phones, the plugin reads the clipboard only when you tap **Paste as quote**. The **Attach Quote** picker sends typed or pasted text to the connected host for preview. Annotations use Paseo's native draft store. Sending a draft or side question sends that content through the configured agent provider. Copy controls write to the clipboard. Desktop selection capture does not read the clipboard.

Desktop adapters inspect app interfaces and fetch Paseo's own JavaScript bundles from the same origin. App updates can require compatibility updates. The plugin adds no external backend and installs no software at runtime. Disabling it restores native attachment cards without deleting annotations.

Isolated browser checks with the Windows Paseo 0.22.0 renderer cover workspace capture, comment colors on dark and light backgrounds, sent annotations, and the right workspace pane. The mobile preview was tested on an Android emulator. iOS remains untested.
