# dsbot-sidebar-enhance

> 用实时会话名胶囊保留 ds-bot 折叠侧栏的辨识度，再叠加分组配色、聚合状态徽标、智能排序与响应式控件，不替换宿主界面。

<p align="center">
  <a href="../../CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="版本 0.1.0"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 许可证"></a>
  <a href="./plugin/package.json"><img src="https://img.shields.io/badge/dependencies-none-339933?style=flat-square" alt="无运行时依赖"></a>
</p>

[安装](#安装) · [功能](#功能) · [常见问题](#常见问题) · [dsbot-addons](../../README.zh-CN.md) · [English](./README.md) · 中文

<p align="center">
  <img src="../../docs/images/sidebar-enhance/se-group-pill-spring.gif" alt="头像栏旁的会话胶囊通过阻尼弹簧折叠与展开" width="640">
</p>

## 安装

需要 DSH Web 上的 ds-bot 0.3.x。进入本包的父目录（仓库中的 `packages/`），将插件挂载进 web profile：

```bash
dsh plugin --profile web add file:./dsbot-sidebar-enhance/plugin
```

重载 DSH Web。Cordis entry id 为 `dsbot-sidebar-enhance`；请通过 profile 的插件列表或日志确认加载状态，不依赖某台机器上的辅助脚本。

## 功能

### 会话与分组胶囊

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **常驻会话胶囊** | 在折叠头像栏旁显示当前会话名，并跟随滚动和窗口缩放。 | 仅在侧栏折叠时出现。 |
| **分组胶囊** | 把空白分组分隔条变成带组名、组色描边和会话数的胶囊。 | 使用宿主已有分组。 |
| **阻尼弹簧** | 先播放有界的折叠/展开动画，再转发原始点击。 | 宿主重建时不丢点击。 |
| **原生分组菜单** | 右键或窄屏长按时打开宿主自带的分组菜单。 | 不创建替代菜单。 |
| **聚合徽标** | 折叠的分组胶囊汇聚组内未读、等你回答、等你批准状态。 | 灰度下仍可区分三类状态。 |

### 配色与成员

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **12 色色板** | 以两排展示十二种分组颜色，包含宿主色板和六种新增颜色。 | 打开分组原生菜单。 |
| **跨客户端同步** | 扩展色存储在带 rev/CAS API 的插件 JSON 中，浏览器缓存负责即时呈现。 | 不复用宿主的五色字段。 |
| **稳定描边与圆点** | 宿主重建后恢复描边，并为新增色补上宽屏圆点。 | 使用宿主主题 token 与已有 DOM。 |
| **隐藏未置顶** | 在桌面和窄屏分组菜单中加入隐藏/显示未置顶会话的操作。 | 成员状态仍由宿主管理。 |

<p align="center">
  <img src="../../docs/images/sidebar-enhance/se-group-pill-palette12.gif" alt="分组菜单展示十二种同步颜色与当前选中描边" width="640" loading="lazy">
</p>

更多演示：[聚合徽标](../../docs/images/sidebar-enhance/se-badge-trio.gif) · [输出波形](../../docs/images/sidebar-enhance/se-pill-ecg-wave.gif) · [配色规则](../../docs/images/sidebar-enhance/se-color-rules.png) · [隐藏未置顶](../../docs/images/sidebar-enhance/se-group-pill-hide-unpinned.gif)。

### 排序与宽屏控件

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **智能排序** | 会话按置顶、未读、等你回答、等你批准、普通状态排序。 | 可在设置中开关；各分组维持独立队列。 |
| **分组布局** | 将「未分组」移到命名分组之后，提供可见组头，并在需要时绘制置顶分隔线。 | 同时适配折叠与展开布局。 |
| **功能浮层** | 从折叠态底栏打开新建分组、搜索和新建会话。 | 每项动作调用宿主操作。 |
| **输出波形** | 将普通 working 徽标替换为活动胶囊下沿的流动细线。 | 仅在会话生成时运行。 |

<p align="center">
  <img src="../../docs/images/sidebar-enhance/se-func-float.gif" alt="折叠侧栏底栏打开原生新建分组、搜索与新建会话操作" width="640" loading="lazy">
</p>

### 滚动四角与 Focus 浮层

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **四角滚动钮** | 折叠态控制钮列四角常驻四枚钮：左上列表顶、左下列表底、右上上一个分组头、右下下一个分组头。每角只画构成该角的两条边，标记是三角形而非斜边方框。 | 两种布局都常驻；展开态落在宿主底栏行内，会话列表高度不变。 |
| **分组头跳转** | 上/下取当前滚动位置之上或之下最近的分组头，到边即停、不循环。 | 该方向无可达分组头时该角自动禁用。 |
| **Focus 浮层** | 右键会话行选「Float in Focus / 提取到 Focus 浮层」，把它提到侧栏旁一块游离浮层；浮层沿用宿主的组头与名称胶囊，不另造列表形态。 | 提取后源行隐藏，移回即恢复。 |
| **收起侧栏仍存活** | 浮层是挂在 body 上的固定层，侧栏整体收起后仍在屏幕上且可继续切群。 | 左距跟随侧栏右缘，侧栏消失后锁 10px。 |
| **浮层几何** | 两个设置项控制垂直位置（视口 10–90%）与最大高度（10–90%）；实际高度跟随内容，群少时不会留出空洞。 | 两个值共同夹紧，浮层永远不越出 10–90% 带。 |

### 设置页

| 功能 | 行为 | 触发方式 / 边界 |
| --- | --- | --- |
| **dsbot-addons 入口** | 插件注册唯一一个名为 `dsbot-addons` 的设置入口，各分区以 tab 形式渲染在同一页内。 | 兄弟插件可通过 `window.__dsbotAddonsRegisterTab` 追加 tab；入口始终只有一个 settings section。 |
| **页内分组** | 排序、Focus 浮层及其两个滑块是同一页内的独立卡片。 | 卡片继承宿主页面宽度，不自设最大宽度。 |
| **分组菜单上限** | 右键菜单最多列 6 个分组（可在 4–10 之间调），其余滚动；只有分组列表滚动，「移至新分组…」和其下的动作位置不变。 | 会话与 Agent 菜单都生效；分组数不超过上限时与宿主原样一致。 |

## 数据与接口边界

| 资源 | 用途 |
| --- | --- |
| web profile 中的 `data/dsbot-sidebar-enhance/section-colors.json` | 带修订号的扩展分组配色，由宿主插件原子写入。 |
| `GET /api/dsbot-sidebar-enhance/section-colors` | 读取当前修订号与完整配色表。 |
| `PUT /api/dsbot-sidebar-enhance/section-colors` | 通过显式 actor 头和当前修订号设置或清除一种颜色。 |
| 浏览器 `dsh-sidebar-enhance:*`、`dsh-sidebar-rank:*`、`dsh-title-pill:state` 键 | 既有客户端偏好、缓存与排序状态。 |

写入使用 `rev` 比较并交换；修订号过期返回 HTTP 409。路由经 DSH 已鉴权的 connection 服务注册。插件绝不编辑 ds-bot 自有数据文件。

## 常见问题

**会话胶囊为什么没有出现？**

折叠侧栏，确认 web profile 已启用 `dsbot-sidebar-enhance`，再重载客户端。展开布局下有意不显示胶囊。

**新增颜色会覆盖 ds-bot 的分组颜色吗？**

不会。六种新增色位于插件独立存储和浏览器缓存中，宿主原生颜色选择保持原行为。

**为什么配色更新报告冲突？**

另一客户端先完成了保存。读取最新修订号后重放同一设置或清除操作；浏览器客户端会自动执行这次重放。

**常驻胶囊可以单独关闭吗？**

没有单独的胶囊开关。禁用插件即可移除其界面；排序另有独立的设置开关。

## 更多插件

本包属于 [dsbot-addons](../../README.zh-CN.md)。其他可独立安装的插件见根指南。

## 开发

浏览器源码改动放入 `src/client/`；`plugin/lib/client.js` 与 `client.js.map` 是生成物。从仓库根目录通过 `npm run build` 和 `npm run check` 调用[贡献指南](../../CONTRIBUTING.zh-CN.md)所述共享构建器；`npm test` 覆盖宿主行为与排序。

## 许可证

与仓库一致，采用 [Apache License 2.0](../../LICENSE)。
