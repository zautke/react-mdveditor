# Docker dev watch — browser verification

Date: 2026-10-02  
Project: docdex / mdeditor  
Protocol: KB `projects/mdeditor/protocols/docdex-docker-dev-browser-automation` (derived from the active Merlyn browser-automation SSoT)  
Target: `https://adagio.local:5250/`  
Browser page: Chrome DevTools page 3; same page used across the hot-reload probe.

## Run result

| Gate | Result | Evidence |
|---|---|---|
| Merged Compose configuration valid | PASS | `docker compose -f compose.yml -f compose.dev.yml config --quiet` exited 0 |
| Sidecars health-started; only dev frontend recreated | PASS | `docker:dev` output; db-sidecar and url-sidecar remained healthy with 2026-09-25 creation timestamps; frontend-dev recreated 2026-10-02 as container `a669a17032f5eca2aaeaf485e65a0d92df34712a606ec2805d019f1996644c1a` |
| Watch stayed attached | PASS | Compose output: `Watch enabled`, `Attaching to frontend-dev-1`; live process check found `cmd.exe` PID 32480, `docker.exe` PID 34720, and `docker-compose.exe` PID 22092; shell session `sh_0fde7fcdf001EOS9zNl39pxYSN` remains active |
| App loaded at desktop and mobile viewports | PASS | Baseline and restored tab-bar screenshots below |
| App-source hot reload without browser navigation | PASS | Temporary ` · HMR` suffix in `src/components/ui/tabs/tab-name.tsx` appeared; same page time origin `1790966424771.3`, one navigation entry; Vite logged HMR update. Source restored, suffix disappeared on same page. `git diff --exit-code -- src/components/ui/tabs/tab-name.tsx` exited 0. |
| Console/network after stable load | PASS | No browser console errors or warnings. Inspected 627 relevant network requests; 0 non-2xx/3xx responses. |
| Shared workspace source watch rule | CONFIGURED, not live-probed | Compose `sync+exec` syncs `design-system/ui/src`, then runs `pnpm --filter @braisenly/ui build`; app-source HMR was exercised live. |
| User documents modified | NO | No tab/document interaction performed. Full-page captures and accessibility snapshots were discarded because active document contained private interview-prep content; only tab-bar crops are retained. |

## Screenshot evidence

Only the tab strip is captured; document bodies and saved content are excluded.

### Baseline

Desktop (1280 × 900 viewport):

![Baseline desktop tab strip](baseline-desktop-tabbar.png)

Mobile (390 × 844 viewport):

![Baseline mobile tab strip](baseline-mobile-tabbar.png)

### Hot reload sentinel

The visible `· HMR` marker was present after saving the source file. This capture was taken without navigating or reloading the browser page.

![Hot-reloaded desktop tab strip](hot-reload-desktop-tabbar.png)

### Restored source

After restoring the exact original JSX, the marker disappeared via HMR. Desktop and mobile tab strips match their baseline captures.

![Restored desktop tab strip](restored-desktop-tabbar.png)

![Restored mobile tab strip](restored-mobile-tabbar.png)

## Startup note

First screenshot raced the forced dev-container recreation and showed a blank page while Vite's WebSocket was reconnecting. That capture was discarded. A fresh navigation after the container reported healthy rendered the existing app and its shared documents. No application data was changed.

## Verification

- `pnpm exec node --test scripts/docker-dev.test.mjs` — 2/2 pass (red observed before implementation).
- `pnpm test` — 55/55 pass (41 persistence + 14 sidecar).
- `pnpm typecheck` — pass.
- `pnpm lint` — pass; emitted existing outdated `baseline-browser-mapping` data warning.
- `pnpm build` — pass; emitted existing large-chunk warnings (>500 kB).
- `docker compose -f compose.yml -f compose.dev.yml config --quiet` — pass.

---

_2026-10-05 (lane-d, append-only): generic lessons from this file promoted to master-kb: [[reference/tools/web-app-browser-automation-gotchas-agent-driven]] (recreate race, evidence privacy). Local content above is unchanged._
