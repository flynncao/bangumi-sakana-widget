# Persistent collapse, permanent hide corner dot, and mobile-friendly mode

Whenever the widget is hidden — via `displayMode = "0"` (永久隐藏), clicking `×` (`#sakana-collapse-btn`), or mobile default (`<= 700px`) — a subtle translucent corner dot (`#sakana-restore-dot`) renders directly in the page DOM so users in BOTH Bangumi 超合金组件 (`/dev/app/3549`) and Tampermonkey can always restore it with one click without any GM menu dependency.

## Sub-features

- `icon-alignment` renders all 6 `.sakana-widget-ctrl-item` icons with identical Ionicons `512×512` `viewBox`, uniform `18×18px` display-block SVGs, and flex centering.
- `github-link-override` rewrites the control bar GitHub link (`#sakana-github-link`) to `https://github.com/flynncao/bangumi-sakana-widget` (`target="_blank" rel="noopener noreferrer"`).
- `restore-dot-permanent-hide` shows `#sakana-restore-dot` when `displayMode === "0"` and clicking it clears permanent hide + `collapsed` in `localStorage` so visibility persists across reload.
- `restore-dot-collapse-and-mobile` shows `#sakana-restore-dot` on `×` collapse (`#5 綿飴`) and mobile default (`#6 mizudiwood`), expanding to compact `132px` mobile size with `34×34px` touch buttons.

## How to get to it (user POV)

- Open settings (`#sakana-setting-btn`), select `永久隐藏（保留左下角小圆点）`, click `保存` → after reload, hover/click the bottom-left translucent dot (`#sakana-restore-dot`) to restore.
- Click `×` (`#sakana-collapse-btn`) → widget collapses and stays hidden across reloads with `#sakana-restore-dot` available in the bottom-left corner.
- Click the GitHub icon in `.sakana-widget-ctrl` → opens `https://github.com/flynncao/bangumi-sakana-widget` in a new tab.

## Driving it with verify-sakana

Preconditions:

- `npm run build` and `npm test` (6/6 tests across `mute-button.test.js` and `visibility-and-mobile.test.js`) pass.
- Fixture host is running (`verify-sakana.mjs launch --run-dir "$RUN_DIR"`).

- **Run unit & E2E verification.** Run `npm test` and `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs drive all --run-dir "$RUN_DIR" --evidence-dir "$EVIDENCE_DIR"`. Observable result: all 6 unit tests pass and `proof.json` confirms mute, reload persistence, and settings modal pass.
- **Visual browser check (L1 `agent-browser`).** Open the launched local fixture page in `agent-browser`, confirm all 6 control bar icons align on the same vertical center line with identical bounding boxes, confirm `#sakana-github-link` points to `https://github.com/flynncao/bangumi-sakana-widget`, capture screenshot of the aligned control bar, switch to permanent hide (`displayMode = "0"`), reload, confirm `#sakana-restore-dot` is visible at bottom-left, capture screenshot, click `#sakana-restore-dot`, confirm widget restores and persists across reload, then close browser.

## Gotchas

- Bangumi 超合金组件 (`/dev/app/3549`) runs as a regular site script without Tampermonkey `GM_registerMenuCommand`; never rely on GM menus as the only way to unhide a permanently hidden widget.
- Always inspect real rendered SVG bounding boxes in a browser when adding icons to `.sakana-widget-ctrl`; mixed `viewBox` sizes (e.g. `24×24` vs `512×512` vs `1024×1024`) cause optical size and baseline drift even when CSS `width`/`height` match.
