import assert from 'node:assert/strict'
import test from 'node:test'

import { parseMdeOpenBody } from './vite-plugin-mde-server.ts'

test('mde-open accepts file content and keeps the caller path as metadata', () => {
  const body = JSON.stringify({
    files: [
      { filePath: 'C:\\Users\\me\\docs\\Article.url.html', content: '<p>hi</p>' },
      { filePath: '/home/me/notes.md', content: '' },
    ],
  })
  const { files, errors } = parseMdeOpenBody(body)
  assert.deepEqual(errors, [])
  assert.deepEqual(files, [
    { title: 'Article.url', content: '<p>hi</p>', filePath: 'C:\\Users\\me\\docs\\Article.url.html' },
    { title: 'notes', content: '', filePath: '/home/me/notes.md' },
  ])
})

test('mde-open reports malformed entries instead of reading from disk', () => {
  const { files, errors } = parseMdeOpenBody(JSON.stringify({
    files: [{ filePath: 'a.md' }, { content: 'x' }, null, 'a.md', { filePath: '', content: 'x' }],
    filePaths: ['/etc/hostname'],
  }))
  assert.deepEqual(files, [])
  assert.equal(errors.length, 5)
})

test('mde-open ignores the legacy filePaths-only body and rejects invalid JSON', () => {
  assert.deepEqual(parseMdeOpenBody(JSON.stringify({ filePaths: ['/etc/hostname'] })), { files: [], errors: [] })
  assert.throws(() => parseMdeOpenBody('{nope'), SyntaxError)
})
