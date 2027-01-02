# Settings modal and display mode

Users can open the settings modal from the widget control bar, choose whether to always hide, hide on mobile, or always show the widget, and save without overwriting their mute preference.

## Sub-features

- `settings-open` displays `#sakana-modal` on click or keyboard activation of `#sakana-setting-btn`.
- `settings-save` writes `BangumiSakanaWidget_displayMode` to `localStorage` and triggers a page reload.
- `settings-preserve-mute` leaves `BangumiSakanaWidget_muted` untouched when saving display settings.

## How to get to it (user POV)

- Click the gear icon (`#sakana-setting-btn`) in `.sakana-widget-ctrl`.
- Change `#displayMode` (`始终隐藏` / `在移动端隐藏` / `始终显示`) and click `#sakana-setting-save-btn` (`保存`).

## Driving it with verify-sakana

Preconditions:

- Fixture host is running (`verify-sakana.mjs launch --run-dir "$RUN_DIR"`).
- `verify-sakana.mjs doctor --run-dir "$RUN_DIR"` passes.

- **Run settings modal recipe.** Run `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs drive settings-modal --run-dir "$RUN_DIR" --evidence-dir "$EVIDENCE_DIR"`. Observable result: exit code `0`, modal switches to `display: block`, `savedDisplayMode === '"0"'`, and `reloadedOnSave === true`.
- **Inspect proof artifact.** Read `$EVIDENCE_DIR/proof.json`. Observable result: `settings-modal` step reports `passed: true`.

## Gotchas

- `displayMode` defaults to `'1'` (string); always compare `String(userSettings.displayMode)` so legacy numeric `1` stored by v0.0.2 behaves identically to `'1'`.
- Saving settings calls `window.location.reload()` after showing an alert; headless browsers must accept or stub `window.alert`.
