import assert from 'node:assert/strict'
import test from 'node:test'

const directoryTree = await import('./directory-tree.ts').catch(() => null)

test('parses nested directory trees and comments', () => {
  assert.ok(directoryTree, 'directory-tree parser should be available')
  const [root] = directoryTree.parseDirectoryTree(
    'project/\n├── src/\n│   └── App.tsx\n└── README.md  # overview',
  )

  assert.equal(root.name, 'project')
  assert.equal(root.isDir, true)
  assert.deepEqual(root.children.map(node => node.name), ['src', 'README.md'])
  assert.equal(root.children[0].children[0].name, 'App.tsx')
  assert.equal(root.children[1].comment, 'overview')
})

test('recognizes a directory tree and repairs split fence markers only', () => {
  assert.ok(directoryTree, 'directory-tree parser should be available')
  assert.equal(directoryTree.looksLikeDirectoryTree('root/\n├── a\n└── b'), true)
  assert.equal(directoryTree.looksLikeDirectoryTree('plain\ntext\nwith lines'), false)

  const prose = 'Keep this\u200B character.'
  const brokenFence = '\u0060\u200B\u0060\u200B\u0060text\nfile\n\u0060\u200B\u0060\u200B\u0060'
  assert.equal(
    directoryTree.sanitizeMarkdown(`${prose}\n${brokenFence}`),
    prose + '\n```text\nfile\n```',
  )
})

test('preserves invisible characters outside broken fence markers', () => {
  const text = 'Inline ```sample\u200B text``` remains.\n````text\n```\u200B literal\n````'
  assert.equal(directoryTree.sanitizeMarkdown(text), text)
  assert.equal(directoryTree.sanitizeMarkdown('`\u200B``text\u200Binfo\nvalue\n`\u200B``'), '```text\u200Binfo\nvalue\n```')
  assert.equal(directoryTree.sanitizeMarkdown('`\u200B``text\r\nvalue\r\n`\u200B``\r\n'), '```text\r\nvalue\r\n```\r\n')
  assert.equal(directoryTree.sanitizeMarkdown('```text\n`\u200B``\n```'), '```text\n`\u200B``\n```')
  assert.equal(directoryTree.sanitizeMarkdown('```inline```\n`\u200B``text\nvalue\n`\u200B``'), '```inline```\n```text\nvalue\n```')
})

test('keeps unindented roots separate and detects only tree-shaped lines', () => {
  const roots = directoryTree.parseDirectoryTree('a/\n  x\nb/')
  assert.deepEqual(roots.map(node => node.name), ['a', 'b'])
  assert.deepEqual(roots[0].children.map(node => node.name), ['x'])
  assert.equal(directoryTree.looksLikeDirectoryTree('root/\n└── file'), true)
  assert.equal(directoryTree.looksLikeDirectoryTree('prose ├── x\nmore └── y'), false)
})
