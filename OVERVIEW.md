# Codex Style Annotations

Reply to several passages in one Paseo message. Each quote stays with its own reply. Use the main composer for instructions that apply to all of them.

## Quote a passage

On desktop, select text in chat, a text file or a Markdown preview. Click **Quote**, write a reply and choose **Add to draft**. For files, the button names the receiving chat. The composer shows up to two pairs directly and groups longer lists behind a count. Click a filename to reopen the source. Editor quotes include the original line range, which can shift after edits.

On a phone, copy a chat passage, tap **Paste as quote**, enter a reply and add it to the draft. Tap the quote count to edit or remove entries. Use Paseo’s normal send control when ready.

## Ask in side chat

For a desktop chat selection, **Ask in side chat** sends the question immediately to a separate Agent tab, preferably on the right. It leaves the main draft intact. Each main conversation reuses its open side chat. Close that tab to start a new discussion next time. The action is hidden inside side chats.

## Setup and data

Enable the plugin on the host and allow it on each device. Disable the older quote plugin if present. Desktop requires Paseo 0.11.4 or later. Side chats require the workspace layout API. The phone flow was tested on Android with Paseo 0.22.0. iOS is untested. No additional accounts, tokens or external tools are needed.

The plugin reads selections, chats in the workspace, drafts, sent attachments and source preferences. The host stores separate settings for chat, files and Markdown. Mobile shows the shared chat setting. The plugin reads the clipboard on explicit paste. The attachment picker sends search input to the host for preview.

Paseo sends your messages to the configured model provider. A new side chat receives the question, selected passage and a limited excerpt of the main thread. Further questions use the side chat’s history. Desktop integration reads same-origin Paseo scripts to identify native components. Host updates may affect compatibility.
