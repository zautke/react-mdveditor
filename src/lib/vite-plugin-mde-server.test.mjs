import assert from 'node:assert/strict'
import test from 'node:test'

import { Readable } from 'node:stream'

import { externalDocumentId, parseMdeOpenBody, readRequestBody } from './vite-plugin-mde-server.ts'

test('mde-open accepts file content and keeps the caller path as metadata', () => {
  const body = JSON.stringify({
    files: [
      { filePath: 'C:\\Users\\me\\docs\\Article.url.html', content: '<p>hi</p>' },
      { filePath: '/home/me/notes.md', content: '' },
    ],
  })
  const { files, errors } = parseMdeOpenBody(body)
  assert.deepEqual(errors, [])
  assert.deepEqual(files.map(({ id: _id, ...rest }) => rest), [
    { title: 'Article.url', content: '<p>hi</p>', filePath: 'C:\\Users\\me\\docs\\Article.url.html' },
    { title: 'notes', content: '', filePath: '/home/me/notes.md' },
  ])
  assert.deepEqual(files.map(f => f.id), files.map(f => externalDocumentId(f.filePath)))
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

test('a multi-byte character split across request chunks is read intact', async () => {
  const text = '{"files":[{"filePath":"a.md","content":"A1\u2013A4 \u2014 \u2192 \u{1F600}"}]}'
  const bytes = Buffer.from(text, 'utf8')
  const at = bytes.indexOf(Buffer.from('\u2013', 'utf8'))
  for (const split of [at + 1, at + 2]) {
    const chunks = [bytes.subarray(0, split), bytes.subarray(split)]
    assert.equal(await readRequestBody(Readable.from(chunks)), text, `split at byte ${split}`)
  }
})

test('one file is one document id, however many times and from whichever tab it is delivered', () => {
  const body = JSON.stringify({ files: [{ filePath: '/home/me/a.excalidraw', content: 'x' }] })
  const first = parseMdeOpenBody(body).files[0].id
  assert.equal(parseMdeOpenBody(body).files[0].id, first, 'same path, same id')
  assert.match(first, /^doc-ext-[0-9a-f]{12}$/)
  assert.notEqual(externalDocumentId('/home/me/b.excalidraw'), first, 'different path, different id')
})
