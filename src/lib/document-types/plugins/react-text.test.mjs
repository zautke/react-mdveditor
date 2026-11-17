import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { detect, register, _reset } from '../registry.ts'
import { isReactText } from './react-text.ts'

const fixture = readFileSync(new URL('../../../../test_samples/react-doctype-exercise/04-new-document-markdown.md', import.meta.url), 'utf8')
const markdown = { kind: 'markdown', priority: 0, detect: () => true, fileExtensions: [] }
const react = { kind: 'react', priority: 8, detect: isReactText, fileExtensions: [] }

test('new markdown document stays Markdown when pasted content has a fenced React example', () => {
  _reset()
  register(markdown)
  register(react)
  const newDoc = { kind: 'markdown', content: '# New Document' }
  const updatedDoc = { ...newDoc, content: fixture, kind: detect(fixture) }
  assert.equal(updatedDoc.kind, 'markdown')
  assert.equal(updatedDoc.content, fixture)
})

test('React component source still selects the React renderer', () => {
  assert.equal(isReactText("import React from 'react'\nexport default function App() { return <div /> }"), true)
})

test('a longer Markdown fence closer does not hide following React source', () => {
  const markdown = fixture.replace('\n```\n', '\n````\n')
  assert.equal(isReactText(markdown), false)
  assert.equal(isReactText(`${markdown}\nimport React from 'react'\n`), true)
})
