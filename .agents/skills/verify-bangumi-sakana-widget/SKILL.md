---
name: verify-bangumi-sakana-widget
description: "End-to-end verification skill for bangumi-sakana-widget (Bangumi UserScript): launches an isolated local Bangumi fixture host, drives the real index.user.js mute toggle, audio silencing, localStorage persistence, cross-tab sync, and settings modal, captures proof artifacts, and documents live bgm.tv browser verification."
---

# Verify `bangumi-sakana-widget`

Use this skill to verify `bangumi-sakana-widget` (`index.user.js`) the way a Bangumi user experiences it. Read [`features/README.md`](./features/README.md) first to pick the feature recipes to drive.

## Surface & Architecture

- **Primary surface:** Browser UserScript (`index.user.js`) injected into `bgm.tv`, `bangumi.tv`, and `chii.in`, mounting `sakana-widget-z@1.0.3` into `#sakana-widget` with custom control buttons (`#sakana-mute-btn`, `#sakana-setting-btn`), redesigned settings modal (`#sakana-modal`), bottom-left restore dot (`#sakana-restore-dot`), and blank-area right-click menu (`#sakana-context-menu`) when hidden.
- **Isolation:** Each local verification run binds an isolated localhost port and writes its PID/scratch files to `/tmp/verify-sakana-<run-id>/`, so concurrent runs never collide and never mutate a user's real Bangumi browser profile.

## Launch

1. Confirm dependencies/syntax once:
   ```bash
   cd ~/personal-apps/bangumi-sakana-widget && npm run build
   ```
2. Launch an isolated local Bangumi fixture host that serves a Bangumi-compatible DOM (`#dock ul`), a local `SakanaWidget` runtime shim matching `sakana-widget-z@1.0.3`, and the real `index.user.js` from disk:
   ```bash
   RUN_ID="run-$(date +%s)"
   RUN_DIR="/tmp/verify-sakana-${RUN_ID}"
   node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs launch --run-dir "$RUN_DIR"
   ```
   **Ready signal:** stdout prints JSON with `"ready": true`, `"url": "http://127.0.0.1:<port>/"`, and `"pid": <pid>`, and `GET /health` returns HTTP `200` with `{"ok": true, "userscript": "index.user.js"}`.

## Doctor

Run the read-only health check before driving any feature (and whenever anything looks off):

```bash
node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs doctor --run-dir "$RUN_DIR"
```

Doctor verifies:
1. `index.user.js` parses cleanly (`node --check`) and contains valid `==UserScript==` headers (`@name`, `@version`, `@match`).
2. `npm test` passes (all unit tests green).
3. If `--run-dir` is passed, the launched fixture server PID is alive and `GET <url>/health` returns HTTP `200` serving the exact `index.user.js` version from this checkout.

## Drive

Drive mapped features through the helper CLI or a browser tool (`agent-browser` / Antigravity `browser` subagent) targeting the stable DOM handles below:

- **Stable handles in `index.user.js`:**
  - Mute button: `#sakana-mute-btn` (`role="button"`, `aria-pressed`, `aria-label="静音"` / `"取消静音"`, `data-muted="true"|"false"`)
  - Settings button: `#sakana-setting-btn` (`role="button"`, `aria-label="设置"`)
  - Settings modal: `#sakana-modal`, `#displayMode`, `#sakana-setting-save-btn`, `#sakana-setting-close-btn`
  - Widget root & audio: `#sakana-widget`, `#sakana-widget audio`
  - Restore controls when hidden: `#sakana-restore-dot` (`恢复石蒜挂件`) and blank-area right-click `#sakana-context-menu` (`#sakana-ctx-show`, `#sakana-ctx-settings`)
- **Scripted end-to-end drive (real `index.user.js` executed in isolated DOM + live fixture server fetch):**
  ```bash
  EVIDENCE_DIR="$PWD/verification-evidence/${RUN_ID}"
  node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs drive mute-toggle \
    --run-dir "$RUN_DIR" \
    --evidence-dir "$EVIDENCE_DIR"
  ```
  Supported `<feature>` values: `mute-toggle`, `persistence-sync`, `settings-modal`, `all`.
- **Live Bangumi (`bgm.tv`) browser verification (Local Brave + Tampermonkey):** Local **Brave** already has Tampermonkey configured for the Bangumi plugins wired directly to the local outputs under `~/projects/plugins/` (including `~/projects/plugins/bangumi-sakana-widget/index.user.js`). For real-site debugging and visual verification, open `https://bgm.tv` in Brave to test changes live and capture real screenshots; see [`features/bangumi-live-browser-injection.md`](./features/bangumi-live-browser-injection.md) for the full checklist.

## Evidence

- **Location:** Store proof artifacts in `~/personal-apps/bangumi-sakana-widget/verification-evidence/<run-id>/` (gitignored, preserved across cleanup).
- **Proof standards:**
  - Capture the user action (click / `Enter` / `Space` / character switch / modal save) **and** the resulting observable state (`aria-pressed`, `aria-label`, `title`, `audio.muted`, `audio.paused`, `localStorage.getItem('BangumiSakanaWidget_muted')`).
  - Verify persistence across a simulated reload (second fresh boot reading the persisted `localStorage`).
  - When verifying only against the local Bangumi fixture (without a logged-in `bgm.tv` browser session), explicitly report the live-site precondition gap rather than claiming real `bgm.tv` verification succeeded.

## Cleanup

Always tear down only the PID created by this run — never kill by process name, and never delete `$EVIDENCE_DIR`:

```bash
node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs cleanup --run-dir "$RUN_DIR"
```

Verify after cleanup that `$RUN_DIR` is removed while `$EVIDENCE_DIR/proof.json` still exists on disk.

## Helpers

- [`helpers/verify-sakana.mjs`](./helpers/verify-sakana.mjs) — executable Node 22+ CLI (`launch`, `doctor`, `drive`, `cleanup`):
  - `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs launch --run-dir /tmp/verify-sakana-demo`
  - `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs doctor --run-dir /tmp/verify-sakana-demo`
  - `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs drive all --run-dir /tmp/verify-sakana-demo --evidence-dir verification-evidence/demo`
  - `node .agents/skills/verify-bangumi-sakana-widget/helpers/verify-sakana.mjs cleanup --run-dir /tmp/verify-sakana-demo`
