<div align="center">

# dsbot-addons

面向 DSH Web 的 ds-bot 用户层插件：更清晰的侧栏、有血缘的群聊，以及按会话隔离的待办。

<a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="版本 0.1.0"></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 许可证"></a>
<a href="./package.json"><img src="https://img.shields.io/badge/Node.js-%E2%89%A522-339933?style=flat-square" alt="Node.js 22 或更高版本"></a>

[插件](#插件) · [快速开始](#快速开始) · [贡献指南](./CONTRIBUTING.zh-CN.md) · [English](./README.md) · 中文

</div>

三个可独立安装的插件通过 DSH 用户层扩展 ds-bot，不编辑 ds-bot 安装目录。

- **宿主零侵入。** 每个插件使用自己的宿主模块、浏览器客户端和 profile patch，不改动 ds-bot。
- **自包含交付。** 每个 `plugin/` 目录均含可直接安装的 ESM 宿主、浏览器产物、清单与 profile patch。
- **数据隔离。** 插件数据只落在文档注明的 profile 自有位置；开发和测试使用临时存储，不接触个人 profile。

## 插件

### dsbot-sidebar-enhance

<p align="center">
  <img src="./docs/images/sidebar-enhance/se-group-pill-spring.gif" alt="折叠侧栏旁的会话胶囊随点击折叠与展开" width="640">
</p>

用会话名与分组胶囊保留折叠态辨识度，汇聚未读、等你回答、等你批准状态，提供智能排序，以及跨浏览器客户端同步的 12 色分组色板。

[功能与安装](./packages/dsbot-sidebar-enhance/README.zh-CN.md)

### dsbot-group-tree

<p align="center">
  <img src="./docs/images/group-tree/group-tree-lineage.gif" alt="细线缩进血缘树与原生群聊导航" width="640" loading="lazy">
</p>

把群聊切出子群、查看完整祖先链，再通过先预览的流程逐层汇回。SQLite 保存唯一血缘真值，界面沿用宿主原生组件。

[功能与安装](./packages/dsbot-group-tree/README.zh-CN.md)

### dsbot-todolist

<p align="center">
  <img src="./docs/images/todolist/todolist-flyout.gif" alt="顶栏旁按会话隔离的待办飞出面板" width="640" loading="lazy">
</p>

在按会话隔离的飞出面板中记录、完成待办并撤销删除，也可发起单飞的本群进展总结，最长等待回复 180 秒。

[功能与安装](./packages/dsbot-todolist/README.zh-CN.md)

## 快速开始

1. 安装并打开带 DSH Web profile 的 ds-bot。
2. 在上方选择插件，按可独立阅读的安装指南操作。每条命令均要求进入对应包的父目录，再执行 `dsh plugin --profile web add file:./<包名>/plugin`。
3. 重载 Web 界面，从插件文档注明的入口开始使用。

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
