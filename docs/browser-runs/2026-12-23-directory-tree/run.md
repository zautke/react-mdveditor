# Directory-tree live verification — 2026-12-23

- Host: adagio. Branch: `feat/directory-tree-markdown`; prior commit `b17feee`; tested staged tree `41b1cbf0ad96144539126fcb440029fee22ab7e7`.
- Frontend: rebuilt from the task worktree and healthy before use. Real Chrome, profile `me@lukezautke.com`, one dedicated test window.
- Static checks: `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` passed before the build stamp. The stamp changed only version metadata and release notes.
- Live input used a new Markdown document. The `directory-tree` fence rendered nested folders, file names, comments, and a long horizontally scrollable name ([tree](09-tree.png)); collapsing a child, collapsing its parent, and reopening the parent preserved the child state ([state](12-state-preserved.png)).
- Tab and Space expanded a folder ([keyboard](15-keyboard-expanded.png)); keyboard arrows scrolled the focused tree region to reveal the end of the long name ([scroll](17-keyboard-scroll.png)). Source view opened independently. Light and dark appearances were inspected ([light](22-light-tree.png)).
- `file-tree` and tree-shaped `text` fences rendered as trees; ordinary `text` stayed a code block, the declared negative case ([fence types](25-fence-types.png)).
- DevTools console was cleared, page reloaded, and a tree was exercised. No new errors appeared ([console](29-exercise-console.png)); React DevTools and extension informational messages were visible.
- Cleanup: closed only the test document and dedicated Chrome window. The document count returned from 55 to 54; active document, editor expansion and settings matched their initial values. Chrome restored the user's other tabs into another window; those tabs were left open. The original frontend checkout was restored and reported healthy; `/ping` returned 200.
- Full before/after screenshots remain on adagio at `C:\Users\me\dev\mdeditor\docs\artifacts\directory-tree-live-2026-12-23`; selected test-only screenshots accompany this report.
- Metrics: M001 is not applicable; this run did not exercise the React Component doctype.
- Review: two independent Astra-low reviewers recorded correctness and interface findings in the knowledge base. Parser corruption, line-ending, fence-state, nesting, detection, keyboard-scroll and collapse-state findings were addressed. Shared design-system ownership remains a separate unverified boundary.
