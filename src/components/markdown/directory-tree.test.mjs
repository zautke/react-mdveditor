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
