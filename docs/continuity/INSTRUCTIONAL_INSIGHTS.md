# INSTRUCTIONAL INSIGHTS

_Append-only reusable patterns and lessons. Dated entries._

## 2026-10-12 — Dispute a runtime claim with endpoint, test, and ref evidence

- When a user disputes whether a live dev instance contains a fix, verify all three independently: request the exact source module from the running endpoint, inspect the targeted regression test/commit, and compare local/remote branch refs. For this React Preview issue, `:5250` served both `import-parser.ts` and `ReactPreview.tsx`; the parser preserved the full package subpath, and `c75146f` carried the regression test.
- Keep evidence boundaries explicit: served source proves what the dev server returns; it does not establish the image SHA or prove the browser rendered successfully. Branch heads also do not automatically describe a running dev container.
- For branch archaeology, compare the documented top 20 against `git log --all --date-order -n 20`; separately classify reachable branch tips and unreferenced objects. A stale branch ref can be safe to delete because active refs already contain its tip while a distinct dangling snapshot still merits preservation.
- Two independent read-only review passes caught report errors in change stats, a merge's first-parent diff, deletion safety, and dirty-worktree wording. After correcting them, validate report rows against Git again and ask reviewers to check the corrected text.
- Full mdeditor branch/worktree evidence, top-20 commit table, reviewer addendum, and KB bootstrap/schema limits are recorded at [[projects/mdeditor/reviews/mdeditor-branch-and-worktree-archaeology-audit-2026-10-12]].
- For typed KB mirror gates, a successful database smoke query is not projection evidence. Validate the exact node mapping; existing date-only or missing timestamp properties can block the projector even when the Neo4j transaction endpoint is reachable.

## 2026-10-05 — "Module not found" in a container: check which container first

- The image was correct; the failing server was a stale container. Order that settled it in minutes: (1) is the dep declared + in the lockfile importer, (2) is it installed in the current image (`docker run --rm --entrypoint sh <image> -c 'ls node_modules/<pkg>'`), (3) does a fresh container on a spare port resolve it (`compose run -p <spare>:5250`), (4) who owns the port (`Get-NetTCPConnection` → process command lines, plus `ss -ltnp` as root inside the default WSL distro). Only then recreate.

## 2026-10-05 — Never stash in a tree you did not fully read

- `git status` showed ` D .claude` all session; I treated it as noise. `git stash` "restores" every unstaged path to HEAD, and HEAD's version was a symlink, so a real directory was replaced. Before any command that rewrites the working tree, read every non-`??` status line and ask what HEAD's version of that path is. For A/B comparisons use `git worktree add <scratch> HEAD` — never stash.
- Windows keeps Volume Shadow Copies; `vssadmin list shadows` is the first recovery check for deleted untracked files.

## 2026-10-05 — An old test suite is the parity spec; run it in a real browser

- main had already built an isolation harness + Playwright spec for the old tab system. Retargeting it to the new kit turned "41 findings from reading code" into executable acceptance, and the first real run exposed 4 bugs no reviewer or jsdom test saw (hydration, rename/drag key capture, ghost id clash, dead overflow effect). Before replacing a component, look for its existing e2e/unit tests on every branch (`git show origin/main:...`) and make them pass against the replacement.
- When a mount-only effect "should" work but state never updates, re-run the effect by hand from the fiber (`memoizedState` chain → `inst.destroy(); create()`) to split "listener logic wrong" from "listener bound to the wrong lifecycle". Fix lifecycle-bound DOM listeners with React 19 callback refs that return cleanup.

## 2026-10-04 — "Where is the design system" is a cross-repo question

- `grep -ri phosphor` in the consuming repo found only icon-catalog noise. The real
  answer sat in another repo's **worktree** (`.worktrees/phosphor`, unmerged branch) and
  in a `~/.claude/projects/<other-repo>/memory/` note. Search order that worked: project
  memory dirs → sibling repos → `git worktree list` in the likeliest repo. A `git log`
  of the main tree is not enough when the feature lives on a worktree branch.

## 2026-10-04 — A blank page with zero console errors is a duplicate-React smell

- Linked package carried its own `node_modules/react`; the first module evaluation threw
  `null.useContext` before console capture started, so the page was just empty. Re-import
  the bundle with a cache-busting query under an `error` listener to surface it, then
  `resolve.dedupe`. Check `ls node_modules/<pkg>/node_modules/react` before blaming code.

## 2026-10-04 — Sub-agent gate that actually enforces

- Dispatch + `Monitor` sleeping to the gate (20-min warn, 25-min cap) + inline work in
  parallel. Agent finished in 6m12s; `TaskStop` the monitor. Measured numbers only —
  elapsed from the agent's first and last command timestamps, not its age.

## 2026-10-03 — PowerShell `@(@(a,b))` flattens; never bulk-replace with it

- A replacement map `@{ file = @(@('old','new')) }` with a single pair is
  flattened by PowerShell to `@('old','new')`, so `foreach ($p in ...)` yields
  strings and `$p[0]`/`$p[1]` are characters (`'t'`, `'e'`). Result: every `t`
  in `UrlPreview.tsx` became `e`. Multi-pair entries looked fine, hiding it.
- **Rule:** use the Edit tool for source changes. If scripting, build pairs with
  `,@('old','new')` (unary comma) and check `git diff --stat` per file before
  moving on: a one-line change showing hundreds of lines is corruption.

## 2026-10-03 — Verify CSS against computed styles, not source

- Source looked complete; the browser showed headings at 16px/400. Reading
  `getComputedStyle` on h1/h2/h3/p/ul before and after each edit caught three
  cascade surprises (preflight, `:where` specificity, per-element `ch`) that a
  diff review would miss. Probe computed values first, screenshot second.

## 2026-10-01 — `edit_note` append against a wrong identifier creates, not errors

- While writing this session to the KB, I called `edit_note(operation: "append")`
  on `agent-kb/indices/index-agent-kb` when the canonical index lives at
  `indices/index-agent-kb`. The server **materialized a fresh minimal note** at
  the wrong path and reported `fileCreated: true`, rather than failing. Had the
  path collided with a real note, "append" would have been destructive.
- **Rule: always `read_note` the target identifier immediately before any
  `edit_note`.** If the read shows a freshly-minted stub (title = slug, no body),
  the identifier is wrong — do not write. Confirm the permalink against an index
  or search before editing.
- Corollary: treat `fileCreated: true` on an `edit_note` as a **red flag**, not a
  success. Appends should only ever touch an existing note.

## 2026-10-01 — God components hide config-over-composition behind "orchestration"

- `TabSystem` looked like an orchestrator but was a god component: 19 props
  driving internal wiring of DnD, scroll, rename, and announcements. The tell,
  per GLM 5.3 review: a **data-array prop (`tabs`) plus a dozen behavioral
  props** — the component maps data internally instead of letting the consumer
  compose parts. Close-button/visibility props were symptoms, not the disease.
- CCC measurement: withdraw CCC-1 (not an atom) and CCC-4 (cva is class config,
  not subtype). Stand on CCC-2 (reaches into delegable internals), CCC-5 (parts
  unexported/unforkable), CCC-6 (placement via props).
- Decomposition boundary lesson: **don't invent a rank rung.** A `TabBar` wrapper
  around `TabList` + arrows + slot is a thin layer that declares hierarchy —
  merge arrows/overflow into the list as slots. And **DnD belongs in an opt-in
  `SortableTabList`**, not the root, so non-sortable consumers don't pay for
  dnd-kit.

## 2026-10-01 — A critique's detector tail is mostly noise; screen before citing

- The impeccable detector returned 114 findings, of which the actionable core was
  ~20: the rest were demo fixtures, string-literal matches (an `<img>` inside an
  error-message string), and context-blind pattern rules (blockquote left borders
  flagged as "side tabs"). **Always run the false-positive screen on the top
  rules before reporting counts** — raw count is not severity.

## 2026-07-26 — Whole-array state sync needs a revision, not a size check

- Any "client owns a list, PUTs the whole list" design has exactly one failure
  mode: **two clients, one stale, last writer deletes the difference.** Guards
  based on the *shape* of the payload (empty? too small?) cannot see it, because
  a stale array is structurally indistinguishable from a deliberate edit.
- The cheap correct fix is optimistic concurrency: a monotonic revision returned
  on read, echoed on write, `409` on mismatch. It costs one integer and one
  column, and it converts a silent data-loss bug into a retryable conflict.
- Wire the 409 into a **re-read-and-merge** path, not a retry. A retry re-sends
  the same stale payload; a merge is the only thing that preserves both writers.

## 2026-07-26 — Never key "adopt new data" off a status transition

- A pattern worth recognising: `setStatus(next)` early-returns when the status is
  unchanged, and the UI subscribed to that to know when to re-read merged state.
  The one case that mattered — a conflict-driven merge while already `online` —
  never changed status, so the UI kept its superseded list and pushed it back.
- **Data freshness and connection state are different signals.** Publish a
  revision counter on every wholesale replacement of the cache and subscribe to
  that. Status is for humans; revision is for correctness.

## 2026-07-26 — "Baked-in tested" starts by running the thing

- Four of the defects found this session — a 404-ing nginx prefix strip, a
  crash-looping dev container, inverted env precedence, host TLS paths in a
  container — were **invisible to typecheck, lint, build, and every unit test**.
  They appeared within ninety seconds of actually starting both stacks.
- Corollary: an integration surface that has never been run once is not
  "probably fine", it is untested. Prod's persistence proxy had been broken for
  as long as it had existed, and nothing reported it because the client's
  degraded mode is silent by design.
- Prove shared infrastructure with an **identity assertion, not a behaviour
  assertion**. "Both stacks can read a document" is weak; "both stacks report
  the same process UUID and the same host inode" cannot be faked by coincidence.

## 2026-07-26 — Test doubles must match the real object's *interface shape*

- The client tests initially failed on one case because the `localStorage`
  double was Map-backed, while the code under test enumerates the store with
  `Object.keys(localStorage)` — valid against real Web Storage, silently empty
  against the double. The failure was in the harness, but it was pointing at a
  real coupling.
- Rule: when doubling a host object, replicate how callers *traverse* it, not
  just its named methods.

## 2026-07-26 — Rescue before you repair

- The first action after discovering that backups lived in a disposable
  container layer was `docker cp` of all ten snapshots to the host — before any
  edit, rebuild, or `compose up`. The very next command would have destroyed
  them.
- Generalise: when an audit finds that the recovery material is fragile, moving
  it to safety outranks fixing the cause. The fix can wait a minute; the
  evidence cannot.

## 2026-07-26 — Archive tags make an irreversible branch delete reversible

- Before deleting absorbed branches local **and** remote, tag each tip as
  `archive/<branch>` with an annotated message recording why, and push the tags.
  The commits stay reachable and out of the branch list — full cleanup, zero
  loss, no reflog archaeology later.
- Scope such a request literally: "persistence-related branches" never includes
  `main` or `development`, even when an ancestry audit technically labels them
  "fully absorbed".

## 2026-07-24 — Decoupled, refactorable UI utility shape

- Split any "capture + side-effect + feedback" feature into three layers so it
  ports to other apps unchanged:
  1. **Pure engine** with a single swap seam — here
     `CaptureAdapter = (el) => Promise<{blob, dataUrl}>` (native ↔ snapDOM ↔
     modern-screenshot in one function). No React, no app imports.
  2. **Headless hook** — a status machine (`idle→working→done/error→idle`) that
     drives feedback and exposes a generic `onResult(kind, ok)` callback.
  3. **Presentational component** — icon + behavior arrive as props.
- Keep the reusable primitives **notification-agnostic**: the hook takes
  `onResult`; the app-level UI (not the primitive) wires the toast. This kept
  `media-capture`/`use-media-clipboard` toast-free while `MediaAssetFrame` owns
  `sonner`.

## 2026-07-24 — Testing UI in Claude-in-Chrome (computer-use)

- **`browser_batch` `wait` does NOT yield to the page's rAF loop.** Multiple
  clicks in one batch all read pre-batch state → animated/compounding actions
  collapse to a single step. Fixes: one click per batch (state settles between
  tool calls), or **interleave a screenshot/zoom** between clicks (a capture
  forces a paint → the frame loop advances → clicks compound).
- **The extension `scroll` gesture emits no DOM `wheel` events**, and there is
  no middle-click primitive. You cannot drive wheel-zoom or middle-click via
  computer-use. Verify them by exercising the **shared code path** through
  buttons, or dispatch a synthetic `WheelEvent` in JS (note: that's not
  "as-user").
- **Don't read the clipboard via JS to verify a copy** — `navigator.clipboard.
  readText()/read()` triggers a permission prompt that **blocks/freezes the
  renderer**. Verify via the success morph (resolve ⇒ ✓) instead of reading back.
- A heavy DOM operation (e.g. snapDOM on a huge SVG) can freeze the renderer and
  make screenshots time out for tens of seconds. Expect it; don't hammer — wait
  and retry once.

## 2026-07-24 — Guard against sweeping secrets into commits

- `git add -A` / `git commit -a` will pull in any untracked sensitive file the
  ignore rules miss (env backups, dumps, keys). Prefer **explicit path adds**,
  and gitignore backup patterns (`.env.backup*`) proactively — not just the
  canonical `.env*.local`. If caught while still **unpushed**, it's a local-only
  fix (`git rm --cached` + amend/recommit); once pushed, treat as exposed.

## 2026-07-24 — Multi-modal research fan-out

- For "find the SOTA solution" questions, dispatch one agent per research
  modality (web-search / Context7 docs / GitHub code-search) in parallel; each
  returns N solutions. Three-way convergence is strong signal; divergence flags
  where to hedge (here: pick snapDOM but keep the adapter seam so
  modern-screenshot is a one-line swap).

## 2026-10-05 — Promoted to global kb (pointers; entries above stay as written)

- "Module not found in a container" (2026-10-05): promoted to [[reference/docker-desktop-dev-stack-gotchas-build-context-bind-mounts-proxies]] § triage order.
- "Never stash in a tree you did not fully read" (2026-10-05), "Rescue before you repair" and "Archive tags…" (2026-07-26): promoted to [[reference/patterns/working-tree-rewrite-hazards-stash-tracked-symlinks-and-recovery]].
- Promoted to [[reference/patterns/verification-lessons-run-the-thing-identity-assertions-parity-specs]]:
  - "An old test suite is the parity spec" and the fiber/callback-ref lesson (2026-10-05);
  - "Baked-in tested", identity assertions and "Test doubles…" (2026-07-26);
  - "A critique's detector tail is mostly noise" (2026-10-01).
- "A blank page with zero console errors is a duplicate-React smell" (2026-10-04): promoted to [[reference/patterns/duplicate-react-instances-blank-page-and-cdn-element-mismatch]].
- "PowerShell `@(@(a,b))` flattens" (2026-10-03): promoted to [[reference/patterns/tool-input-escape-corruption-and-scripted-bulk-edit-hazards]].
- "Verify CSS against computed styles" (2026-10-03): promoted to [[reference/tailwind-v4-token-mechanics]] § "Cascade addendum 2026-10-05".
- "`edit_note` append against a wrong identifier creates, not errors" (2026-10-01): promoted to [[instruction/instruction-update-node]].
- "Whole-array state sync needs a revision" and "Never key adopt-new-data off a status transition" (2026-07-26): promoted to [[reference/patterns/whole-array-sync-needs-a-revision-not-a-size-check]].
- "Testing UI in Claude-in-Chrome" (2026-07-24): promoted to [[reference/tools/web-app-browser-automation-gotchas-agent-driven]].
- "Decoupled, refactorable UI utility shape" (2026-07-24): promoted to [[reference/tools/browser-image-clipboard-write-cross-browser]] § "Shape for reuse".
- Not promoted, because kb already covers them:
  - "Sub-agent gate that actually enforces" (2026-10-04): kb `critical-agent-protocols/monitor-every-subagent`.
  - "Multi-modal research fan-out" (2026-07-24): already the kb-evolve skill pattern.
- Not promoted, because they are project-specific:
  - "Where is the design system" (2026-10-04);
  - "God components…" (2026-10-01), which is covered by kb [[concept/composable-compound-components]].
- Not promoted, by user rule: "Guard against sweeping secrets into commits" (2026-07-24).

## 2026-10-05 — insights from UI pass 2

- Lane agents ignore mid-flight messages until their next tool call. A ban (e.g. on Playwright) must be in the spawn prompt, not sent afterwards.
- A lead review of lane diffs found 4 real defects that the lane gates passed: phone Switcher loss, focus loss on a `disabled` button during a transition, a misaligned rail meta, and the revisionless beacon. Read the diff yourself before reporting done.
- Before closing or hiding any app tab, check what its unload handlers write. In this app, hiding a tab writes the whole documents array.

## 2026-10-13 — insights

- **Outage response order:**
  1. Triage in under a minute.
  2. Open the incident note.
  3. Restore on the critical path yourself.
  4. In parallel, dispatch read-only RCA and permanent-fix agents, with "no restarts" in their briefs.

  The user rated this RES-5.
- **Never forward agent timestamps unverified.** The RCA agent caught a −1 h error in the main timeline. Check the host clock (`[DateTime]::Now` vs `UtcNow`) before writing any timeline.
- **Container restart policies are not engine resilience.** `unless-stopped` only helps once the engine is back. Engine death needs an external watchdog.
- **Background teammates may go idle without delivering.** Tell every agent to `SendMessage` its report to "main". Poll with bounded `sleep`, and on silence stop the agent and finish the work inline.
- **Curation brief rule:** state "never move, copy or delete" explicitly. Name a disjoint partition, pre-place unique anchors for shared tables (ledger and hub), and require idempotence so a re-run after a cancel is safe.
- **Revert before re-run:** after cancelling a fan-out, audit what it did (`list_directory` plus `recent_activity`) before relaunching. Moved notes kept their permalinks, so they could be moved back cleanly.
