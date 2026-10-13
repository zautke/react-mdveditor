# Build & release lane

How a Merlyn build gets its identity, and how finished builds are preserved so
an alternate version can be loaded in Chrome instantly.

This exists because of a concrete failure: on 2026-07-26 the extension running
in Chrome was a build from an earlier commit than `.output/chrome-mv3`
contained, and there was no way to tell from inside the browser. Every build now
carries its own provenance.

## Version scheme

```
0.2.6.1001-vercel-ai-release
└─┬─┘ └┬─┘ └───────┬───────┘
  │    │           └─ branchLabel — branch with its scope prefix stripped
  │    └───────────── slot — recency rank of the lane (see below)
  └────────────────── base — first three components of package.json "version"
```

Two fields come out of this, both generated:

| Manifest field | Value | Why |
| --- | --- | --- |
| `version` | `0.2.6.1001` | Chrome only accepts 1–4 integers, each ≤ 65535 |
| `version_name` | `0.2.6.1001-vercel-ai-release` | Human-readable lane identity |

WXT derives `version` by stripping the suffix off `version_name`, so setting
`version_name` alone is enough. Firefox does not support `version_name` and WXT
drops it automatically — Firefox builds still carry the numeric `version`.

## The slot number (a.k.a. the build number)

`MERLYN_RELEASE_SLOT` in `.env` **pins the slot outright**, and that is how the
repo runs today: the slot is the **build number**, incremented once per ordinary
task commit. It was reset from the old pin of `1500` to **`3`** on 2026-09-19;
read `.env` (or run `pnpm release:print`) for the current value. The base `major.minor.patch` only
moves on a `feat`-scope commit, which also takes the `vM.m.p` tag — see the
versioning rule in `CLAUDE.md`.

When the pin is **absent**, the slot is derived instead:
`slot = MERLYN_RELEASE_SLOT_BASE + rank`, where the configured release branches
are ranked by **latest commit time, oldest first**. A higher slot means the lane
was worked on more recently — that is the entire point of the derived number.

Ties are broken on the *previous* commit's timestamp, because lanes frequently
receive an identical scripted docs commit in the same second; the commit before
it is what actually distinguishes their recency.

Current assignment:

| Slot | Branch | Tag |
| --- | --- | --- |
| 1000 | `feat/mcp-phases-6-14` | `0.2.6.1000-mcp-phases-6-14` |
| 1001 | `feat/vercel-ai-release` | `0.2.6.1001-vercel-ai-release` |
| 1002 | `feat/agent-rebuild` | `0.2.6.1002-agent-rebuild` |
| 1003 | `development` | `0.2.6.1003-development` |

Slots are **recomputed on every build**. If you commit to a lane and rebuild,
its slot can move. The git tag is the frozen record; the slot is a live signal.

## What happens on `pnpm build`

```mermaid
flowchart LR
    A[pnpm build:chrome] --> B[wxt build]
    B --> C{{wxt.config.ts}}
    C -->|resolveReleaseIdentity| D[manifest.version_name<br/>0.2.6.1001-vercel-ai-release]
    B --> E[.output/chrome-mv3]
    E --> F[release-stamp --action archive]
    F --> G[RELEASE.json written<br/>into the build itself]
    G --> H[releases/0.2.6.1001-vercel-ai-release/chrome-mv3]
    F --> I[releases/INDEX.md regenerated]
```

`RELEASE.json` is written into the build directory *before* the copy, so
`.output` and the archived copy stay byte-identical and both are
self-describing:

```json
{
  "version": "0.2.6.1001-vercel-ai-release",
  "branch": "feat/vercel-ai-release",
  "slot": 1001,
  "sha": "f5f7c5b",
  "commitIso": "2026-07-27T05:22:00.000Z",
  "browser": "chrome",
  "builtAtIso": "2026-07-27T05:29:11.201Z"
}
```

## Preserved builds

```
releases/
├── INDEX.md                              generated, sorted by slot
└── 0.2.6.1001-vercel-ai-release/
    ├── chrome-mv3/                       loadable unpacked
    └── firefox-mv2/
```

The directory name *is* the version, so a directory can never disagree with the
manifest inside it. `releases/` is **gitignored** — a full build is ~7 MB and
has no business in git history.

## Build reports — the durable half

Because `releases/` is disposable, every build also writes a small **tracked**
provenance record:

```
docs/releases/
├── LEDGER.md                             generated, most recently active first
├── 0.2.6.1001-vercel-ai-release.json
└── 0.2.6.1003-vercel-ai-release.json
```

```json
{
  "version": "0.2.6.1003-vercel-ai-release",
  "manifestVersion": "0.2.6.1003",
  "branch": "feat/vercel-ai-release",
  "branchLabel": "vercel-ai-release",
  "slot": 1003,
  "sha": "fa0f1d4",
  "commitIso": "2026-07-27T05:43:38.000Z",
  "browsers": ["chrome", "firefox"]
}
```

These records deliberately **exclude `builtAtIso`**. Every field is a function
of the commit, so re-archiving the same commit rewrites a byte-identical file
and the working tree stays clean — verified. Wall-clock build time lives in the
`RELEASE.json` inside the gitignored build, where churn costs nothing.

Two tiers, two jobs:

| | `releases/` | `docs/releases/` |
| --- | --- | --- |
| Tracked in git | no | yes |
| Contains | the loadable build | the provenance record |
| Size | ~7 MB per build | ~250 bytes per version |
| Safe to delete | yes | no — it is the history |
| Answers | "let me run that version" | "what was active when" |

A lane can appear at more than one slot as work moves between branches (see
Caveats), so `commitIso` — not the slot — is the authoritative recency signal.
Git tags remain the frozen marker for deliberate release points.

## Swapping versions in Chrome — read this first

All builds share the pinned manifest `key` in `wxt.config.ts`, so **every
version resolves to the same extension id** (`fmepcdoebdjemcpkbppjaekjnjfmbokm`).

Consequences:

- You **cannot run two versions at once.** Chrome serves one directory per id.
- Swapping is: `chrome://extensions` → **Load unpacked** → point at
  `releases/<version>/chrome-mv3`. That **replaces the running build in place.
  There is no Remove step** — verified 2026-09-19, swapping `0.3.9.1500` →
  `0.3.9.3` with the extension's conversation history intact.
- **Never Remove to switch versions.** Uninstalling deletes the extension's
  storage: conversations, themes, provider settings, MCP secrets and the whole
  `fs_*` VFS.
- **IndexedDB survives the swap** precisely because the id is stable. That is
  why the key is pinned and must not be changed.

Unpacked extensions do **not** auto-reload when their files change. After any
rebuild of the directory Chrome currently points at, hit **Reload** on the
extension card, or you will keep running the previous code — exactly the failure
this lane was built to prevent.

To confirm what is actually loaded, in order of convenience:

1. **The sidepanel footer** — bottom left, in parentheses. It renders
   `version_name`, so it reads `(0.2.6.1003-vercel-ai-release)` and names the
   lane directly. This is the fastest check and needs nothing but the open
   panel. Wired in `entrypoints/sidepanel/App.tsx` via `buildIdentity()`;
   `AppFooter` itself stays presentational and reads no manifest.
2. `chrome://extensions` — Chrome shows `version_name` under the extension name.
3. `RELEASE.json` in the directory it was loaded from.

A footer reading a bare numeric version with no branch suffix means the build
predates this lane.

## Commands

```bash
pnpm release:print     # resolved identity + full slot ranking, no side effects
pnpm release:sync      # write the resolved identity into package.json "version"
pnpm build:chrome      # build + archive chrome
pnpm build:firefox     # build + archive firefox
pnpm build:safari      # build + archive safari
pnpm check             # typecheck + chrome + firefox — the verification gate
```

`release-stamp` takes named arguments only:

```bash
tsx scripts/release-stamp.ts --help
tsx scripts/release-stamp.ts -a archive -b chrome -r releases
```

## Files

| File | Role |
| --- | --- |
| `scripts/lib/release-version.ts` | Derives the identity. Single source of truth. |
| `scripts/release-stamp.ts` | CLI: `print` / `sync` / `archive` |
| `wxt.config.ts` | Sets `manifest.version_name` from the identity |
| `entrypoints/sidepanel/App.tsx` | `buildIdentity()` — feeds the footer |
| `releases/` | Loadable builds (gitignored) |
| `docs/releases/` | Tracked build reports + `LEDGER.md` (committed) |
| `.env` | `MERLYN_RELEASE_SLOT_BASE`, `MERLYN_RELEASE_BRANCHES`, `MERLYN_RELEASES_DIR`, `MERLYN_REPORTS_DIR` |

Config lives in `.env` per the repo's config-SSoT rule; `process.env` overrides
it so CI can change behaviour without editing a tracked file.

## Caveats

- **`release:sync` is not run automatically.** Builds stamp the *manifest*, not
  `package.json` — an automatic rewrite would dirty the tree on every build and
  on every branch switch. Run `pnpm release:sync` deliberately when you want the
  committed version to match, then commit it.
- **No automatic git tagging.** Tagging every build would produce a tag per
  build and would tag dirty trees. Tag deliberately at release points:
  `git tag "$(pnpm -s release:print | head -1 | awk '{print $3}')"`.
- If git is unavailable (tarball build), the identity resolver logs a warning
  and falls back to the `package.json` version rather than failing the build.
