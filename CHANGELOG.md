# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Render directory trees in Markdown with expandable folders and source view (`feat/directory-tree-markdown`)
  - 177 · [b17feee](https://github.com/zautke/react-mdveditor/commit/b17feee4425c264a8b263d718737ce3cb97d2feb) feat(markdown): render directory-tree code fences as collapsible trees

## [1.1.0] - 2026-11-16

### Changed
- **Document Type Plugin contract v2.** A document type is now one plugin file plus four
  registration lines; the host no longer names any kind. New required fields `chipCode`
  and `group`; optional `canUseCanvas`, `ingest` (thunk form) and `normalize`;
  `tabIconColor` removed. `RendererProps` gains `onTitleChange`. Registry: `FALLBACK_KIND`,
  `getByFileName` (longest suffix, so `Article.url.html` opens as a URL document),
  `findIngestor`, warnings on duplicate kinds, priority ties and overlapping extensions.
- The host component moved to `src/app/DocumentWorkspace.tsx`.
- Specification: `docs/document-type-plugin-api.md` v2.0.0 replaces the earlier
  document-type guides. It was reviewed until three independent reviewers each rated a
  first-attempt success at 90 % or more, and PlantUML, CSV and a CodeMirror 6 canvas were
  built from it alone and rendered live.
- The compose project name is fixed (`name: mdeditor`), so a run from a worktree no longer
  starts a second project against the live database.

### Fixed
- **Document text was corrupted on save (INC-2026-11-10).** The db-sidecar decoded request
  bodies chunk by chunk, so a multi-byte character split across two chunks became U+FFFD.
  Bodies are decoded once.
- **Edits could be lost or reverted between tabs and page loads.** The persistence client
  now tracks which documents a tab changed and merges per document: an unedited stale copy
  never overwrites a newer one, a document edited in two places is kept twice (the second
  as "(local copy)"), and a closed document stays closed. Each tab buffers under its own
  key, so a tab closed mid-save keeps its last edit and another open tab completes the
  save. A merge arriving while you type no longer replaces the text typed since the last
  save. Overlapping saves from one tab no longer conflict with each other.
- The db-sidecar refuses document writes from a client that predates this storage protocol
  (HTTP 426), so an old open tab cannot replace the document list.
- The production frontend (port 5200) could not save a document list above 1 MB.
- In-page links (`#section`) inside HTML and URL previews loaded the whole app into the
  preview frame.
- `mde file.excalidraw` was rejected; the file picker ignored registered extensions such
  as `.dot` and `.gv`.
- Detection false positives: JSON or HTML that mentions a React import, prose with inline
  code, and Markdown beginning with words such as "Timeline" are no longer taken for
  React or Mermaid.

### Known issue
- "Download file": under automated input Chrome reports the confirmed save dialog as a
  cancel and no file is written. Whether a hand-driven save is affected is not established.
  A failed write after a file was chosen is now reported in the console and falls back to
  a browser download.
<!-- 1.0.1.0 to 1.0.4.0: folded in from the former changeset.md -->

## [1.0.4.0] - 2026-10-28

- Record the live new-document Markdown regression and canonical React exercise on development 1.0.3.0.
- Preserve screenshot evidence, render-time upper bounds, baseline error attribution, and cleanup proof.
- Refresh continuity after integrating PRs #3–#5; no runtime behavior changes in this documentation release.

## [1.0.3.0] - 2026-10-28

- Render Tailwind utilities in Shared and Isolated React previews and guard iframe resize loops.
- Batch module installs with pnpm on a named Docker volume.
- Preserve Markdown routing when new documents contain fenced React examples; detect conditional Tailwind classes.
- Add routing regressions, canonical exercise fixtures, window-identity guards, and release policies from PR #5.

## [1.0.2.0] - 2026-10-28

- Support import-only React-preview packages and reject malformed module URLs without stopping the listener.
- Enlarge the editor edge control's hit area and fix sidecar-only health checks and browser-action exit codes.
- Add release protocol, browser tooling, and historical run evidence from PR #4.
- Publish sidecars on the configured network interface, following the current all-interface binding rule.

## [1.0.1.0] - 2026-10-28

- Preserve recovered demos, design audit, and project documents from PR #3.
- Correct the palette demo's D65 color conversion and handle bare fragment links safely.
- Remove the stale worktree gitlink and ignore generated agent directories.

## Historical unversioned changes - 2026-08-16

### Changed
- **Repository consolidation.** `main` and `development` had diverged into two
  non-overlapping lanes and neither contained the other. Both are now converged;
  every other branch and worktree has been removed. Full audit in
  `BRANCH_WORKTREE_ARCHAEOLOGY_2026-08-16.md`.
- Tab system de-duplicated. `src/components/ui/tabs/` is gone; the single
  implementation is the `@braisenly/ui` workspace package at
  `design-system/ui/src/components/tab-system/`.
- `pnpm typecheck` now runs `tsc -b`. It previously ran `tsc --noEmit` against a
  solution config with `"files": []`, which checks nothing and always exits 0.

### Added (consolidation)
- `apps/tabbar-harness` — Next.js + Playwright isolation harness for the tab system.
- Adagio sqlite sidecar supervision, Windows dev launcher, schema migration and
  health-probe scripts.
- `open_in_mde` CLI, macOS Finder Quick Action, and a FinderSync extension.
- Excalidraw document type.
- Media zoom viewport with drag/pan, and copy image / base64 / source controls.
- `pnpm test` — persistence and sidecar suites (49 tests).
- `on-deck/` — patch bundles for branch work that could not be merged, indexed
  in `on-deck/INDEX.md`.
- `archive/2026-08-16/*` tags on origin covering every deleted ref.

### Added
- React preview documents can import published npm packages. Bare specifiers are
  resolved from esm.sh in both shared and isolated mode; previously any import
  outside `react` was refused with a blocking diagnostic.

### Fixed
- A `documents` PUT whose value was not an array returned 200 and wrote nothing,
  so a client with a malformed body believed its work had been saved. It is now
  a 400 `invalid_payload`, with a regression test.
- `vite.config.ts` env precedence — real process env now wins over the `.env`
  file baked into the dev image, which had been pointing the `/api/db` proxy at
  the container's own loopback.
- `createDocFromText` omitted the required `persistedToFileSystem` field.
- Type errors in `vite.config.ts`, `JsonPreview.tsx`, and `MdxCodeblock.tsx`
  that the no-op typecheck script had been hiding.

## [1.0.0] - 2025-11-11

### Added
- Initial release of standalone markdown editor
- EditorWithProview component with split-pane editor/preview
- MarkdownRenderer with Tailwind styling (Mexican theme)
- MDRendererTW alternative Tailwind renderer
- MarkdownRenderer_orig with inline styles
- GitHub Flavored Markdown support
- Syntax highlighting for code blocks
- Real-time live preview
- Support for tables, task lists, and more
- Complete TypeScript support
- Vite build configuration
- ESLint configuration
- Comprehensive documentation

### Features
- **Live Preview**: Real-time rendering as you type
- **Multiple Themes**: Choose from different styling options
- **Syntax Highlighting**: Prism-based code highlighting
- **GFM Support**: Tables, task lists, strikethrough, auto-linking
- **Customizable**: Easy to customize styles and plugins
- **TypeScript**: Full type safety throughout

### Technical
- React 18.3.1
- Vite 6.0.1
- Tailwind CSS 4.1.11
- react-markdown 10.1.0
- react-syntax-highlighter 15.6.1
- TypeScript 5.6.2

[1.0.0]: https://github.com/yourusername/mdeditor/releases/tag/v1.0.0
