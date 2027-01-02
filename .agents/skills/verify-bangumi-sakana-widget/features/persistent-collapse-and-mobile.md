# Persistent collapse and mobile-friendly mode

Clicking the widget close button (`×`, `#sakana-collapse-btn`) persists `BangumiSakanaWidget_collapsed = true` so the widget stays collapsed across reloads, while narrow mobile viewports (`<= 700px`) default to an unobtrusive corner launcher (`#sakana-mobile-launcher`) and compact 132px touch-friendly layout.

## Sub-features

- `collapse-persist` hides `#sakana-widget` on close click, silences audio, persists `BangumiSakanaWidget_collapsed = true`, and stays hidden after reload.
- `collapse-restore-dock` restores the widget and clears `BangumiSakanaWidget_collapsed` when clicking `#show-sakana-widget-btn` (`显示石蒜`).
- `mobile-launcher` shows `#sakana-mobile-launcher` (`40×40px`) on mobile (`<= 700px`) with default `displayMode: "1"` instead of blocking page reading.
- `mobile-compact-size` sizes the expanded mobile widget to `132px` with `36×36px` control bar touch targets and responsive settings modal.

## How to get to it (user POV)

- Desktop/mobile: click `×` (`#sakana-collapse-btn`) on the widget toolbar to collapse permanently; click `显示石蒜` in the Bangumi Dock to restore.
- Mobile (`<= 700px`): tap the compact `🐟` pill (`#sakana-mobile-launcher`) at the bottom-left corner to expand, or click `×` to hide both widget and launcher permanently.

## Driving it with verify-sakana

Preconditions:

- `npm run build` and `npm test` (including `tests/visibility-and-mobile.test.js`) pass.
- Fixture host is running (`verify-sakana.mjs launch --run-dir "$RUN_DIR"`).

- **Run persistence & mobile suite.** Run `npm test` and `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs drive all --run-dir "$RUN_DIR" --evidence-dir "$EVIDENCE_DIR"`. Observable result: `tests/visibility-and-mobile.test.js` passes 3/3 (persistent collapse across reload, mobile 132px launcher expand/dismiss, viewport resize transition) and `proof.json` records passing steps.

## Gotchas

- `sakana-widget-z@1.0.3` binds `this.unmount` to `this._domCtrlClose` inside `mount()`; always register the collapse interceptor in capture phase (and wrap `instance.unmount`) so clicking `×` never detaches the widget permanently without saving `collapsed = true`.
- When `collapsed === true`, `#sakana-mobile-launcher` must also stay hidden so users who explicitly dismissed the widget are not nagged by a floating button.
