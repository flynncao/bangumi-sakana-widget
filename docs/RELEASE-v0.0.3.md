# Release Notes — `v0.0.3`（静音按钮正式上线）

- **GitHub 主分支**：`main`（已合并 [PR #5](https://github.com/flynncao/bangumi-sakana-widget/pull/5)）
- **同步渠道清单**：
  1. GitHub Raw 自动更新：`https://github.com/flynncao/bangumi-sakana-widget/raw/main/index.user.js`
  2. GreasyFork：`505132-bangumi-sakana-widget`（同步至 `v0.0.3`）
  3. Bangumi 超合金组件：[https://bgm.tv/dev/app/3549](https://bgm.tv/dev/app/3549)（从 `v0.0.1` 升级至 `v0.0.3`）

---

## 更新日志（可直接粘贴至 GreasyFork / Bangumi 超合金组件）

### v0.0.3

- **新增一键静音按钮（`静音按钮`）**：点击小组件底部控制栏喇叭图标即可即时静音 / 取消静音，正在播放的音效会立即暂停并归零。
- **切换角色保持静音**：在静音状态下切换泷奈 / 千束角色时不会因重新加载音频而突然出声。
- **持久化与跨标签页同步**：静音偏好自动保存到 `localStorage`（`BangumiSakanaWidget_muted`），刷新页面及多个 Bangumi 标签页之间自动同步。
- **无障碍与键盘交互**：补齐 `role="button"`、`aria-pressed`、`aria-label`、动态 `title` 提示及 `Enter` / `Space` 键盘操作，并自动放宽控制栏宽度防止按钮溢出。

---

## 原楼层回复草稿（需本人确认后手动发送）

- **目标帖子**：[https://bgm.tv/group/topic/404343#post_2859965](https://bgm.tv/group/topic/404343#post_2859965)
- **回复楼层**：`#2 国见佐彩`（[https://bgm.tv/user/650688](https://bgm.tv/user/650688)）

```text
不好意思久等啦！v0.0.3 已经把静音按钮补上了 🔇

现在点击小组件底部控制栏的喇叭图标就可以一键静音/取消静音：
- 正在播放的语音会立刻暂停静音
- 切换泷奈/千束角色也不会突然出声
- 静音状态会自动保存在本地并跨标签页同步，刷新页面后依然生效

油猴脚本（GreasyFork）和 Bangumi 超合金组件都已经同步更新到 v0.0.3，更新后刷新页面即可体验，有问题欢迎继续反馈~
```
