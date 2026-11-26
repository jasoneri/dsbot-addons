# dsbot-todolist

> ds-bot 的会话级待办飞出面板：记录并完成工作、撤销误删、请群管理员做一次进展总结，全部由插件自有 JSON 持久化。

<p align="center">
  <a href="../../CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="版本 0.1.0"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 许可证"></a>
  <a href="./plugin/package.json"><img src="https://img.shields.io/badge/storage-scoped%20JSON-339933?style=flat-square" alt="按作用域划分的 JSON 存储"></a>
</p>

[安装](#安装) · [功能](#功能) · [常见问题](#常见问题) · [dsbot-addons](../../README.zh-CN.md) · [English](./README.md) · 中文

<p align="center">
  <img src="../../docs/images/todolist/todolist-flyout.gif" alt="顶栏清单按钮打开当前会话的待办飞出面板" width="640">
</p>

## 安装

需要 DSH Web 上的 ds-bot 0.3.x。Cordis 与 npm 包名统一为 `dsbot-todolist`。进入本包的父目录（仓库中的 `packages/`）：

```bash
dsh plugin --profile web add file:./dsbot-todolist/plugin
```

重载 DSH Web，并在 web profile 中确认 `dsbot-todolist`。各会话待办分别存放在 `data/dsbot-todolist/` 下；安装前无需构建或安装依赖。

## 功能

### 面板与条目

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **顶栏入口** | 在原生胶囊旁放置清单图标，并适配窄屏位置。 | 位于 DSH Web 顶栏。 |
| **响应式飞出面板** | 打开桌面浮层或窄屏底部抽屉，具有原生 dialog 语义。 | 点击外部关闭面板。 |
| **会话隔离** | 以当前宿主会话为 scope，仅在未选择会话时使用 `global`。 | 切换会话会重载状态并清空临时撤销数据。 |
| **50 码点文本** | trim 后最多允许 50 个 Unicode 码点，不按 UTF-16 码元计数。 | 输入、客户端渲染与宿主校验使用同一上限。 |
| **可读条目行** | 提供勾选框、两行标签、全文展开、删除及独立已完成区域。 | 完成与展开状态仅属于所选会话。 |

### 编辑与总结

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **内联输入框** | 从一行扩展到四行；回车新增并显示新条目。 | 请求失败会保留正在输入的内容并显示错误。 |
| **撤销删除** | 从绑定 scope 的临时缓冲区恢复误删条目。 | 关闭面板或切换会话会丢弃缓冲区。 |
| **CAS 与重放** | 全量提交 `{rev, items}`，仅在成功时递增修订号。 | 过期写入返回 409 后，在同一 scope 重取并重放同一意图一次。 |
| **单飞总结** | 在输入框菜单加入「总结本群进展」，发送一条带定稿 prompt 的 `@管理员` 请求。 | 连点不会启动重叠任务。 |
| **180 秒回复窗口** | 最长轮询管理员回复 180 秒，不按中间时间自动重发。 | 超时显示失败；合法的 `- 无进展` 回复不生成待办。 |
| **解析与溯源条目** | 容忍格式差异、剥离元叙述、保留有支撑的进展条目，并标注来源。 | 来源信息保留在无障碍标签中。 |

<p align="center">
  <img src="../../docs/images/todolist/todolist-composer-undo.gif" alt="输入框回车新增待办，误删后原地撤销" width="640" loading="lazy">
</p>

## 数据与写入契约

| 资源 | 规则 |
| --- | --- |
| web profile 中的 `data/dsbot-todolist/todos.json` | 旧版基础路径；已有单作用域文件只迁移一次，并保留带时间戳的备份。 |
| `data/dsbot-todolist/scopes/<scope>.json` | 每个会话或 `global` 兜底的当前隔离状态。 |
| `GET /api/dsbot-todolist/todos?scope=<key>` | 读取单个 scope 的当前内存修订号与条目。 |
| `PUT /api/dsbot-todolist/todos?scope=<key>` | 以 `{rev, items}` 替换一个 scope，并携带显式非空的 `X-Dsbot-Todolist-Actor` 头。 |
| 校验上限 | 每次请求最多 200 条、64 KiB；scope 键和条目 id 使用安全文法；每条最多 50 码点。 |
| 持久性 | 成功的 PUT 响应前已完成原子文件替换；修订号过期返回 HTTP 409。 |

路由使用 DSH 已鉴权的 connection 服务。每个 scope 内写入串行执行，不同 scope 的存储和修订号相互独立。插件绝不写入 ds-bot 的群状态或记忆文件。

## 常见问题

**待办保存在哪里？**

web profile 的 `data/dsbot-todolist/scopes/` 下。文件名是当前会话 scope；未选择会话时使用 `global.json`。

**两个浏览器窗口同时编辑会怎样？**

过期写入收到 409。客户端读取最新修订号，将原始意图重放一次，而不是静默丢弃任一更新。

**为什么总结结束却没有新增条目？**

`- 无进展` 表示没有可记录的已完成进展。未通过校验的格式或内容也不会转成待办。

**为什么总结停止等待？**

单次任务最长等待管理员回复 180 秒，不会在中间超时点自动重发；查看可见错误后，可按需重新发起。

**切换会话后还能撤销删除吗？**

不能。撤销数据有意保持临时性，并绑定删除时的 scope 与面板生命周期。

## 更多插件

本包属于 [dsbot-addons](../../README.zh-CN.md)。其他可独立安装的插件见根指南。

## 开发

浏览器源码位于 `src/client/`；根共享构建器生成 `plugin/lib/client.js` 及 source map。从仓库根目录执行 `npm run build`、`npm run check` 和 `npm test`。源码边界与隔离测试要求见[贡献指南](../../CONTRIBUTING.zh-CN.md)。

## 许可证

与仓库一致，采用 [Apache License 2.0](../../LICENSE)。
