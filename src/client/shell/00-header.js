// @segment: header
/**
 * Root client shell for dsbot-addons.
 *
 * One browser bundle now serves the whole suite: this shell owns the settings
 * entry ("dsbot-addons"), the component overview, and the enable switches.
 * Each component is concatenated into its own closure and mounted as a child
 * Cordis fibre, so switching one component off disposes only that component's
 * DOM, styles, listeners, observers, and slots.
 *
 * The switch state is mirrored to localStorage for a flash-free first frame
 * and reconciled against GET /api/dsbot-addons/components right after mount.
 */
var ADDONS_SETTINGS_SLOT = "settings.section";
var ADDONS_SETTINGS_ICON_SLOT = "settings.section.icon";
var ADDONS_COMPONENTS_API = "/api/dsbot-addons/components";
var ADDONS_COMPONENTS_EVENTS_API = "/api/dsbot-addons/components/events";
var ADDONS_ACTOR = "user";
var ADDONS_ACTOR_HEADER = "X-Dsbot-Addons-Actor";
var ADDONS_PREFS_KEY = "dsbot-addons:components";
var ADDONS_TAB_KEY = "dsbot-addons:settings-tab";
var ADDONS_COMPONENT_KEYS = ["sidebarEnhance", "groupTree", "todolist"];
var ADDONS_DEFAULT_COMPONENTS = { sidebarEnhance: true, groupTree: true, todolist: true };

/** Component order and copy for the Components tab. `key` matches the generated
 *  module table (`__DSBOT_ADDONS_COMPONENTS__`) and switch API. */
var ADDONS_COMPONENT_DEFS = [
  {
    key: "sidebarEnhance",
    dir: "sidebar-enhance",
    title: { en: "Sidebar Enhance", zh: "侧边栏增强" },
    summary: {
      en: "Status ordering, section focus, pill colours, and the collapsed-rail tools.",
      zh: "状态排序、分组聚焦、胶囊配色，以及收起态侧栏工具。",
    },
    entry: { en: "Settings › dsbot-addons › Sidebar Enhance", zh: "设置 › dsbot-addons › 侧边栏增强" },
  },
  {
    key: "groupTree",
    dir: "group-tree",
    title: { en: "Group Tree", zh: "群聊树" },
    summary: {
      en: "Fork and merge group chats, and browse their lineage tree.",
      zh: "群聊切分、合并，以及血缘树浏览。",
    },
    entry: { en: "Group context menu › Fork / Merge", zh: "群聊右键菜单 › 切出子群 / 合并" },
  },
  {
    key: "todolist",
    dir: "todolist",
    title: { en: "Session Todolist", zh: "会话待办" },
    summary: {
      en: "Per-scope todo lists with one-click capture from the current room.",
      zh: "按范围保存的待办清单，可从当前群聊一键提炼。",
    },
    entry: { en: "Sidebar footer › Todolist", zh: "侧栏底栏 › 待办清单" },
  },
];

/** UI language, matching the locale source the components already read. */
function addonsLang() {
  try {
    return (document.documentElement.lang || "en").toLowerCase().startsWith("zh") ? "zh" : "en";
  } catch (e) {
    return "en";
  }
}

function addonsText(pair) {
  if (pair === null || typeof pair !== "object") return "";
  return pair[addonsLang()] || pair.en || "";
}

/** Shell copy. */
function addonsCopy() {
  return addonsLang() === "zh"
    ? {
        page: "dsbot-addons",
        tabComponents: "组件",
        tabSidebar: "侧边栏增强",
        intro: "三个组件同装同卸：关掉的组件会立刻移除界面、样式与监听，重新打开即刻挂回。",
        enabled: "已启用",
        disabled: "已停用",
        hostDisabled: "已在 DSH 宿主禁用",
        hostDisabledHint: "该组件的 DSH 条目未加载；请在 Profile 中启用后再使用此开关。",
        entry: "入口",
        on: "启用",
        off: "停用",
        saveFailed: "保存失败：",
        stale: "设置已被别处修改，已重新同步。",
        sidebarOffTitle: "侧边栏增强当前已停用",
        sidebarOffBody: "到「组件」页打开 Sidebar Enhance 后，这里会恢复全部设置卡。",
        sidebarHostOffTitle: "侧边栏增强已在 DSH 宿主停用",
        sidebarHostOffBody: "在 DSH Profile 中启用 dsbot-addons/sidebar-enhance 条目后，这里会恢复全部设置卡。",
        goComponents: "前往组件",
      }
    : {
        page: "dsbot-addons",
        tabComponents: "Components",
        tabSidebar: "Sidebar Enhance",
        intro: "All three components ship together: switching one off removes its UI, styles, and listeners immediately; switching it on mounts it back.",
        enabled: "Enabled",
        disabled: "Disabled",
        hostDisabled: "Disabled in DSH host",
        hostDisabledHint: "This component's DSH entry is not loaded; enable it in the profile to use this switch.",
        entry: "Entry",
        on: "Enable",
        off: "Disable",
        saveFailed: "Save failed: ",
        stale: "Settings changed elsewhere; reloaded.",
        sidebarOffTitle: "Sidebar Enhance is switched off",
        sidebarOffBody: "Enable Sidebar Enhance on the Components tab to bring its settings cards back.",
        sidebarHostOffTitle: "Sidebar Enhance is disabled in the DSH host",
        sidebarHostOffBody: "Enable the dsbot-addons/sidebar-enhance entry in the DSH profile to bring its settings cards back.",
        goComponents: "Go to Components",
      };
}
