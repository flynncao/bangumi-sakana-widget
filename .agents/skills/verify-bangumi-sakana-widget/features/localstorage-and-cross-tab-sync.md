# LocalStorage persistence and cross-tab sync

Mute preference persists across page reloads under `BangumiSakanaWidget_muted` in `localStorage` and synchronizes instantaneously across other open Bangumi tabs via the `window` `storage` event.

## Sub-features

- `persist-reload` restores muted state (`aria-pressed="true"`, `audio.muted === true`) on fresh mount before any user interaction.
- `cross-tab-sync` updates button UI and audio mute state when another tab writes `BangumiSakanaWidget_muted`.

## How to get to it (user POV)

- Toggle `#sakana-mute-btn` to muted, then reload the Bangumi page.
- Open two Bangumi tabs (`bgm.tv`) and click `#sakana-mute-btn` in Tab A while observing Tab B.

## Driving it with verify-sakana

Preconditions:

- Fixture host is running (`verify-sakana.mjs launch --run-dir "$RUN_DIR"`).
- `verify-sakana.mjs doctor --run-dir "$RUN_DIR"` passes.

- **Run persistence & cross-tab recipe.** Run `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs drive persistence-sync --run-dir "$RUN_DIR" --evidence-dir "$EVIDENCE_DIR"`. Observable result: exit code `0`, `persistedStorage.BangumiSakanaWidget_muted === "true"`, `restoredMutedOnReload === true`, and `crossTabUnmuteSynced === true`.
- **Inspect proof artifact.** Read `$EVIDENCE_DIR/proof.json`. Observable result: confirms second boot restored muted state from storage and external `storage` event switched audio back to unmuted without re-writing storage.

## Gotchas

- `storage` events only fire in *other* tabs of the same origin, not the tab that called `localStorage.setItem`.
- Corrupt non-JSON values in `localStorage` must fail safely to default (`false`) rather than throwing and aborting widget initialization.
