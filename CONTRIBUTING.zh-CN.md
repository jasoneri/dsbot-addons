# 为 dsbot-addons 做贡献

[English](./CONTRIBUTING.md) · 中文

感谢你改进 DSH Web 用户层。请让改动保持聚焦、可复现，并同时保护宿主与个人 profile 数据。

## 基本原则

- 使用 DSH 公开插件接口。不 patch ds-bot、不编辑其安装文件、不依赖宿主私有实现细节。
- 插件内的三个组件保持零运行时 npm 依赖；共享构建工具仅使用 Node.js 内置模块。
- 不提交凭据、会话内容、个人路径或本机辅助命令。测试必须使用临时目录或 mock，不读取个人 DSH profile。
- 保留文档中的存储键、数据路径、API、浏览器 DOM 契约及既有用户行为；确需兼容性变化时须显式说明并记录。
- 行为变化须新增或更新测试；用户可见变化须同步更新文档。

## 仓库布局

```text
lib/
  index.js                 根宿主编排与路由注册
  components/              宿主模块：sidebar-enhance、group-tree、todolist
  client.js                生成的单一浏览器产物
src/client/
  shell/                   统一设置页壳体与组件开关
  sidebar-enhance/         有顺序的源码分段（group-tree/、todolist/ 同）
scripts/build-client.mjs   单产物零依赖构建器
test/                      隔离的 node:test 测试集
```

`lib/components/` 中的宿主模块直接维护。浏览器客户端不同：修改 `src/client/<组件>/*.js`，不修改生成的 `lib/client.js` 或 `client.js.map`。分段按文件名字典序在同一个组件闭包中执行；每段以 `// @segment: <name>` 开头，只能在顶层边界拆分。

构建流程：

```text
src/client/*.js -> scripts/build-client.mjs -> lib/client.js + client.js.map
```

不手改生成物；生成物冲突必须回到源码解决后重建。

`package.json` 以子路径导出暴露三个组件条目（`./sidebar-enhance`、`./group-tree`、`./todolist`）；`cordis.patch.yml` 将壳与这三个条目注册为四条 Cordis 条目。

## 开发流程

1. 使用 Node.js 22 或更高版本，无需 `npm install`。
2. 完成一项内聚的源码、测试与文档改动。
3. 重建受影响的浏览器产物，并从仓库根目录验证：

   ```bash
   npm run build
   npm run check
   npm test
   ```

`npm run check` 将生成的客户端及 source map 与新构建逐字比较；产物过期或缺失均失败。测试命令为 `node --test test/*.test.mjs`。持久化测试使用 `mkdtemp`、结束后清理，并通过公开导出或最小 Cordis mock 验证，不接触真实 profile。

安装方式与组件行为见根 README。浏览器产物均以根构建器为准。

## 文档与演示

- `README.md` / `README.zh-CN.md` 与 `CONTRIBUTING.md` / `CONTRIBUTING.zh-CN.md` 必须对称维护。两种语言保持章节顺序、命令、链接与事实一致。
- 根 README 是三个组件唯一的安装与行为说明，须写明准确的安装工作目录与命令。
- 演示素材托管在外部 HTTPS 地址并从 README 链接。WebM 等视频在 GitHub 上无法内嵌播放，须以可点击徽章链接呈现。不内嵌私有主机或含个人数据的截图。图片须有具体 alt 和显式宽度，除首张演示图外均 lazy load。
- [CHANGELOG.md](./CHANGELOG.md) 记录用户可感知的结果，不记录内部任务名或实现流水账。

## 提交

包级改动使用 `<type>(<scope>): <英文 subject>`，仓库级改动使用 `<type>: <英文 subject>`。

- type：`feat`、`fix`、`refactor`、`perf`、`docs`、`style`、`test`、`build`、`ci`、`chore`、`revert`。
- scope 若存在，使用 `dsbot-*`，或 `shell`、`sidebar-enhance`、`group-tree`、`todolist`、`scripts` 之一。
- 标题与正文统一使用英文（祈使句，首行仅限可打印 ASCII 且不超过 72 字符，末尾不加句号，禁止中文或 CJK 字符）。
- 引用其他提交时使用主题，不使用短 hash；提交信息不包含本地工作物料路径。
- Git tag 严格保留给 SemVer 正式发布（`vX.Y.Z`，附注 `chore(release): vX.Y.Z`），不创建迭代、阶段或检查点 tag。
- 可选本地 hook 放行 `Merge`、`Revert`、`fixup!`、`squash!` 与 `amend!` 信息。

零依赖 `.githooks/commit-msg` 与 `.githooks/pre-push` 校验英文 Conventional Commits 与 SemVer 发布 tag。如需在本地启用 hook 与提交模板，可将 Git 的 `core.hooksPath` 指向 `.githooks`、将 `commit.template` 指向 `.githooks/commit-template`；脚本本身不执行安装或配置修改。

### 分发身份

项目维护者按分配的 `dsbot` 角色类型分发提交身份。不得替换为无关的个人或工具自带身份。提交前显式选择分配给当前角色的身份：

```bash
git -c user.name=<分配的角色名> -c user.email=<分配的角色邮箱> commit
```

角色与地址的对应关系及历史归一物料维护在不跟踪的私有工作区；不把地址或本地规则路径发布进源码树。

## 代理工作边界

代理规范、探测、验证证据及其他工作物料放入不跟踪的 `.trellis/`，不放入源码树。面向代理的公开工程规则摘要见 [AGENTS.md](./AGENTS.md)。

## 评审清单

- 源码与生成物一致，`npm run check` 通过。
- `npm test` 通过，且未访问个人 profile。
- 两种语言及链接素材已同步更新。
- 未引入秘密、个人绝对路径、私有端点或内部工作流水账。
- 提交遵守分发身份与英文 Conventional Commit 规则。
