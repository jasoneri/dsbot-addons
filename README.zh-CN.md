<div align="center">

# dsbot-addons

<p>
<a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="版本 0.1.0"></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 许可证"></a>
</p>

[插件](#插件) · [快速开始](#快速开始) · [贡献指南](./CONTRIBUTING.zh-CN.md) · [English](./README.md) · 中文


基于 [DS-Bot](https://github.com/Fei-Craft/DS-Bot)  

</div>

## 插件

### dsbot-sidebar-enhance

https://gist.github.com/user-attachments/assets/0c4da172-7988-48b3-90dd-658947d547ae

[功能与安装](./packages/dsbot-sidebar-enhance/README.zh-CN.md)

### dsbot-group-tree

<p align="center">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231305034_group-tree.webp" alt="细线缩进血缘树与原生群聊导航"  height="230">
</p>

把群聊切出子群、查看完整祖先链，再通过先预览的流程逐层汇回。SQLite 保存唯一血缘真值，界面沿用宿主原生组件。

[功能与安装](./packages/dsbot-group-tree/README.zh-CN.md)

### dsbot-todolist

<p align="left">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231100986_todolist-summary-btn.png" alt="顶栏旁按会话隔离的待办飞出面板" loading="lazy" height="230"> 
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231225545_todolist.webp" alt="顶栏旁按会话隔离的待办飞出面板"  height="230" loading="lazy">
</p>

按会话隔离的飞出面板记录、完成待办并撤销删除，还能静默提炼群聊断点快照、一键恢复推进。

[功能与安装](./packages/dsbot-todolist/README.zh-CN.md)

## 快速开始

1. 安装并打开带 DSH Web profile 的 ds-bot。
2. 在上方选择插件，按可独立阅读的安装指南操作。每条命令均要求进入对应包的父目录，再执行 `dsh plugin --profile web add file:./<包名>/plugin`。
3. 重载 Web 界面，从插件文档注明的入口开始使用。

### 交给 AI Agent 自动安装

直接把下面这段提示词发给你的 AI 编程代理（Claude Code、Codex、Antigravity 或 DSH Bot）：

```text
请克隆本仓库到本地（或直接使用当前工作目录），先确认本机已安装 Node.js >= 22 与 `dsh` 命令，再阅读 `packages/` 下各插件的 README（`dsbot-sidebar-enhance`、`dsbot-group-tree`、`dsbot-todolist`）。若未指定要装哪些插件请先询问我；随后进入 `packages/` 目录，按所选插件执行 `dsh plugin --profile web add file:./<包名>/plugin` 安装到 `web` profile，严禁修改 ds-bot 宿主源码。安装后核验 profile 配置已登记这些插件，并告诉我如何重载 DSH Web 生效。
```

## 开发与验证

开发需要 Node.js 22 或更高版本，无需安装依赖。在仓库根目录执行：

```bash
npm run build
npm run check
npm test
```

`npm run build` 由共享的 `scripts/build-client.mjs` 将 `packages/*/src/client/` 构建为浏览器客户端及 source map；`npm run check` 检查已提交产物与源码是否一致；`npm test` 运行隔离的宿主和纯函数测试。

源码布局、生成物纪律、提交格式与双语规则见[贡献指南](./CONTRIBUTING.zh-CN.md)；用户可感知的变化记录在[更新日志](./CHANGELOG.md)。

## 相关链接

- [ds-bot](https://github.com/Fei2411/DS-Bot) — 本仓库所扩展的宿主项目。
- [DSH 文档](https://github.com/nicepkg/dsh) — DSH 项目与插件环境。
- [贡献指南](./CONTRIBUTING.zh-CN.md) · [Contributing in English](./CONTRIBUTING.md)

## 许可证

三个插件与仓库工具均采用 [Apache License 2.0](./LICENSE)。
