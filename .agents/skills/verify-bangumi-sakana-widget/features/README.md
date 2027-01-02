# Bangumi Sakana Widget verification map

This directory is the maintained source for verifying user-facing behavior of `bangumi-sakana-widget` (`index.user.js`). Read this index before driving the UserScript, then follow the matching feature file.

## Baseline preconditions

- Run `npm run build` (`node --check index.user.js`) with zero errors.
- Launch an isolated local Bangumi fixture host via `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs launch --run-dir "$RUN_DIR"`.
- Run `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs doctor --run-dir "$RUN_DIR"` and require `ok: true` and matching `@version`.
- Never mutate the user's real Bangumi browser profile during automated local checks.

## Driving conventions

- Prefer stable element IDs and ARIA attributes (`#sakana-mute-btn`, `aria-pressed`, `aria-label`, `#sakana-setting-btn`, `#sakana-modal`, `#sakana-widget audio`).
- Treat every command as literal and keep quoted flags unchanged.
- Always run `cleanup --run-dir "$RUN_DIR"` after each run, even on failure; never delete `verification-evidence/`.

## Proof and skip reporting

- Capture both the action (click / keyboard / character switch / modal save) and the resulting observable state (`aria-pressed`, `audio.muted`, `audio.paused`, `localStorage`).
- Persistence proof requires a second fresh boot reading `BangumiSakanaWidget_muted` from `localStorage`.
- If a live `bgm.tv` browser session is unavailable, explicitly report `liveBangumiSessionVerified: false` and the unmet login/session precondition — never claim live Bangumi verification passed via the local fixture.

## Feature entry contract

Each feature file starts with an H1 title and one summary paragraph, followed by four H2 sections in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with verify-sakana`, and `Gotchas`.

## Features

- [Mute toggle and audio silence](./mute-toggle-and-audio-silence.md) covers click/keyboard muting, immediate pause of active sound, character switch silence, and unmute recovery.
- [LocalStorage persistence and cross-tab sync](./localstorage-and-cross-tab-sync.md) covers reload restoration of `BangumiSakanaWidget_muted` and `storage` event synchronization across open tabs.
- [Settings modal and display mode](./settings-modal-and-display-mode.md) covers opening `#sakana-modal`, switching `displayMode`, saving to `localStorage`, and Dock restore visibility.
- [Persistent collapse and mobile-friendly mode](./persistent-collapse-and-mobile.md) covers persisting collapse across reloads (`#5 綿飴`) and responsive mobile launcher + 132px touch-friendly layout (`#6 mizudiwood`).
- [Live Bangumi (`bgm.tv`) browser injection](./bangumi-live-browser-injection.md) covers verifying `index.user.js` directly on a real Bangumi page via browser automation and documenting the logged-in session precondition.
