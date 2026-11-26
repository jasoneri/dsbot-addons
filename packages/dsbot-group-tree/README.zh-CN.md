# dsbot-group-tree

> 将 ds-bot 群聊切出子群，在原生界面的细线视图中查看血缘，再逐层汇回父群；SQLite 是唯一机器可读的血缘真值。

<p align="center">
  <a href="../../CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="版本 0.1.0"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 许可证"></a>
  <a href="./plugin/package.json"><img src="https://img.shields.io/badge/storage-SQLite%20WAL-003B57?style=flat-square" alt="SQLite WAL 血缘存储"></a>
</p>

[安装](#安装) · [功能](#功能) · [常见问题](#常见问题) · [dsbot-addons](../../README.zh-CN.md) · [English](./README.md) · 中文

<p align="center">
  <img src="../../docs/images/group-tree/group-tree-fork-popup.png" alt="原生群聊菜单打开带子群目标输入的分叉弹层" width="640">
</p>

## 安装

需要 DSH Web 上的 ds-bot 0.3.x，以及支持 Node.js SQLite 的运行环境。进入本包的父目录（仓库中的 `packages/`）：

```bash
dsh plugin --profile web add file:./dsbot-group-tree/plugin
```

重载 DSH Web，并在 web profile 中确认 `dsbot-group-tree` 条目。插件在首次血缘操作时才惰性创建 `bot/dsbot-group-tree.sqlite`；安装本身不读取或修改个人 profile。

## 功能

### 分叉

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **原生菜单动作** | 在原生 Delete 动作前加入「切出子群聊」。 | 仅扩展兼容的群聊菜单，保留所有已有动作。 |
| **目标弹层** | 收集子群用途，提交父群 id 与目标。 | 空请求或非法请求在建群前拒绝。 |
| **事务式流程** | 读取父群，经 ds-bot 建子群，记录血缘边，写入人读 notice，复制指定记忆，并生成目标草稿。 | 后续失败会回滚已建群、血缘边及插件拥有的文件。 |
| **自动导航** | 打开新群，并收拢原生窄屏抽屉。 | 仅在分叉成功后执行。 |

### 血缘

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **SQLite 账本** | 单张 `edges` 表，使用 WAL、busy timeout、带版本的 schema，并在请求结束关闭连接。 | 不将 notice、群记录或旁挂文件当作血缘来源。 |
| **安全祖先链** | 沿父链遍历，显式限制环与深度。 | 异常图返回稳定错误码，不静默截断真值。 |
| **细线血缘树** | 以紧凑缩进、细引导线和普通原生文本行展示层级。 | 使用原生 UI 类和宿主主题 token，不叠加另一套自制控件。 |
| **设置与面板视图** | 在原生设置卡与血缘面板中展示子群和房间深链。 | 无子群的群聊不会出现空血缘卡。 |

<p align="center">
  <img src="../../docs/images/group-tree/group-tree-lineage.gif" alt="细线缩进祖先行通过原生群聊视图进行导航" width="640" loading="lazy">
</p>

### 汇回

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **父群感知动作** | 仅当 SQLite 记录父群时显示「汇入子群」。 | 根群不显示该动作。 |
| **逐层预览** | 从叶子到根遍历，每层先检查直接父群汇回，再报告本层进度。 | 默认预览，不写数据。 |
| **写前复核** | 新增、替换、丢弃均为显式决定；冲突变更需完整签字与部署环境已配置的闸。 | 缺少批准或闸失败会在父群记忆变更前停止。 |
| **保护继承条目** | 分叉时继承的条目不会因汇回自动恢复。 | 执行汇回仅允许以子群的直接父群为目标。 |

<p align="center">
  <img src="../../docs/images/group-tree/group-tree-merge.gif" alt="逐层汇回预览与子群记忆复核" width="640" loading="lazy">
</p>

## 数据与接口边界

| 资源 | 用途 |
| --- | --- |
| web profile 中的 `bot/dsbot-group-tree.sqlite` | 唯一父子血缘账本，采用 WAL 和 `edges` 表。 |
| `POST /api/dsbot-group-tree/fork` | 创建子群与血缘边，失败时回滚。 |
| `POST /api/dsbot-group-tree/tree` | 读取子群、祖先链及叶子到根的汇回投影。 |
| `POST /api/dsbot-group-tree/merge` | 通过显式决定预览或执行直接父群汇回。 |
| web profile 中的 `bot/memory` | 经既有宿主操作和固定汇回路径访问的群记忆。 |

仅这三条 POST 路由经 DSH 已鉴权的 connection 服务注册。ds-bot 继续拥有群状态；本插件不编辑 `state.json`，也不提供通用宿主 API 转发。业务失败使用带稳定 `error.code` 的 `ok:false` 响应。

## 常见问题

**菜单里为什么没有分叉动作？**

确认插件已启用，且原生群聊菜单含 Delete 动作。不兼容的菜单会有意保持原样。

**为什么某个群聊不能汇回？**

该群必须在 SQLite 账本中有父群。群名与 notice 不会创建血缘。

**每次汇回都会立即写入吗？**

不会。默认只预览。执行变更需要显式决定、直接父群目标、冲突所需签字，以及部署环境配置的闸。

**卸载插件会删除血缘或群里的内容吗？**

插件卸载时不会自动删除 SQLite 数据库或群记忆。手动删除前请备份 profile 数据。

## 更多插件

本包属于 [dsbot-addons](../../README.zh-CN.md)。其他可独立安装的插件见根指南。

## 开发

浏览器源码分段位于 `src/client/`，构建为 `plugin/lib/client.js` 及 source map。从仓库根目录执行 `npm run build`、`npm run check` 和 `npm test`。生成物与隔离规则见[贡献指南](../../CONTRIBUTING.zh-CN.md)。

## 许可证

与仓库一致，采用 [Apache License 2.0](../../LICENSE)。
