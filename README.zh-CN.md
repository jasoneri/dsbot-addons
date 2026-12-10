<div align="center">

# dsbot-addons

<p>
<a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.4.9--0.1.0-blue?style=flat-square" alt="版本 0.4.9-0.1.0"></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 许可证"></a>
</p>

基于 [DS-Bot](https://github.com/Fei-Craft/DS-Bot) 的侧边栏增强等附件。  
注意当前徽标版本对齐 <a href="https://github.com/Fei-Craft/DS-Bot"><img src="https://img.shields.io/badge/base-DS--Bot%20v0.4.9-4D6BFE?style=flat-square" alt="基于 DS-Bot v0.4.9"></a>

 [English](./README.md) · 中文

</div>

## 组件一览

只需安装一次 **dsbot-addons**，随后即可在 **设置 → dsbot-addons** 中实时按需启停任意组件：

| 组件 | 默认状态 | 入口位置 | 核心能力 | 存储位置 | 跳转 |
| --- | --- | --- | --- | --- | --- |
| **Sidebar Enhance** | 启用 | 折叠与展开态侧边栏 | 折叠名称药丸、12 色同步配色、聚合状态角标、智能排序、四角跳转与 Focus 浮层 | `data/dsbot-sidebar-enhance/` | [详情](#sidebar-enhance) |
| **Group Tree** | 启用 | 群聊右键菜单与详情面板 | 切出子群与可选模型摘要、细线 SQLite 血缘树、先预览再写入的分层汇回 | `bot/dsbot-group-tree.sqlite` | [详情](#group-tree) |
| **Todolist** | 启用 | 顶栏清单按钮与输入框菜单 | 会话隔离待办面板、撤销删除、静默提炼群聊断点、一键 `@admin` 恢复推进 | `data/dsbot-todolist/todos.sqlite` | [详情](#todolist) |

## 组件详解

### Sidebar Enhance

https://gist.github.com/user-attachments/assets/0c4da172-7988-48b3-90dd-658947d547ae

在折叠态下保持每个会话与分组清晰可读，扩展 12 色跨端同步调色板，按紧急程度排序会话，并将高频群聊提取到常驻 Focus 浮层。

- **名称药丸、聚合角标与流光波浪** — 在窄栏下显示当前会话与分组药丸，折叠组自动聚合未读/等待状态角标，生成中以流动波浪线替代静态徽章。
- **12 色同步配色与聚焦收敛** — 在原生菜单扩展 12 色调色板并用原子 CAS JSON 跨端同步；支持隐藏未置顶会话，并可设定右键分组行数上限（`4–10` 行滚动）。
- **智能排序、滚动四角与 Focus 浮层** — 按 `置顶 › 未读 › 等你回答 › 等你审批` 独立排队，侧边栏四角落位直达首尾与相邻组头，并可拖拽高度与 Y 轴位置（`10–90%`）。

<details>
<summary>Sidebar Enhance 完整能力与边界说明</summary>

| 功能 | 行为表现 | 边界与触发方式 |
| --- | --- | --- |
| **会话与分组常驻药丸** | 在折叠头像栏旁显示当前会话名称，并把空白分组分隔条转为带色框和计数的药丸，带阻尼折叠动画。 | 仅在侧边栏折叠时生效；点击透传原生宿主操作。 |
| **折叠态聚合角标** | 分组折叠后聚合组内成员的未读、待答与待批信号。 | 灰度模式下仍保持三种状态形态可区分。 |
| **扩展 12 色调色板** | 在原生分组菜单补齐 6 个扩展色并带浏览器首帧缓存与多端同步。 | 不占写 ds-bot 自有的 5 色字段。 |
| **分组上移/下移双钮行** | 把原生纵向排布的上移/下移两项合并为一行半宽双钮，重排分组时菜单不关闭；连点按序执行，触边自动置灰，侧栏随即把移动后的分组滚到顶部。 | 原生两项只打标隐藏、绝不移除；分组位次计数仅在菜单与列表交叠时显示。 |
| **智能排序与布局收敛** | 分组内与未分组独立排序，将「未分组」移至命名分组之后并补齐标题头。 | 可在设置页独立关闭排序，实时恢复宿主原顺序。 |
| **滚动四角与 Focus 浮层** | 贴边放置顶部/底部/上一组/下一组四枚跳转角标；右键会话可浮出独立浮层且在侧边栏收起后仍常驻。 | 浮层隐藏源行但不改动宿主分组归属，关闭后立即放回原位。 |
| **群聊只看终态折叠帘** | 将群聊中锚点之间的连续中间协作与纯工具进度折叠为单行淡灰分割条并支持原地展开/收起，设置页与群聊顶栏按钮实时同步启停。 | 始终保留本人发言、图片/文件/回执、审批卡、每回合末条与流式输出，不确定项默认保留；关闭或卸载时无痕还原 DOM。 |
| **跨房拖投直达浮条** | 拖拽图片、文件或文本掠过 Focus 浮层胶囊、折叠侧栏分组胶囊或侧栏会话行时自动高亮靶区，松手后原地弹出单行输入框经 `/api/bot` 静默投递，并在顶部轻提示支持一键跳转。 | 全程不切换当前会话、不丢失滚动位置；按 `Esc` 或点空白即取消，卸载时清空全部拖拽监听与浮层 DOM。 |

</details>

### Group Tree

<p align="center">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231305034_group-tree.webp" alt="细线缩进血缘树与原生群聊导航" height="230">
</p>

把复杂群聊切出专注子群，在原生界面查看完整细线血缘树，再按预览先行、审批签字的流程逐层汇回父群——全程由 SQLite WAL 保存唯一血缘真值。

- **父子感知的成对菜单动作** — 在原生删除按钮前注入 **切出子群**；若当前群有父节点，则同一行改为并排半宽的 **切出子群 / 汇回父群** 按钮。
- **事务式切群与可选智能简报** — 读取父群上下文，经宿主 `ctx.llm` 可选起草背景摘要，创建子群、写入公告并复制所选记忆；任一步失败全量回滚。
- **先预览后写入的分层汇回** — 默认自叶向根只读预检各层冲突；真正写入直接父群前必须给出明确的保留/替代/丢弃裁决并满足冲突签字门禁。

<details>
<summary>Group Tree 完整能力与边界说明</summary>

| 功能 | 行为表现 | 边界与触发方式 |
| --- | --- | --- |
| **切群工作流** | 弹出原生风格目标弹窗，创建子群、记录 `edges` 边、写入可读公告并自动跳转进新群。 | 非法请求在建群前拦截；中途出错自动销毁新建群与关系边。 |
| **SQLite 血缘账本** | 启用 WAL 模式、busy timeout、环路与深度上限保护及按请求释放连接。 | 群公告与记忆文本永不作为血缘真值来源。 |
| **细线血缘树视图** | 复用宿主样式类与主题色在群详情中渲染缩进细线层级与深链跳转。 | 无子群的根群不展示空卡片。 |
| **逐层预览与汇回** | 默认只读预检，逐层汇报直接父群合并草案并支持冲突复核。 | 切群时继承自父群的记忆条目默认受保护，不被自动覆盖。 |

</details>

### Todolist

<p align="left">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231100986_todolist-summary-btn.png" alt="顶栏胶囊旁的会话待办清单入口" height="230" loading="lazy">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231225545_todolist.webp" alt="待办飞出面板新增、完成与一键推进效果" height="230" loading="lazy">
</p>

在按会话隔离的飞出面板里随时记录待办，在不打断机器人工作的同时静默提炼群聊断点快照，并在需要时一键交给 `@admin` 继续推进。

- **按会话隔离的 SQLite CAS 面板** — 在顶栏胶囊旁提供清单入口（窄屏自适应底部抽屉），严格按 50 个 Unicode 码点校验文本，支持撤销删除与 `rev` 并发冲突重放。
- **静默「记入待办」提炼** — 在群输入栏菜单触发宿主 `ctx.llm` 单飞提炼 0 或 1 条待办（待拍板/断点为未完成，已闭环交付为已完成），不暂停群内工作、不向群内发消息。
- **一键恢复推进** — 每条未完成待办左侧附带推进按钮（`Shift+Click` 直接发送），向 `@admin` 投递结构化交接包，绝不篡改 `room.goal`。
- **三行人话回执与五态批复** — 展开任一条待办即可看到「原话 / 卡在哪 / 要你点什么」三行纯展示回执，并可从「收下 / 推进 / 完成 / 改一句 / 不要」五个既有动作中任选其一；回执出现本身不写入任何条目。

<details>
<summary>Todolist 完整能力与边界说明</summary>

| 功能 | 行为表现 | 边界与触发方式 |
| --- | --- | --- |
| **作用域与并发控制** | 按当前会话 ID 隔离存储于 `data/dsbot-todolist/todos.sqlite`（`scopes`、`todos`、`todo_contexts`）。 | 多窗口同时写入若命中 `409` 会自动拉取最新基底重放一次同一意图。 |
| **输入上限与撤销策略** | 单条 trim 后限 `1–50` Unicode 码点，单次写入上限 200 条与 64 KiB。 | 删除撤销缓存严格绑定当前会话与面板打开周期，切会话即清空。 |
| **旁路断点提炼** | 同一作用域单飞防重入，校验对话原文引用证据且至多修复一轮。 | 绝不向群聊发送消息或修改 `room.goal`，支持运行中无感提炼。 |
| **推进遥测回执** | `POST /api/dsbot-todolist/resume-mark` 记录 `{id, requestId}` 并递增 `resumeCount`。 | 只记回执计数，不改动待办文本、完成状态或 `rev`。 |

</details>

## 快速开始

需要 Node.js 22+ 与 DSH Web 上的 [DS-Bot](https://github.com/Fei-Craft/DS-Bot)，全程零 npm 运行时依赖。

1. 直接通过仓库根目录或发布包安装统一插件：

   ```bash
   # 从 npm 安装（发布后）
   dsh plugin --profile web add dsbot-addons

   # 或从本地仓库根目录挂载
   dsh plugin --profile web add file:.
   ```

2. 重载 DSH Web（或启动 `dsh web`），打开 **设置 → dsbot-addons**。
3. 保持三组件全开，或随时在设置里单独开关任意组件，无需重启 DSH。

### 交给 AI Agent 自动安装

直接把下面这段提示词发给 Claude Code、Codex、Antigravity 或你的 DS-Bot：

```text
请检查或克隆当前 `dsbot-addons` 仓库，确认本机已安装 Node.js >= 22 与 `dsh` CLI，并在不修改 ds-bot 与 DSH 核心源码的前提下执行 `dsh plugin --profile web add file:.` 将根包安装进 `web` profile。如果我此前安装过旧版 `dsbot-sidebar-enhance`、`dsbot-group-tree` 或 `dsbot-todolist`，请先征得我同意再移除这些旧插件条目（保留 profile 数据不动）。最后核验 `dsbot-addons` 已在 `web` profile 登记，跑通 `npm run check && npm test`，并告诉我重载 DSH Web 后如何进入 设置 -> dsbot-addons。
```

## 组件开关与配置

### Web 界面（即时生效，无需重启）

进入 **设置 → dsbot-addons**，在总览开关处即可实时启停三个组件，或在各自分页调整详细参数。关闭某组件后，其 UI 观察器与宿主路由会干净卸载，但已保存的配色、血缘数据库与待办数据完好保留在本地。

**组件总览**标签页的每次切换都会立即生效：关闭组件会立刻 dispose 它的 Cordis 子 fiber 并清除其 DOM、样式与监听，重新开启会立刻挂载新的 fiber，全程无需重启 DSH。组件仅在用户开关开启且对应 DSH 宿主条目已加载时挂载。首帧从 `localStorage["dsbot-addons:components"]` 读取以避免闪烁，随后再与服务端状态对账。

### DSH 宿主条目（`cordis.patch.yml`）

本包会注册四条 Cordis 条目。壳条目拥有设置页、开关接口与唯一浏览器产物；每个组件条目拥有自己的路由与数据：

| Cordis id | 包名 | 负责内容 | 数据路径 |
| --- | --- | --- | --- |
| `dsbot-addons` | `dsbot-addons` | 设置页、组件总览与开关、`GET\|PUT /api/dsbot-addons/components`、浏览器产物 | `data/dsbot-addons/components.json` |
| `dsbot-sidebar-enhance` | `dsbot-addons/sidebar-enhance` | 分组配色与跨端同步设置 | `data/dsbot-sidebar-enhance/{section-colors,settings}.json` |
| `dsbot-group-tree` | `dsbot-addons/group-tree` | 切群、汇回与 SQLite 血缘账本 | `bot/memory`、`bot/dsbot-group-tree.sqlite` |
| `dsbot-todolist` | `dsbot-addons/todolist` | 会话待办与断点提炼 | `data/dsbot-todolist/todos.json` |

Profile 可以只加载其中一部分。某组件条目缺失时，它的**组件**行会显示**已在 DSH 宿主禁用**，保持不挂载且开关不可用；条目恢复后，已保存的用户开关重新生效。读取不到宿主状态时，客户端仍以已保存的开关为准并正常挂载组件。

## 从 v0.1.0 独立三插件升级

`v0.1.0` 将 `dsbot-sidebar-enhance`、`dsbot-group-tree` 与 `dsbot-todolist` 作为三个独立包发布。由于统一插件继续沿用既有数据路径与路由契约，升级前请先卸掉三个旧包名再挂载新包：

```bash
dsh plugin --profile web remove dsbot-sidebar-enhance dsbot-group-tree dsbot-todolist
dsh plugin --profile web add file:.
```

你原有的 `data/dsbot-sidebar-enhance/*.json`、`bot/dsbot-group-tree.sqlite` 和 `data/dsbot-todolist/todos.sqlite` 会原地保留并无缝接管。

## 数据、接口与宿主边界

<details>
<summary>受鉴权的 HTTP 路由与 Profile 自有数据目录一览</summary>

所有后端接口均通过 `ctx.connection.fetch.register` 注册在宿主 `admit()` cookie 鉴权门禁之后，并绑定到各组件的 Cordis 子生命周期中。**绝不读写 ds-bot 自身的 `state.json` 或会话事件流。**

`GET /api/dsbot-addons/components` 免 actor。`PUT` 必须携带非空 `X-Dsbot-Addons-Actor` 头：缺失或空白返回 `400`，未知组件键或非布尔值返回 `400`，`rev` 过期返回 `409`。写入成功后 `rev` 递增，并原子替换 `data/dsbot-addons/components.json`。

`GET /api/dsbot-addons/components/events` 以 `text/event-stream`（`no-store`）持续推送同一份状态：连接建立后先发一帧 `event: snapshot`，此后每当宿主组件条目挂载/卸载或另一标签页修改开关，都会立即再推一帧；每帧 `data` 含 `{rev, components, hostActive}`。浏览器就地应用这些帧，组件的挂载与卸载无需刷新页面。

| 所属范围 | 存储路径 / HTTP 路由 | 用途说明 |
| --- | --- | --- |
| **插件总控** | `data/dsbot-addons/components.json` · `GET\|PUT /api/dsbot-addons/components` · `GET /api/dsbot-addons/components/events` | 使用原子 CAS 持久化运行时三组件开关状态；事件接口推送快照。 |
| **Sidebar Enhance** | `data/dsbot-sidebar-enhance/{section-colors,settings}.json` · `GET\|PUT /api/dsbot-sidebar-enhance/{section-colors,settings}` | 跨端同步 12 色分组调色板与 8 项 UI 设置（含 `rev` 409 冲突保护）。 |
| **Group Tree** | `bot/dsbot-group-tree.sqlite` · `POST /api/dsbot-group-tree/{fork,merge,tree}` | WAL SQLite `edges` 血缘账本及事务式切群、预览与汇回接口。 |
| **Todolist** | `data/dsbot-todolist/todos.sqlite` · `GET\|PUT /api/dsbot-todolist/todos` · `POST /api/dsbot-todolist/{capture,resume-mark}` | WAL SQLite 会话待办、静默断点快照及一键推进统计。 |

</details>

## 常见问题

**我可以只用 Todolist 或 Group Tree，不开 Sidebar Enhance 吗？**

可以。保持安装 `dsbot-addons` 壳条目，在 **设置 → dsbot-addons** 中关掉 **Sidebar Enhance**（或在 `cordis.patch.yml` 中不加载 `dsbot-addons/sidebar-enhance` 条目）。该组件的路由和 DOM 逻辑会完整卸载，总设置页与另外两个组件照常可用。

**关闭某个组件会删掉我以前的待办、配色或子群血缘记录吗？**

不会。关闭仅卸载运行中的前端组件与后端路由，本地 JSON 与 SQLite 文件原封不动；重新开启即可恢复全部记录。

## 开发与验证

开发需 Node.js 22+，无需安装任何第三方包：

```bash
npm run build   # 由 src/client/ 重新构建 lib/client.js 与 source map
npm run check   # 校验已生成的浏览器产物与源码逐字节一致
npm test        # 运行隔离的宿主、存储、Git 钩子与双语文档测试
```

源码模块规范与英文提交约定详见[贡献指南](./CONTRIBUTING.zh-CN.md)，用户可感知的变更记录在[更新日志](./CHANGELOG.md)。

## 相关链接

- [DS-Bot](https://github.com/Fei-Craft/DS-Bot) — 本插件所扩展的宿主多智能体平台。
- [DeepSeekRuntime (DSH)](https://github.com/deepseek-ai/deepseek-harness) — 插件运行时、Cordis 加载器与前端模块系统。
- [贡献指南](./CONTRIBUTING.zh-CN.md) · [Contributing in English](./CONTRIBUTING.md)

## 许可证

所有组件与仓库构建工具均采用 [Apache License 2.0](./LICENSE)。
