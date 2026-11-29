# dsbot-todolist

> ds-bot 的会话级待办飞出面板：静默将群聊进展或待拍板断点提炼为带快照的待办、一键恢复推进、撤销误删，全部由插件自有 SQLite 持久化。

<p align="center">
  <a href="../../CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="版本 0.1.0"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 许可证"></a>
  <a href="./plugin/package.json"><img src="https://img.shields.io/badge/storage-SQLite%20(node%3Asqlite)-339933?style=flat-square" alt="基于 node:sqlite 的存储"></a>
</p>

[安装](#安装) · [功能](#功能) · [常见问题](#常见问题) · [dsbot-addons](../../README.zh-CN.md) · [English](./README.md) · 中文

<p align="center">
  <img src="../../docs/images/todolist/todolist-flyout.gif" alt="顶栏清单按钮打开当前会话的待办飞出面板" width="640">
</p>

## 安装

需要 DSH Web 上的 ds-bot 0.3.x+（Node.js 22+）。Cordis 与 npm 包名统一为 `dsbot-todolist`。进入本包的父目录（仓库中的 `packages/`）：

```bash
dsh plugin --profile web add file:./dsbot-todolist/plugin
```

重载 DSH Web，并在 web profile 中确认 `dsbot-todolist`。各会话待办与快照统一存放在 `data/dsbot-todolist/todos.sqlite`；安装前无需构建或安装依赖。

## 功能

### 面板与条目

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **顶栏入口** | 在原生胶囊旁放置清单图标，并适配窄屏位置。 | 位于 DSH Web 顶栏。 |
| **响应式飞出面板** | 打开桌面浮层或窄屏底部抽屉，具有原生 dialog 语义。 | 点击外部关闭面板。 |
| **会话隔离** | 以当前宿主会话为 scope，仅在未选择会话时使用 `global`。 | 切换会话会重载状态并清空临时撤销数据。 |
| **50 码点文本** | trim 后最多允许 50 个 Unicode 码点，不按 UTF-16 码元计数。 | 输入、客户端渲染与宿主校验使用同一上限。 |
| **可读条目行** | 提供勾选框、左侧恢复推进按钮、两行标签、快照卡、删除及独立已完成区域。 | 完成状态、快照与展开状态仅属于所选会话。 |

### 记入与恢复

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **内联输入框** | 从一行扩展到四行；回车新增并显示新条目。 | 请求失败会保留正在输入的内容并显示错误。 |
| **撤销删除** | 从绑定 scope 的临时缓冲区恢复误删条目。 | 关闭面板或切换会话会丢弃缓冲区。 |
| **CAS 与重放** | 全量提交 `{rev, items}`，仅在成功时递增修订号。 | 过期写入返回 409 后，在同一 scope 重取并重放同一意图一次。 |
| **记入待办** | 在输入框菜单加入「记入待办」，在宿主侧经 `ctx.llm` 静默调用群管理员模型。 | 绝不向活群聊发消息；每次点击最多产出 1 条待办。 |
| **分态优先级** | 优先捕获纯文字待拍板与中途断点（`done: false`），已完整交付闭环则记为 `done: true`。 | 确定性核验原文证据片段，失败时最多定向修复 1 次。 |
| **一键恢复推进** | 在每条未完成待办左侧提供恢复按钮与 1 行轻确认栏（`Shift+Click` 直接发送）。 | 经 `/api/bot` `send` 以队列模式向 `@管理员` 投递结构化交接包，不触碰 `room.goal`。 |

<p align="center">
  <img src="../../docs/images/todolist/todolist-composer-undo.gif" alt="输入框回车新增待办，误删后原地撤销" width="640" loading="lazy">
</p>

## 数据与写入契约

| 资源 | 规则 |
| --- | --- |
| web profile 中的 `data/dsbot-todolist/todos.sqlite` | 单库 WAL SQLite（`scopes`、`todos`、`todo_contexts`），派生自 `config.dataPath` 同目录；已有 `scopes/*.json` 一次性迁移并归档备份。 |
| `GET /api/dsbot-todolist/todos?scope=<key>` | 读取单个 scope 的当前修订号与 8 字段条目；可选 `withContext=1` 在顶层附加 `contexts`。 |
| `PUT /api/dsbot-todolist/todos?scope=<key>` | 以 `{rev, items}` 替换一个 scope，并携带显式非空的 `X-Dsbot-Todolist-Actor` 头。 |
| `POST /api/dsbot-todolist/capture?scope=<key>` | 宿主单飞静默提炼当前群聊窗口，原子落盘 0 或 1 条待办、快照与增量水位。 |
| `POST /api/dsbot-todolist/resume-mark?scope=<key>` | 记录 `{id, requestId}` 并递增 `resumeCount`，不改动修订号或条目文本。 |
| 持久性与上限 | `BEGIN IMMEDIATE` WAL 事务；单次 PUT 最多 200 条、64 KiB；安全 scope/id 文法；每条最多 50 码点；过期修订号返回 HTTP 409。 |

全部路由使用 DSH 已鉴权的 connection 服务。写入在 SQLite 事务内串行执行，不同 scope 保持独立修订号。插件绝不写入 ds-bot 的群状态或记忆文件。

## 常见问题

**待办和快照保存在哪里？**

web profile 下的 `data/dsbot-todolist/todos.sqlite`。旧版 `todos.json` 与 `scopes/*.json` 会在首次访问时自动迁移一次并保留带时间戳的备份。

**两个浏览器窗口同时编辑会怎样？**

过期写入收到 409。客户端读取最新修订号，将原始意图重放一次，而不是静默丢弃任一更新。

**点击「记入待办」会暂停正在运行的 Bot 或往群里发消息吗？**

不会。提炼全程在宿主侧通过 `ctx.llm` 调用群管理员模型静默完成（不可直调时自动回退默认模型），既不污染群聊也不暂停任何 Bot。

**为什么记入的条目直接进了「已完成」区域？**

当本次群聊窗口已完整交付闭环、且没有待拍板卡点或未完断点时，条目会以 `done: true` 落盘留痕，避免污染未完成待办角标。

**切换会话后还能撤销删除吗？**

不能。撤销数据有意保持临时性，并绑定删除时的 scope 与面板生命周期。

## 更多插件

本包属于 [dsbot-addons](../../README.zh-CN.md)。其他可独立安装的插件见根指南。

## 开发

浏览器源码位于 `src/client/`；根共享构建器生成 `plugin/lib/client.js` 及 source map。从仓库根目录执行 `npm run build`、`npm run check` 和 `npm test`。源码边界与隔离测试要求见[贡献指南](../../CONTRIBUTING.zh-CN.md)。

## 许可证

与仓库一致，采用 [Apache License 2.0](../../LICENSE)。
