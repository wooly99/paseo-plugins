# Quote Reply

English | [简体中文](README.zh-CN.md)

Quote several passages, write a reply to each, then send them all in one message. Open a side chat to discuss one passage while keeping your main draft intact.

![The quote count above the composer opens a list with a chat passage and a file selection](assets/desktop.png)

## Desktop

1. Select text in a conversation and click **Quote**. In a text editor or Markdown preview, the button names the receiving chat. It prefers the last focused chat in this workspace. Use the arrow to switch chats.
2. Check the passage, write your reply, then press Enter or click **Add to draft**. Shift+Enter inserts a newline. Ctrl+Enter and ⌘+Enter still save the reply. Cancel, Escape or clicking outside discards the current edit.
3. From the first quote onward, a single count appears above the composer. Click it to review, edit or remove individual entries. Quote borders and action buttons follow Paseo’s accent color.
4. Use Paseo’s send shortcut or button. At send time the plugin combines your message, quotes and replies into one text message. You can leave the main input empty. Other attachments go through as usual.

You can quote several sections of the same file. Click the filename to open it. For text editor selections, the plugin asks Paseo to scroll to the original line range. Edits can shift the lines. Markdown preview selections open the file without a line number. The draft keeps the selected text and leaves the source view free of persistent markers.

New messages show the same quotes in the chat history on desktop and phone. Editor quotes include paths and line numbers such as `README.md:40` or `src/main.ts:10-15`. Older quote attachments remain available on devices that retained them.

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
3. The passage and reply appear at the end of the message. Each new pair starts a separate paragraph with one blank line between pairs. Edit the text in the composer or repeat the steps to quote another passage.
4. Tap Paseo’s regular send button. You can include images and files in the same message. Both devices show the quoted text in chat history.

The plugin reads the clipboard only when you tap **Paste as quote**. The native phone apps in Paseo 0.23.0 do not expose chat selections or the system selection menu to plugins, so copy the passage first. File selection is available on desktop.

## Setup

Desktop support starts at Paseo 0.11.4. Merging quotes at send time was tested on 0.22.2 and 0.23.0. The rich-text composer preserves file paths and commands. Versions without compatible send controls or composer APIs keep using attachments. Side chats need the [workspace layout API](https://paseo.sh/docs/reference/plugins#workspace-layout). The phone draft flow has been tested in a browser harness. Physical Android and iOS devices remain untested.

Choose one installation method on your Paseo host. Installation and tests require no messages to a model.

- Disable the older `quote` plugin if installed.
- If `quote-notes` is already installed, **back up its settings** before changing source or directory. By default the file is `~/.paseo/plugin-settings/quote-notes/annotation-kinds.json`. It may be absent if you never saved settings. Run `paseo plugin remove quote-notes` to remove the old binding before reinstalling. Removal deletes the settings and any managed installation directory, so save edits there first. After restoring the settings file, run `paseo plugin reload quote-notes`.

### Install from the plugin registry

```sh
paseo plugin install wooly99/quote-notes
```

The registry supplies the reviewed version. Direct npm and Git installations follow their respective sources for updates.

### Install from npm

```sh
paseo plugin install npm:@xmmx/paseo-quote-notes
```

### Install from Git

```sh
paseo plugin install git:wooly99/paseo-plugins:plugins/quote-notes
```

Enable the plugin in Settings → Plugins. Desktop has separate switches for chat, files and Markdown previews. Mobile shows the shared chat switch. These settings belong to the host. Disabling a source leaves existing quotes intact.

### Install from a local checkout

Run these commands from the root of the `paseo-plugins` repository.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin install ./plugins/quote-notes
```

Tests load modules from a local Paseo installation. Set `PASEO_BUNDLE` to the app’s `index-*.js` file to check a different build. After editing the code, run `paseo plugin reload quote-notes`.

## Data and permissions

The plugin runs as trusted code and reads selections, receiving chats, drafts, sent attachments and plugin preferences. Desktop integration inspects Paseo’s own same-origin scripts to locate the UI and draft interfaces. App upgrades can require adapter updates. Disabling the plugin leaves saved quotes as native attachments.

Adding a quote to a draft makes no model request. Paseo sends messages and side chat questions to the configured model provider. No separate backend, account or token is required.

## Credits and license

Independently maintained by [wooly99](https://github.com/wooly99/paseo-plugins). Based on [Codex Style Annotations by xzthemeofsss](https://github.com/xzthemeofsss/paseo-plugins) and [paseo-quote by Chechulin Serhii](https://github.com/keefeere/paseo-quote). Original copyright and [MIT license](LICENSE) retained.
