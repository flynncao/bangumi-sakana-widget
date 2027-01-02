# bangumi-sakana-widget

[Preview](https://www.youtube.com/watch?v=c8yDOkqPAAQ)

This project is based on the forked version of [Sakana-Widget](https://github.com/dsrkafuu/sakana-widget).

## Features

- Embeds Sakana Widget (Takina / Chisato) onto Bangumi (`bangumi.tv`, `bgm.tv`, `chii.in`).
- **Mute Toggle (`静音按钮`)**:
  - Click the speaker button on the widget control bar (or focus and press `Enter` / `Space`) to mute or unmute all widget sound effects immediately.
  - Persists mute preference in `localStorage` (`BangumiSakanaWidget_muted`) and syncs across open Bangumi tabs.
  - Keeps audio muted across character switches and updates accessible attributes (`aria-pressed`, `aria-label`, `title`, and icon state).
- Configurable display mode (`始终隐藏` / `在移动端隐藏` / `始终显示`) via the settings modal.

## Development & Verification

```bash
npm run build
npm test
```
