# Quote Reply

English | [简体中文](README.zh-CN.md)

Quote several passages, write a reply to each, then send them all in one message. Open a side chat to discuss one passage while keeping your main draft intact.

Desktop and mobile append new quotes to the message body. Anyone opening the sent message on another device can read the original and reply even with the plugin disabled. Quoting line 40 of a file produces a draft like this.

```text
Source: README.md:40
> reload

Please explain how to reload the plugin.
```

## Desktop

1. Select text in a conversation and click **Quote**. In a text editor or Markdown preview, the button names the receiving chat. It prefers the last focused chat in this workspace. Use the arrow to switch chats.
2. Check the passage, write your reply, then press Enter or click **Add to draft**. Shift+Enter inserts a newline. Ctrl+Enter and ⌘+Enter still save the reply. Cancel, Escape or clicking outside discards the current edit.
3. Add more passages if needed. Edit or remove text directly in the composer, then send with Paseo’s regular controls. Existing text and other attachments stay in the draft.

Text editor quotes include the file path and original line numbers, such as `README.md:40` or `src/main.ts:12-18`. Edits can shift the lines. Markdown preview selections include the path and preview source only.

Older desktop apps without the composer API still use attachments. Previous quotes stay unchanged. Desktop can expand old quotes where the attachment is still available. Other devices may lack those attachments.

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
3. Edit or remove text directly in the composer. Add any overall instructions and send once.

The plugin reads the clipboard only when you tap **Paste as quote**. The app’s text renderer controls selection boundaries and **Copy as Markdown**. File selection is available on desktop.

## Setup

Desktop support starts at Paseo 0.11.4. Cross-device text quotes need [`client.composers`](https://paseo.sh/docs/reference/plugins#reach-a-composer-by-reference). We recommend Paseo 0.22.2 or later on both devices. Side chats need the [workspace layout API](https://paseo.sh/docs/reference/plugins#workspace-layout).

Choose either Git or a local checkout on your Paseo host. Installation and tests require no messages to a model.

- Disable the older `quote` plugin if installed.
- If `quote-notes` is already installed, **back up its settings** before changing source or directory. By default the file is `~/.paseo/plugin-settings/quote-notes/annotation-kinds.json`. It may be absent if you never saved settings. Run `paseo plugin remove quote-notes` to remove the old binding before reinstalling. Removal deletes the settings and any managed installation directory, so save edits there first. After restoring the settings file, run `paseo plugin reload quote-notes`.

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

The plugin runs as trusted code and reads selections, receiving chats, drafts, older quote attachments and plugin preferences. Desktop integration inspects Paseo’s own same-origin scripts to locate the UI and draft interfaces. App upgrades can require adapter updates.

Adding a quote to a draft makes no model request. Paseo sends messages and side chat questions to the configured model provider. No separate account or token is required.

## Credits and license

Independently maintained by [wooly99](https://github.com/wooly99/paseo-plugins). Based on [Codex Style Annotations by xzthemeofsss](https://github.com/xzthemeofsss/paseo-plugins) and [paseo-quote by Chechulin Serhii](https://github.com/keefeere/paseo-quote). Original copyright and [MIT license](LICENSE) retained.
