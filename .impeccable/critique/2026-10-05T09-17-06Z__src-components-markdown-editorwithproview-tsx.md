---
target: mdeditor primary editor UI
total_score: 23
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:C:\\Users\\me\\dev\\mdeditor\\src\\components\\markdown\\EditorWithProview.tsx"
target_fingerprint: "sha256:ae0c63b61491a11264e35e78c397d5789e29e39a00370271303c32de05e39249"
target_path: "C:\\Users\\me\\dev\\mdeditor\\src\\components\\markdown\\EditorWithProview.tsx"
timestamp: 2026-10-05T09-17-06Z
slug: src-components-markdown-editorwithproview-tsx
---
Method: dual-agent (A: `/root/impeccable_assessment_a` · B: `/root/impeccable_assessment_b`)

## Design Health Score

| # | Heuristic | Score | Key issue |
|---|---|---:|---|
| 1 | Visibility of system status | 2 | No visible save or shared-persistence confirmation |
| 2 | Match with real world | 3 | Familiar editor terms; “Sheets,” “Rail,” and type codes need learning |
| 3 | User control and freedom | 3 | Reorder, close, expand, orientation toggle, file drop, and `Ctrl+K` are available |
| 4 | Consistency and standards | 3 | Patterns cohere; compact icon-only toolbar is harder to scan |
| 5 | Error prevention | 2 | Conflict and persistence status are not visible |
| 6 | Recognition rather than recall | 2 | At 32 open documents, titles truncate and some names repeat |
| 7 | Flexibility and efficiency | 3 | Keyboard switcher, drag reorder, file drop, and tab orientation help experienced users |
| 8 | Aesthetic and minimalist design | 2 | Calm document surface; dense tab strip |
| 9 | Error recognition and recovery | 2 | Persistence errors and recovery guidance were not visible |
| 10 | Help and documentation | 1 | No visible contextual help |
| **Total** | | **23/40** | **Acceptable; significant usability improvements remain** |

## Design Specificity Verdict

The interaction model belongs to this product: multi-document tabs, type chips, editor/preview, and one-action diagram export. The visual language still reads as a generic Markdown editor, and its signature tab system becomes crowded in a large workspace.

The live app is mounted from `src/components/markdown/EditorWithProview.tsx`; `src/App.tsx` is an unused demo. At 1280×956, the live page showed 32 persisted documents and seven visible tabs. The source editor was collapsed behind a narrow chevron.

The command-line detector returned zero findings for the mounted source. The browser overlay found 75 anti-patterns: 32 undersized text, 19 low-contrast text, 11 long line length, 7 cramped padding, 4 overflow clipping, 1 hairline border with wide shadow, and 1 em-dash overuse. The low-contrast and border findings hit a hidden zero-size editor pane; the em-dash label was malformed, and the overflow target was uncertain. Those findings need human judgment; the editor affordance, dense tabs, and tiny labels align with the visual review.

The overlay was injected and inspected in a temporary browser tab, then removed during cleanup. No overlay remains visible.

## Overall Impression

The editor gets users to rendered content quickly and supports useful exports. The captured state hides the source editor and gives no visible confidence that shared documents saved. Large workspaces amplify weak tab labeling and small controls.

## What's Working

- Existing documents and rendered output appear without setup.
- Tabs expose document types; diagrams have copy-image, base64, source, and zoom actions.
- The editor textbox and controls expose accessible names; tab semantics are present.

## Priority Issues

1. **P1 — Editing affordance is easy to miss.** The source pane was collapsed behind a slim chevron. New users may not find where to begin. Make the edit action visibly labeled and keep it prominent. Suggested command: `$impeccable onboard`.
2. **P1 — Persistence status is missing.** Saving and shared persistence are core product promises. Show saved, saving, and conflict/error states where users can see them. Suggested command: `$impeccable harden`.
3. **P2 — Large workspaces make tab selection costly.** Seven tabs were visible; titles truncated and repeated across a 32-document set. Make search/switcher discoverable and preserve more identifying text. Suggested command: `$impeccable layout`.
4. **P2 — Toolbar actions rely on icon recognition.** Upload, download, settings, and tab switching have accessible names but no persistent visible labels. Add concise visible labels or clearer tooltips. Suggested command: `$impeccable clarify`.
5. **P2 — No task help explains “Sheets,” “Rail,” or type chips.** First-timers must infer these concepts. Add brief contextual guidance at the point of use. Suggested command: `$impeccable onboard`.

## Persona Red Flags

- **Alex, power user:** 32 tabs and truncated labels slow document switching; `Ctrl+K` is visually subtle.
- **Jordan, first-timer:** May miss the collapsed editor chevron and may not understand “Sheets” or “Rail”; toolbar icons provide little visible guidance.
- **Sam, keyboard and screen-reader user:** Accessible names and tab semantics are a good base. The snapshot lacked a named preview landmark. Keyboard behavior, focus visibility, contrast, and reduced-motion behavior were not verified.

## Minor Observations

The populated workspace loaded from persisted state. This confirms rendering and hydration in this visit, not concurrent-edit safety. The accessibility snapshot exposed a named editor region but no named preview region. The browser overlay's zero-size-pane findings are likely false positives for the collapsed state.

## Questions to Consider

- **Workspace boundary:** Is one shared document set intended for everyone who can reach this instance? Options: one shared team workspace; separate workspaces per user or team.
- **First-run editor state:** Should new users land in an editable split view? Options: open the source pane by default; keep it collapsed with a prominent labeled expand button.
