# Create Empty Workspace

English · [简体中文](OVERVIEW.md)

Browse project files and changes in Paseo without sending a message or starting an agent. This plugin adds one button to the New workspace form. It uses Paseo's own New Agent, Files and Changes views.

## Use

1. Choose the host and project, then select the project directory.
2. Press **＋ 空工作区**. On desktop, the button sits to the right of **Import session** below the composer. On phones and narrow browser windows, it sits between **What to launch** and the composer.
3. The workspace opens with a blank **New Agent** draft. Browse Files and Changes without sending anything. On a small screen, open the Explorer from Paseo's own controls.

If **打开工作区** is still visible after five seconds, press **重新打开工作区** or select the workspace in the sidebar. Retrying opens the same workspace without creating another one.

Selecting a project alone creates nothing. Each press creates a regular workspace that stays available until you archive it yourself. The plugin opens the draft only at creation. Returning to a workspace leaves its tabs alone. The plugin never sends a prompt or starts an agent.

## Install

Requires Paseo 0.22.1 or newer. Run this on the Paseo host or use the [local development instructions](../../README.md#work-from-a-local-checkout).

```sh
paseo plugin install git:wooly99/paseo-plugins:plugins/workspace-preview
```

## Scope

The plugin works in the project directory. Choosing a new or existing Git worktree hides the button. Select the project directory to show it again.

All code runs in the Paseo client. The plugin does not read file contents or chat drafts. Desktop and web activate the Agent button in the new workspace. The mobile app uses Paseo's draft link. If either entry point is unavailable, you can still select Agent on the New Tab page.
