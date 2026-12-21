# Quote Reply

Reply to several passages in one Paseo message. Each quote and reply travels in the message body so you can read the entire exchange on another device.

## Quote a passage

On desktop, select text in chat, a text file or a Markdown preview. Click **Quote**, write a reply and press Enter to add it to the draft. Shift+Enter inserts a newline. For files, the button names the receiving chat. Editor quotes include the file path and original line range, which can shift after edits.

On a phone, copy a chat passage, tap **Paste as quote**, enter a reply and add it to the draft.

On both platforms, edit or remove text directly in the composer. Add any other instructions and use Paseo’s normal send control when ready.

## Ask in side chat

For a chat quote, **Ask in side chat** sends the question immediately to a separate conversation. It leaves the main draft intact. Desktop opens a tab, preferably on the right. A phone opens the conversation in the current workspace. Each main conversation reuses its available side chat. The action is hidden inside side chats.

## Setup and data

Enable the plugin on the host and allow it on each device. Disable the older quote plugin if present. Desktop requires Paseo 0.11.4 or later. Side chats require the workspace layout API. For cross-device quotes, we recommend Paseo 0.22.2 or later on both devices. Older desktop apps without the composer API still use attachments. Existing quotes stay unchanged. No additional accounts, tokens or external tools are needed.

The plugin reads selections, chats in the workspace, drafts, older quote attachments and source preferences. The host stores separate settings for chat, files and Markdown. Mobile shows the shared chat setting. The plugin reads the clipboard on explicit paste.

Paseo sends your messages to the configured model provider. A new side chat receives the question, selected passage and a limited excerpt of the main thread. Further questions use the side chat’s history. Desktop integration reads same-origin Paseo scripts to identify native components. Host updates may affect compatibility.
