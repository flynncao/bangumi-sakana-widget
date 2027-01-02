# Release Notes — `v0.0.5`（全新现代设置面板 + 鬼畜打断/混沌叠加语音 + 角色一键切换）

- **GitHub PR**：[PR #7](https://github.com/flynncao/bangumi-sakana-widget/pull/7)（`fix/character-switch-and-persist` → `main`）
- **三端同步清单（合并后同步）**：
  1. **GitHub Raw**：`https://github.com/flynncao/bangumi-sakana-widget/raw/main/index.user.js`
  2. **GreasyFork**：`505132-bangumi-sakana-widget`
  3. **Bangumi 超合金组件**：[https://bgm.tv/dev/app/3549](https://bgm.tv/dev/app/3549)

---

## 更新日志（合并 v0.0.3 – v0.0.5，可直接粘贴至 GreasyFork / 超合金组件）

### v0.0.5

- **全新纯 CSS 现代风格设置面板**：告别老式暗黑弹窗与原生 `<select>` 下拉框；采用清爽浅色卡片 + Bangumi 粉（`#F09199`）主题点缀，自动适配 Bangumi 暗黑模式（`html[data-theme="dark"]`），配备半透明毛玻璃遮罩、自定义分段胶囊按钮与现代开关，支持点击遮罩或 `Esc` 关闭，保存即时生效并显示轻提示（无需强制刷新页面）。
- **新增三种语音模式（支持 `localStorage` 持久化与跨标签页同步）**：
  - `标准`：播完当前语音后再响应下一次拨动。
  - `鬼畜打断`：连续拨动时立即打断并重头播放。
  - `混沌叠加`：连续拨动时允许叠加播放多条语音（最多 6 轨防爆音），静音或收起立即全停。
- **修复角色切换并记住角色**：移除重复注册的 `takina-default`，点 1 次角色按钮即可在「泷奈 Takina ⇄ 千束 Chisato」之间顺畅切换，自动记忆上次选择的角色（`BangumiSakanaWidget_character`）。
- **清理 Dock 注入 + 新增空白处右键恢复菜单**：移除底部 `#dock` 中多余的文字链接；隐藏或收起后，除左下角半透明小圆点（`恢复石蒜挂件`）外，在页面空白处右键也可呼出迷你菜单（「显示石蒜小插件」/「打开石蒜设置」），原生支持 Bangumi 超合金组件与油猴。
