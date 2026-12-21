# Paseo plugins

English | [简体中文](README.zh-CN.md)

The two plugins install independently. Quote Reply stays at the repository root to preserve its Git install URL.

| Plugin | Local install from the repository root | Purpose |
| --- | --- | --- |
| [Quote Reply](OVERVIEW.md) | `paseo plugin install .` | Quote passages, reply to them, or ask in a side chat |
| [Create Empty Workspace](plugins/workspace-preview/OVERVIEW.md) | `paseo plugin install ./plugins/workspace-preview` | Open a native New Tab without starting a chat |

Run `npm ci --ignore-scripts`, `npm run typecheck` and `npm test` at the root to check both plugins. Reload the one you changed with `paseo plugin reload quote-notes` or `paseo plugin reload workspace-preview`.

## Quote Reply

**Possibly the best way to quote and reply in Paseo.**

Quote several passages, write a reply to each one, and send them all in one message. Want to explore one point first? Open a side chat on desktop or mobile without disturbing your draft.

![The quote count above the composer opens a list with a chat passage and a file selection](assets/desktop.png)

## Desktop

1. Select text in a conversation and click **Quote**. In a text editor or Markdown preview, the button names the receiving chat. It prefers the last focused chat in this workspace. Use the arrow to switch chats.
2. Check the passage, write your reply, then click **Add to draft**. Enter inserts a newline. Ctrl+Enter or ⌘+Enter saves. Cancel, Escape or clicking outside discards the current edit.
3. From the first quote onward, a single count appears above the composer. Click it to review, edit or remove individual entries. Quote borders and action buttons follow Paseo’s accent color.
4. Send the draft with Paseo’s regular controls. Each original and reply travels in one attachment.

You can quote several sections of the same file. Click the filename to open it. For text editor selections, the plugin asks Paseo to scroll to the original line range. Edits can shift the lines. Markdown preview selections open the file without a line number. The draft keeps the selected text and leaves the source view free of persistent markers.

Expand a sent quote to read or copy the complete text. When Paseo retains the source metadata, the filename also opens from here. Other attachments keep their native controls.

## Side chat

![Main draft on the left and a separate native conversation on the right](assets/side-chat.png)

Select chat text and click **Quote** on desktop, or copy it and tap **Paste as quote** on a phone. Enter a question and choose **Ask in side chat**. This action **sends the question and quote immediately**. Your main draft stays intact.

- Desktop opens a separate Agent tab, preferably in a right pane. Paseo handles placement when a split is unavailable. Close the tab to start fresh next time.
- A phone opens an editable tab. Tap the main conversation’s name above the composer to go back. Leave the side chat open to reuse it next time.
- Each main conversation reuses its own side chat. Additional questions carry the new selection and queue if the agent is busy.
- Quotes and draft replies work inside a side chat. Continue the discussion in its composer. The plugin keeps side chats to one level.
- A new side chat uses the main conversation’s model and related settings. It gets up to eight recent turns and, when identifiable, the source message, within a text budget. Follow-ups use the side chat’s own history.

## Phone

Connect to the same host. In Settings → Plugins, allow **Quote Reply** to run on this device.

1. Select and copy a passage from chat. Tap **Paste as quote** above the composer.
2. Write a reply in the [bottom sheet](assets/mobile.png) and tap **Add to draft**. If clipboard access is unavailable, paste the passage manually.
3. Tap the quote count to review, edit or remove a pair. Add any overall instructions and send once. Paseo’s attachment summary refers to the same quotes.

The plugin reads the clipboard only when you tap **Paste as quote**. The app’s text renderer controls selection boundaries and **Copy as Markdown**. File selection is available on desktop.

## Setup

Desktop support starts at Paseo 0.11.4. Side chats need the [workspace layout API](https://paseo.sh/docs/reference/plugins#workspace-layout). The phone workflow was tested on Paseo 0.22.0 in an Android emulator. iOS is untested.

Quote Reply keeps the plugin ID `quote-notes`. Disable the older `quote` plugin if installed. Back up settings before switching installation sources. For a new installation from this repository, run the following on the Paseo host.

```sh
paseo plugin add git:wooly99/paseo-plugins
```

Enable the plugin in Settings → Plugins. Desktop has separate switches for chat, files and Markdown previews. Mobile shows the shared chat switch. These settings belong to the host. Disabling a source leaves existing quotes intact.

## Data and development

The plugin runs as trusted code and reads selections, receiving chats, drafts, sent attachments and plugin preferences. Desktop integration inspects Paseo’s own same-origin scripts to locate the UI and draft interfaces. App upgrades can require adapter updates. Disabling the plugin leaves saved quotes as native attachments.

Paseo sends messages and side chat questions to the configured model provider. The phone attachment picker under **+** sends its search input to the current host for preview. No separate backend, account or token is required.

For development, install from the repository root and reload the plugin after edits.

```sh
npm ci --ignore-scripts
paseo plugin install .
npm run typecheck
npm test
paseo plugin reload quote-notes
```

Tests load modules from a local Paseo installation. Set `PASEO_BUNDLE` to the app’s `index-*.js` file to check a different build. The tests do not install the plugin or send agent messages.

## Credits and license

Independently maintained by [wooly99](https://github.com/wooly99/paseo-plugins). Based on [Codex Style Annotations by xzthemeofsss](https://github.com/xzthemeofsss/paseo-plugins) and [paseo-quote by Chechulin Serhii](https://github.com/keefeere/paseo-quote). Original copyright and [MIT license](LICENSE) retained.
