# Live Bangumi (`bgm.tv`) browser injection

Verifies `index.user.js` directly inside a real Bangumi page (`https://bgm.tv/`) so CDN loading of `sakana-widget-z@1.0.3`, Bangumi `#dock` integration, and real browser `<audio>` muting are proven end-to-end before release.

## Sub-features

- `live-bgm-mount` loads `sakana-widget-z@1.0.3` CSS/JS from jsDelivr and mounts `#sakana-widget` on `bgm.tv`.
- `live-bgm-restore` leaves `#dock` untouched and exposes `#sakana-restore-dot` + blank-area `#sakana-context-menu` whenever the widget is hidden.
- `live-bgm-mute` toggles `#sakana-mute-btn` and persists `BangumiSakanaWidget_muted` in `bgm.tv` origin `localStorage`.

## How to get to it (user POV)

- **Recommended local dev/debug path (Brave + Tampermonkey):** Local **Brave** already has Tampermonkey configured for the Bangumi plugins wired directly to the local outputs under `~/projects/plugins/` (e.g., `~/projects/plugins/bangumi-sakana-widget/index.user.js`). Open `https://bgm.tv/` (or any subject page such as `https://bgm.tv/subject/364450`) in Brave, reload after editing local files, test directly on the live page, and capture real screenshots there.
- **End-user install path:** Install `index.user.js` in Tampermonkey/Violentmonkey (or enable Bangumi 超合金组件 `/dev/app/3549`) and visit `https://bgm.tv/`.
- Click `#sakana-mute-btn`, `#sakana-setting-btn`, `#sakana-collapse-btn` (`×`), and `#sakana-restore-dot` (`小圆点`) on the live page and reload to confirm persistence.

## Driving it with verify-sakana

Preconditions:

- Local **Brave** browser with Tampermonkey already wired to local plugin outputs under `~/projects/plugins/` and logged into `https://bgm.tv/` (or another authorized browser profile with Tampermonkey + `bgm.tv` session), plus outbound access to `cdn.jsdelivr.net`.
- Check macOS memory pressure (`sysctl -n kern.memorystatus_vm_pressure_level`) before launching or attaching to a browser.

- **Open Bangumi page in Brave.** Navigate to `https://bgm.tv/` (already logged in, Tampermonkey loading local `~/projects/plugins/bangumi-sakana-widget/index.user.js`) and wait for `#sakana-mute-btn` inside `#sakana-widget .sakana-widget-ctrl`. Observable result: page renders with Bangumi `#dock`, aligned 6-icon control bar, `#sakana-github-link` pointing to `https://github.com/flynncao/bangumi-sakana-widget`, and `#sakana-widget audio`.
- **Verify controls & capture real screenshots.** Test mute toggle (`#sakana-mute-btn`), redesigned settings modal (`#sakana-setting-btn` in both light and Bangumi dark themes), voice mode (`标准`/`鬼畜打断`/`混沌叠加`), character toggle (`takina` ⇄ `chisato`), and permanent hide / `×` collapse → bottom-left `#sakana-restore-dot` restoration across reload. Save real `bgm.tv` screenshots to `$EVIDENCE_DIR/`.

## Gotchas

- **Logged-in `bgm.tv` precondition:** Guest/unauthenticated visits to `bgm.tv` can differ in `#dock` layout or trigger Cloudflare/rate-limit checks on automated browsers. If no authenticated `bgm.tv` session is available in the current environment, report `liveBangumiSessionVerified: false` with the unmet precondition and run the local fixture recipes (`verify-sakana.mjs drive all`) instead of faking a live pass.
- Real browser autoplay policies may reject `audio.play()` before a user gesture; always click the widget or page first when testing unmuted sound playback.
- Close the `agent-browser` session cleanly in teardown so no browser helper processes remain.
