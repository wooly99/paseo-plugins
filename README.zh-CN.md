# Paseo 插件合集

[English](README.md) · 简体中文

这两个 [Paseo](https://paseo.sh) 插件可按需独立安装，也可以在同一台主机上一起使用。

| 插件 | 功能 | Paseo 版本 |
| --- | --- | --- |
| [引用回复](plugins/quote-notes/README.zh-CN.md) | 选中多段文字逐条回复，一次发送。也可以针对某段选文单独侧聊。 | 0.11.4 及以上 |
| [创建空工作区](plugins/workspace-preview/OVERVIEW.md) | 直接打开原生「新建 Agent」空白草稿，无需发消息就能查看「文件」和「更改」。 | 0.22.1 及以上 |

## 从 GitHub 安装

在运行 Paseo 的主机上执行所需插件的安装命令。请在主机上启用插件，并按设备提示允许运行。

```sh
paseo plugin install git:wooly99/paseo-plugins:plugins/quote-notes
paseo plugin install git:wooly99/paseo-plugins:plugins/workspace-preview
```

**以前从仓库根目录装过「引用回复」？** 插件已移到 `plugins/quote-notes`，ID 保持不变。移除旧安装前请先[备份设置](plugins/quote-notes/README.zh-CN.md#安装与设置)。现在每条安装命令都需要指定对应的插件目录。

## 本地开发

在仓库根目录执行以下命令。两个插件共用一份 npm 锁文件。「引用回复」测试会加载本机安装的 Paseo 桌面应用。如果安装位置不同，可以用 `PASEO_BUNDLE` 指定主入口 `index-*.js` 的路径。

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
```

开发时可直接从本地目录安装。若同一 ID 已经从 Git 安装，请先备份设置再切换来源。

```sh
paseo plugin install ./plugins/quote-notes
paseo plugin install ./plugins/workspace-preview
```

改动后先执行 `npm run typecheck`，再按需运行 `paseo plugin reload quote-notes` 或 `paseo plugin reload workspace-preview`。通过 `paseo plugin ls` 可查看实际加载路径。

## 来源与许可

「引用回复」基于 [Codex Style Annotations](https://github.com/xzthemeofsss/paseo-plugins) 和 [paseo-quote](https://github.com/keefeere/paseo-quote)，保留了原始 [MIT 许可](LICENSE)和版权声明。
