# Paseo 插件

[English](README.md) | 简体中文

仓库包含两个可以独立安装的插件。引用回复保留在根目录，原有 Git 安装地址继续可用。

| 插件 | 本地安装命令（在仓库根目录执行） | 用途 |
| --- | --- | --- |
| [引用回复](OVERVIEW.zh-CN.md) | `paseo plugin install .` | 逐段引用、回复或发起侧聊 |
| [创建空工作区](plugins/workspace-preview/OVERVIEW.md) | `paseo plugin install ./plugins/workspace-preview` | 从「新建 workspace」直接进入原生「新建标签页」，无需发起聊天 |

两个插件共用根目录的开发依赖。在根目录执行 `npm ci --ignore-scripts`、`npm run typecheck` 和 `npm test` 即可检查两者。修改后使用 `paseo plugin reload quote-notes` 或 `paseo plugin reload workspace-preview` 重载对应插件。

## 引用回复（Quote Reply）

**可能是 Paseo 上最好用的引用回复插件。**

逐段引用，分别回复，一次发送。想先聊透其中一点？电脑和手机上都能针对这段话开个侧聊，主对话的草稿原样保留。

![点开输入框上方的「2 条引用」，查看一条聊天引用和一条文件引用](assets/desktop.zh-CN.png)

## 桌面端

1. 在聊天里选中文字，点选区旁的「引用」。在文本编辑器和 Markdown 预览里，按钮会显示接收对话。默认优先选择当前工作区最近聚焦的聊天，点箭头可以切换。
2. 核对原文，写下回复，点「加入草稿」。Enter 换行，Ctrl+Enter 或 ⌘+Enter 加入草稿。取消、Esc 或点击浮窗外会放弃本次输入。
3. 从第一条起，输入框上方只显示「N 条引用」。点开后可逐条查看、编辑或删除。引用边线和操作按钮跟随 Paseo 的主题色。
4. 用 Paseo 自带的发送按钮统一发送。每段原文和它的回复放在同一个附件里。

同一个文件可以引用多段。点击引用的文件名会打开文件，文本编辑器的引用会请求 Paseo 滚到当时的行号。文件修改后行号可能偏移，Markdown 预览只打开文件。选文会随草稿保存，不在原文上长期画高亮或图钉。

已发送的引用可以展开、复制全文。Paseo 保留来源信息时，也可以从这里打开文件。普通附件保持原样。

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
3. 点「N 条引用」核对、修改或删除各组内容。写好正文后一起发送。Paseo 原生的附件摘要指向同一批引用，每组只会发送一次。

插件只在点击「粘贴为引用」时读取剪贴板。手机选区的边界和「复制为 Markdown」由应用的文本组件控制。文件选区仅在桌面端可用。

## 安装与设置

桌面适配 Paseo 0.11.4 起的版本，侧聊需要[工作区布局接口](https://paseo.sh/docs/reference/plugins#workspace-layout)。手机端已在 Android 模拟器上用 Paseo 0.22.0 验证，iOS 尚未实测。

引用回复沿用安装标识 `quote-notes`。如已安装旧版 `quote` 插件，请先停用。切换安装来源前请先备份设置。首次安装可在 Paseo 主机上执行以下命令。

```sh
paseo plugin add git:wooly99/paseo-plugins
```

在「设置 → 插件」启用插件。桌面可分别开关聊天、文件和 Markdown 预览，手机只显示聊天开关。设置由同一主机上的设备共享。关闭开关不删除已有引用。

## 数据与开发

插件以受信任代码运行。它读取选区、接收对话、草稿、已发送附件和引用设置。桌面端会从同源加载 Paseo 自身的脚本来识别界面与草稿接口，宿主升级可能需要重新适配。停用后已保存的引用仍保留为原生附件。

发送消息或侧聊提问时，Paseo 将内容交给配置的模型供应商。手机「+」菜单中的引用搜索会将输入发给当前主机生成预览。插件没有独立后端，无需额外账号或令牌。

本地开发时从仓库根目录安装，修改代码后重载插件。

```sh
npm ci --ignore-scripts
paseo plugin install .
npm run typecheck
npm test
paseo plugin reload quote-notes
```

测试使用本机 Paseo 的 JavaScript 模块，可用 `PASEO_BUNDLE` 指定应用包的 `index-*.js` 文件。测试本身不会安装插件或向 Agent 发送消息。

## 来源与许可

由 [wooly99](https://github.com/wooly99/paseo-plugins) 独立维护。基于 [xzthemeofsss 的 Codex Style Annotations](https://github.com/xzthemeofsss/paseo-plugins) 和 [Chechulin Serhii 的 paseo-quote](https://github.com/keefeere/paseo-quote)，保留原始 [MIT 许可](LICENSE)和版权声明。
