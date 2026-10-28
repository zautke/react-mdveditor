# Run r2026-10-12-preview-tailwind

Ledger: kb `projects/mdeditor/mdeditor-automation-run-ledger-append-only`, entry of the same id.

- `01-shared-tailwind.png` — Shared mode renders the MessageBubble demo with Tailwind styling (was unstyled). PASS.
- `02-isolated-tailwind.png` — Isolated mode, `@tailwindcss/browser` from the module sidecar. PASS.
- `03-isolated-tables.png` — iframe auto-height resize loop found (100vh content + body padding); fixed by the `iframe-height.ts` guard and zero body padding in Tailwind mode.
- `04-after-fix-reload.png` — reload after the fix; the full re-verification ran in r2026-10-13-react-doctype-exercise.
