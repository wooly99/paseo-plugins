# Create Empty Workspace

English · [简体中文](OVERVIEW.md)

Open a project in Paseo without sending a message. This plugin adds one button to the New workspace form. It uses the native New Tab, Files and Changes views.

## Use

1. Choose the host and project, then select the project directory.
2. Press **创建空工作区**. The button appears before the project picker on desktop and above it on a phone.
3. Browse the native Explorer. On a small screen, open it from Paseo's own controls. Open Agent, Terminal or Diff when needed.

Selecting a project alone creates nothing. Each deliberate press creates a regular workspace, which stays available until you archive it yourself. The plugin never sends a prompt or starts an agent.

## Install

Requires Paseo 0.22.1 or newer. Run this on the Paseo host or use the [local development instructions](../../README.md#work-from-a-local-checkout).

```sh
paseo plugin install git:wooly99/paseo-plugins:plugins/workspace-preview
```

## Scope

The plugin works in the project directory. It does not create a Git worktree. On desktop and web, it checks the current form for an existing worktree before creating a workspace. The mobile app labels the project directory as the target. A native client without sibling layout support keeps the button at the default position.

All code runs in the Paseo client. It uses the selected host's project and workspace APIs. The plugin does not read file contents or chat drafts.
