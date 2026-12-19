# Codex Style Annotations

English | [简体中文](README.zh-CN.md)

Pair each passage with its own reply, then send the whole draft through Paseo. Leave the main message box free for instructions that apply to every quote. The plugin keeps the ID `quote-notes`.

![A reply popover and two draft entries, one from chat and one from a file](assets/desktop.png)

## Desktop

1. Select text in a conversation and click **Quote**. In a text editor or Markdown preview, the button names the receiving chat. It prefers the last focused chat in this workspace. Use the arrow to switch chats.
2. Check the passage, write your reply, then click **Add to draft**. Enter inserts a newline. Ctrl+Enter or ⌘+Enter saves. Cancel, Escape or clicking outside discards the current edit.
3. Repeat for other passages. The composer shows one or two entries directly. At three or more, click the count to review, edit or remove individual entries.
4. Send the draft with Paseo’s regular controls. Each original and reply travels in one attachment.

You can quote several sections of the same file. Click the filename to open it. For text editor selections, the plugin asks Paseo to scroll to the original line range. Edits can shift the lines. Markdown preview selections open the file without a line number. The draft keeps the selected text and leaves the source view free of persistent markers.

Expand a sent quote to read or copy the complete text. When Paseo retains the source metadata, the filename also opens from here. Other attachments keep their native controls.

## Side chat

![Main draft on the left and a separate native conversation on the right](assets/side-chat.png)

Select chat text, click **Quote**, enter a question and choose **Ask in side chat**. This action **sends the question and quote immediately**. Your main draft stays intact.

- The first question opens a separate Agent tab, preferably in a right pane. Paseo handles placement when a split is unavailable.
- Each main conversation reuses its own open side chat. Additional questions carry the new selection and queue if the agent is busy. Close the tab to start fresh next time.
- Quotes and draft replies work inside a side chat. Continue the discussion in its composer. The plugin keeps side chats to one level.
- A new side chat uses the main conversation’s model and related settings. It gets up to eight recent turns and, when identifiable, the source message, within a text budget. Follow-ups use the side chat’s own history.

## Phone

Connect to the same host. In Settings → Plugins, allow Codex Style Annotations to run on this device.

1. Select and copy a passage from chat. Tap **Paste as quote** above the composer.
2. Write a reply in the [bottom sheet](assets/mobile.png) and tap **Add to draft**. If clipboard access is unavailable, paste the passage manually.
3. Tap the quote count to review, edit or remove a pair. Add any overall instructions and send once. Paseo’s attachment summary refers to the same quotes.

The plugin reads the clipboard only when you tap **Paste as quote**. The app’s text renderer controls selection boundaries and **Copy as Markdown**. File selection and side chat entry points are on desktop.

## Setup

These instructions cover the local `feat/mobile` branch. Desktop support starts at Paseo 0.11.4. Side chats need the [workspace layout API](https://paseo.sh/docs/reference/plugins#workspace-layout). The phone workflow was tested on Paseo 0.22.0 in an Android emulator. iOS is untested.

Disable the older `quote` plugin if installed. Back up settings before changing the installation source of an existing `quote-notes` plugin. Run the install command once in the local checkout.

```sh
paseo plugin install .
```

Enable the plugin in Settings → Plugins. Desktop has separate switches for chat, files and Markdown previews. Mobile shows the shared chat switch. These settings belong to the host. Disabling a source leaves existing quotes intact.

## Data and development

The plugin runs as trusted code and reads selections, receiving chats, drafts, sent attachments and plugin preferences. Desktop integration inspects Paseo’s own same-origin scripts to locate the UI and draft interfaces. App upgrades can require adapter updates. Disabling the plugin leaves saved quotes as native attachments.

Paseo sends messages and side chat questions to the configured model provider. The phone attachment picker under **+** sends its search input to the current host for preview. No separate backend, account or token is required.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin reload quote-notes
```

Tests load modules from a local Paseo installation. Set `PASEO_BUNDLE` to the app’s `index-*.js` file to check a different build. The tests do not install the plugin or send agent messages.

## Credits and license

Independently maintained by [wooly99](https://github.com/wooly99/paseo-plugins). Based on [Codex Style Annotations by xzthemeofsss](https://github.com/xzthemeofsss/paseo-plugins) and [paseo-quote by Chechulin Serhii](https://github.com/keefeere/paseo-quote). Original copyright and [MIT license](LICENSE) retained.
