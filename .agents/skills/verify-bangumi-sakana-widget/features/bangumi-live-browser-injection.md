# Live Bangumi (`bgm.tv`) browser injection

Verifies `index.user.js` directly inside a real Bangumi page (`https://bgm.tv/`) so CDN loading of `sakana-widget-z@1.0.3`, Bangumi `#dock` integration, and real browser `<audio>` muting are proven end-to-end before release.

## Sub-features

- `live-bgm-mount` loads `sakana-widget-z@1.0.3` CSS/JS from jsDelivr and mounts `#sakana-widget` on `bgm.tv`.
- `live-bgm-dock` appends `#show-sakana-widget-btn` (`显示石蒜`) inside `#dock ul`.
- `live-bgm-mute` toggles `#sakana-mute-btn` and persists `BangumiSakanaWidget_muted` in `bgm.tv` origin `localStorage`.

## How to get to it (user POV)

- Install `index.user.js` in Tampermonkey/Violentmonkey and visit `https://bgm.tv/` (or any subject page such as `https://bgm.tv/subject/364450`).
- Click `#sakana-mute-btn` on the bottom-left widget toolbar and reload the page.

## Driving it with verify-sakana

Preconditions:

- A browser profile logged into `https://bgm.tv/` (required for full user Dock layout `#dock ul` and realistic session cookies) and outbound access to `cdn.jsdelivr.net`.
- Check macOS memory pressure (`sysctl -n kern.memorystatus_vm_pressure_level`) before launching `agent-browser`.

- **Open Bangumi subject page.** Run `agent-browser open https://bgm.tv/` using the user's authorized session profile and wait for network idle. Observable result: page title contains `Bangumi` and `#dock` is present.
- **Inject repo `index.user.js`.** Evaluate the contents of `index.user.js` via `agent-browser eval` (or verify Tampermonkey already injected it) and wait for `#sakana-mute-btn` to appear inside `#sakana-widget .sakana-widget-ctrl`. Observable result: `#sakana-mute-btn` is visible with `aria-pressed="false"` and `#sakana-widget audio` exists.
- **Toggle mute & capture evidence.** Click `#sakana-mute-btn`, verify `document.querySelector('#sakana-widget audio').muted === true` and `localStorage.getItem('BangumiSakanaWidget_muted') === 'true'`, reload, confirm `aria-pressed="true"` persists, and save a viewport screenshot to `$EVIDENCE_DIR/bgm-live-muted.png`.

## Gotchas

- **Logged-in `bgm.tv` precondition:** Guest/unauthenticated visits to `bgm.tv` can differ in `#dock` layout or trigger Cloudflare/rate-limit checks on automated browsers. If no authenticated `bgm.tv` session is available in the current environment, report `liveBangumiSessionVerified: false` with the unmet precondition and run the local fixture recipes (`verify-sakana.mjs drive all`) instead of faking a live pass.
- Real browser autoplay policies may reject `audio.play()` before a user gesture; always click the widget or page first when testing unmuted sound playback.
- Close the `agent-browser` session cleanly in teardown so no browser helper processes remain.
