# Bangumi Sakana Widget（番组计划石蒜小组件）

[![UserScript](https://img.shields.io/badge/UserScript-Tampermonkey%20%7C%20Violentmonkey-00485B?logo=tampermonkey&logoColor=white)](https://github.com/flynncao/bangumi-sakana-widget/raw/main/index.user.js)
[![Version](https://img.shields.io/badge/version-v0.0.5-blue)](./index.user.js)
[![Sites](https://img.shields.io/badge/Bangumi-bgm.tv%20%7C%20bangumi.tv%20%7C%20chii.in-F09199)](https://bgm.tv/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)

为 **Bangumi 番组计划**（`bgm.tv` / `bangumi.tv` / `chii.in`）引入可爱的 **石蒜（Sakana Widget：泷奈 / 千束）** 桌面挂件，支持一键静音、跨标签页同步与显示模式切换。

> 🎬 **效果预览**：[YouTube 演示视频](https://www.youtube.com/watch?v=c8yDOkqPAAQ)  
> 本项目基于 [Sakana-Widget](https://github.com/dsrkafuu/sakana-widget) 社区分支 `sakana-widget-z@1.0.3` 移植适配。

---

## ✨ 功能特性

| 功能 | 说明 |
| --- | --- |
| 🔇 **一键静音按钮（v0.0.3 新增）** | 点击控制栏喇叭图标即可即时静音 / 取消静音，正在播放的音效会立即暂停归零 |
| 🎙️ **三种语音模式（v0.0.5 新增）** | 支持「标准 / 鬼畜打断（连续拨动立即打断重头播）/ 混沌叠加（最多 6 轨）」，静音或收起时立即全轨静音 |
| 🎨 **全新现代纯 CSS 设置面板（v0.0.5 新增）** | 零原生 `<select>`，浅色 Bangumi 粉卡片自动适配暗黑模式，分段胶囊按钮 + 现代开关，保存即时生效无需刷新 |
| 🎭 **1 键切换角色 + 记忆（v0.0.5 修复）** | 移除重复注册项，点击一次即可在泷奈 / 千束之间切换，并记住上次选择的角色；静音切换角色同样不漏音 |
| 💾 **本地持久化 + 多标签页同步** | 状态保存于 `localStorage`（`BangumiSakanaWidget_muted`），多个 Bangumi 标签页自动同步 |
| ⌨️ **键盘与无障碍支持** | 完整提供 `role="button"`、`aria-pressed`、`aria-label`、动态 `title` 提示及 `Enter` / `Space` 键盘切换 |
| 📱 **移动端友好适配（v0.0.4 新增）** | 窄屏默认收起为不遮挡阅读的左下角半透明小圆点（`14–16px`），展开后自动切换紧凑 `132px` 尺寸与 `34×34px` 大触控按钮 |
| ⚪ **永久隐藏/收起始终可恢复（v0.0.5 增强）** | 隐藏或收起后左下角保留不显眼的半透明小圆点（悬停提示「恢复石蒜挂件」），且在页面空白处右键弹出迷你菜单（显示石蒜小插件 / 打开石蒜设置），不污染 Bangumi 底部 Dock，超合金组件与油猴 100% 通用 |
| 🎯 **控制栏图标统一对齐与仓库直链（v0.0.4 新增）** | 静音与设置按钮统一采用与原生一致的 `512×512` Ionicons 线条规范与 flex 居中对齐，GitHub 图标直链至本仓库 `flynncao/bangumi-sakana-widget` |
| 🪶 **单文件零构建依赖** | 直接以标准 UserScript 分发，安装后支持自动检查更新 |

---

## 📦 安装指南

1. 在浏览器中安装用户脚本管理器：[Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 点击下方链接一键安装脚本：
   - 👉 **[点击安装 Bangumi Sakana Widget (`index.user.js`)](https://github.com/flynncao/bangumi-sakana-widget/raw/main/index.user.js)**
3. 打开任意 Bangumi 页面（`https://bgm.tv/`、`https://bangumi.tv/` 或 `https://chii.in/`），左下角即可看到石蒜挂件。

---

## 🎛️ 使用说明

- **静音 / 取消静音**：点击小组件控制栏中的喇叭图标（或用 `Tab` 聚焦后按 `Enter` / `Space`）：
  - 未静音：显示正常音量图标，提示「声音开启（点击静音）」
  - 已静音：显示红色静音图标，提示「已静音（点击取消静音）」
- **显示模式设置**：点击控制栏齿轮图标打开设置弹窗，修改后点击「保存」生效。
- **本地存储键名**：
  - `BangumiSakanaWidget_muted`（`true` / `false`）
  - `BangumiSakanaWidget_voiceMode`（`"standard"` / `"interrupt"` / `"overlap"`）
  - `BangumiSakanaWidget_character`（`"takina"` / `"chisato"`）
  - `BangumiSakanaWidget_collapsed`（`true` / `false`，收起状态持久化）
  - `BangumiSakanaWidget_displayMode`（`"0"` 永久隐藏 / `"1"` 移动端收起为小圆点 / `"2"` 始终展开）

---

## 🛠️ 本地开发与验证

```bash
# 语法检查
npm run build

# 运行自动化单元测试（覆盖静音切换、持久化、角色切换、键盘操作与跨标签页同步）
npm test

# 代码格式检查
npm run format:check
```

仓库内置项目级端到端验证技能（含本地仿真 Bangumi 宿主与真实 `bgm.tv` 浏览器验证指南），详见 [`.agents/skills/verify-bangumi-sakana-widget/SKILL.md`](./.agents/skills/verify-bangumi-sakana-widget/SKILL.md)。
