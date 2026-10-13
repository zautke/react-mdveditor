/**
 * The React doctype exercise fixtures 01–03 are CLOSED FOR MODIFICATION.
 *
 * They are the canonical base sources that passed the full live exercise
 * r2026-10-13-react-doctype-exercise (kb: projects/mdeditor/
 * mdeditor-automation-run-ledger-append-only; standard: projects/mdeditor/
 * protocols/react-doctype-exercise-canonical-standard). Extend the exercise
 * with new fixtures (04+); never edit these. Only the user may change them.
 *
 * Hashes are over the text with CRLF normalized to LF, so they match on
 * Windows (adagio) and macOS (largo) checkouts alike.
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const CANONICAL = {
  '01-analytics-dashboard.tsx': { sha256: '0ce75b585f586c623ec24648407a043ff2349ba39c6924ebeae65b7cc12bc858', chars: 7817 },
  '02-kanban-store.tsx': { sha256: '127358d18870d16dcbed2ad6b1367ebc83fbf2d70e88db3a6b0269c9834f157c', chars: 6474 },
  '03-form-markdown-tabs.tsx': { sha256: '5b5eb8d9e13a05b57043109625fb9c13d77e2fe879939ec089d106771725927d', chars: 7304 },
}

for (const [file, expected] of Object.entries(CANONICAL)) {
  test(`canonical fixture ${file} is unchanged`, () => {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    assert.equal(text.length, expected.chars, `${file} length changed — fixtures 01–03 are closed for modification; add a new fixture instead`)
    assert.equal(createHash('sha256').update(text).digest('hex'), expected.sha256, `${file} content changed — fixtures 01–03 are closed for modification; add a new fixture instead`)
  })
}
