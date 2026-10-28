# React doctype exercise — canonical fixtures

**Status: NON-NEGOTIABLE STANDARD. Closed for modification, open for extension.**

`01-analytics-dashboard.tsx`, `02-kanban-store.tsx` and `03-form-markdown-tabs.tsx` are the canonical
base sources of the React Component doctype full exercise. They passed the live run
`r2026-10-13-react-doctype-exercise` (cold module cache, click/type only, Shared + Isolated, zero
console errors before each next fixture and after cleanup). That run is the reference standard for
quality and procedure; future React doctype exercises are drawn from it.

- **Closed:** these three files are frozen byte-for-byte (`canonical-fixtures.test.mjs` checks their
  SHA-256 in `pnpm test:preview`). Only the user may change them.
- **Open:** extend by adding fixtures `04-*.tsx` and later, each declaring its pressure points,
  expected render, interaction script and acceptance, and by adding stages or assertions to the
  exercise. Never weaken a gate or edit 01–03.

Procedure: [`docs/protocols/RELEASE_PROTOCOL.md`](../../docs/protocols/RELEASE_PROTOCOL.md) § React
doctype — full exercise. Standard note (kb): `projects/mdeditor/protocols/react-doctype-exercise-canonical-standard`.
Reference run ledger (kb): `projects/mdeditor/mdeditor-automation-run-ledger-append-only`.
