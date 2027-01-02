# Mute toggle and audio silence

Clicking or activating the mute button (`静音按钮`) immediately mutes and pauses all Sakana Widget audio, updates the icon and accessible state, keeps audio silent across character switches, and restores playback when unmuted.

## Sub-features

- `mute-click-toggle` toggles mute on click without showing any placeholder alert.
- `mute-active-pause` immediately silences and pauses audio already playing when muted.
- `mute-character-switch` preserves mute state after `setCharacter('chisato')` reloads the `<audio>` source.
- `mute-keyboard-a11y` supports `Enter` and `Space` activation with updated `aria-pressed`, `aria-label`, and `title`.

## How to get to it (user POV)

- Click the speaker icon (`#sakana-mute-btn`) in the Sakana Widget bottom control bar (`.sakana-widget-ctrl`).
- Focus `#sakana-mute-btn` via `Tab` and press `Enter` or `Space`.

## Driving it with verify-sakana

Preconditions:

- Fixture host is running (`verify-sakana.mjs launch --run-dir "$RUN_DIR"`).
- `verify-sakana.mjs doctor --run-dir "$RUN_DIR"` passes.

- **Run mute-toggle recipe.** Run `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs drive mute-toggle --run-dir "$RUN_DIR" --evidence-dir "$EVIDENCE_DIR"`. Observable result: exit code `0`, `beforeMute.audioMuted === false`, `afterMute.ariaPressed === "true"`, `afterMute.audioMuted === true`, `afterMute.audioPaused === true`, `afterCharacterSwitchMuted === true`, and playback count increments again only after unmuting.
- **Inspect proof artifact.** Read `$EVIDENCE_DIR/proof.json`. Observable result: `steps[0].feature === "mute-toggle"` and `steps[0].passed === true`.

## Gotchas

- `sakana-widget-z@1.0.3` resets `this._domAudio.src` and calls `load()` on character switch; verifying mute without switching characters misses regressions where audio resets.
- `.sakana-widget-ctrl` defaults to `width: 112px` in upstream CSS (4 buttons); verify `#sakana-widget .sakana-widget-ctrl { width: auto; }` is injected so `#sakana-mute-btn` and `#sakana-setting-btn` do not overflow.
