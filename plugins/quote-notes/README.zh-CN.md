# 引用回复（Quote Reply）

[English](README.md) | 简体中文

选中多段文字，分别写好回复，再一次发送。想先讨论其中一段，可以开个侧聊，主对话的草稿会原样保留。

桌面和手机都把新引用追加到消息正文。另一台设备打开已发送的消息时，即使没有启用插件，也能读到原文和回复。例如，引用文件第 40 行后，输入框里会出现下面这段文字。

```text
引用来源：README.md:40
> reload

请补充重新加载的说明。
```

## 桌面端

1. 在聊天里选中文字，点选区旁的「引用」。在文本编辑器和 Markdown 预览里，按钮会显示接收对话。默认优先选择当前工作区最近聚焦的聊天，点箭头可以切换。
2. 核对原文，写下回复，按 Enter 或点「加入草稿」。Shift+Enter 换行，Ctrl+Enter 或 ⌘+Enter 也能保存。取消、Esc 或点击浮窗外会放弃本次输入。
3. 可以继续引用其他段落，直接在输入框中编辑或删除文字，再用 Paseo 自带的发送按钮一起发送。已有正文和普通附件会保留。

文本编辑器的引用包含文件路径和选中时的行号，例如 `README.md:40` 或 `src/main.ts:12-18`。文件修改后行号可能偏移。Markdown 预览仅标注文件路径和预览来源。

旧版桌面应用缺少输入框接口时沿用附件模式。旧引用不会自动转换。原有附件仍在的桌面端可以继续展开查看，但其他设备可能缺少这些历史附件。

## 侧聊

![左边保留主对话和草稿，右边是独立的 Paseo 对话](assets/side-chat.zh-CN.png)

桌面端选中聊天文字，点「引用」。手机端复制选文，点「粘贴为引用」。写下问题后点「侧聊提问」，会**直接发送选文和问题**，主对话的草稿保持原样。

- 桌面优先在右侧窗格打开一个独立的 Agent 标签。空间不足时由 Paseo 安排标签。关闭该标签后再提问会新建侧聊。
- 手机上直接打开带输入框的独立标签。点输入框上方的主对话名称即可返回，侧聊标签开着时再次提问会回到同一条侧聊。
- 每个主对话复用自己的侧聊。追问会带上新的选文，侧聊忙时排队。
- 侧聊里可以引用和回复。继续讨论用它自己的输入框，不会再开一层侧聊。
- 首次创建时沿用主对话的模型等设置，并带入最多八轮近期对话和能匹配到的来源消息，受长度限制。后续提问沿用侧聊自身的上下文。

## 手机端

首次连接主机后，在手机「设置 → 插件」中允许「Quote Reply」在此设备上运行。

1. 长按聊天文字，选中一段并复制。点输入框上方的「粘贴为引用」。
2. 在[底部弹窗](assets/mobile.zh-CN.png)中写下这一段的回复，点「加入草稿」。如果系统不允许读取剪贴板，可以手动粘贴原文。
3. 在输入框直接核对、修改或删除文字，补充说明后一起发送。

插件只在点击「粘贴为引用」时读取剪贴板。手机选区的边界和「复制为 Markdown」由应用的文本组件控制。文件选区仅在桌面端可用。

## 安装与设置

桌面端支持 Paseo 0.11.4 及以上版本。跨设备正文引用需要支持 [`client.composers`](https://paseo.sh/docs/reference/plugins#reach-a-composer-by-reference) 的应用，建议两端使用 Paseo 0.22.2 或更新版本。侧聊需要[工作区布局接口](https://paseo.sh/docs/reference/plugins#workspace-layout)。

在 Paseo 主机上选择 Git 安装或下方的本地安装。安装和测试都无需向模型发送消息。

- 如果装过旧版 `quote`，请先停用。
- 如果已装 `quote-notes`，切换来源或目录前请**先备份设置**。默认设置文件是 `~/.paseo/plugin-settings/quote-notes/annotation-kinds.json`，未保存过设置时可能不存在。执行 `paseo plugin remove quote-notes` 解除旧绑定后再安装。移除会清除设置并删除受管安装目录，请先保存其中的改动。恢复设置文件后，执行 `paseo plugin reload quote-notes`。

### 从 Git 安装

```sh
paseo plugin install git:wooly99/paseo-plugins:plugins/quote-notes
```

在「设置 → 插件」中启用。桌面端可分别开关聊天、文件和 Markdown 预览，手机端只显示聊天开关。设置由同一主机上的设备共享，关闭开关会保留已有引用。

### 从本地仓库安装

在 `paseo-plugins` 仓库根目录执行以下命令。

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin install ./plugins/quote-notes
```

测试使用本机 Paseo 的 JavaScript 模块。可用 `PASEO_BUNDLE` 指定应用包的 `index-*.js` 文件。修改代码后运行 `paseo plugin reload quote-notes`。

## 数据与权限

插件以受信任代码运行，读取选区、接收对话、草稿、旧版引用附件和引用设置。桌面端从同源加载 Paseo 自身的脚本来识别界面和草稿接口，应用升级后可能需要重新适配。

加入草稿时不会请求模型。发送消息或侧聊提问时，Paseo 将内容交给配置的模型供应商。无需额外账号或令牌。

## 来源与许可

由 [wooly99](https://github.com/wooly99/paseo-plugins) 独立维护。基于 [xzthemeofsss 的 Codex Style Annotations](https://github.com/xzthemeofsss/paseo-plugins) 和 [Chechulin Serhii 的 paseo-quote](https://github.com/keefeere/paseo-quote)，保留原始 [MIT 许可](LICENSE)和版权声明。
