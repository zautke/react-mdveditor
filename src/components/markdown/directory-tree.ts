export interface TreeNode {
  id: string
  name: string
  comment: string | null
  isDir: boolean
  children: TreeNode[]
}

const branchPattern = /^(\s*(?:│\s*)*)(├──|└──)\s*(.+)$/
const invisibleCharacters = /\u200B|\u200C|\u200D|\uFEFF/g

export function parseDirectoryTree(source: string): TreeNode[] {
  const roots: TreeNode[] = []
  const stack: { node: TreeNode; depth: number }[] = []
  let id = 0

  const push = (node: TreeNode, depth: number) => {
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop()
    if (stack.length) stack[stack.length - 1].node.children.push(node)
    else roots.push(node)
    stack.push({ node, depth })
  }

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (!raw.trim()) continue

    const match = branchPattern.exec(raw)
    const prefix = match?.[1].replace(/│/g, ' ').replace(/\t/g, '    ')
    const indent = raw.match(/^\s*/)?.[0].replace(/\t/g, '    ') ?? ''
    const depth = match
      ? Math.round(prefix!.length / 4) + 1
      : Math.round(indent.length / 2)
    const label = (match?.[3] ?? raw.trim()).trimEnd()
    const commentMatch = /^(.*?)\s{2,}(#|\/)\s*(.*)$/.exec(label)
    const name = (commentMatch?.[1] ?? label).trimEnd()
    const isDir = name.endsWith('/')

    push({
      id: `dt-${id++}`,
      name: isDir ? name.slice(0, -1) : name,
      comment: commentMatch?.[3] ?? null,
      isDir,
      children: [],
    }, depth)
  }

  const markDirectories = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (node.children.length) node.isDir = true
      markDirectories(node.children)
    }
  }
  markDirectories(roots)
  return roots
}

export function looksLikeDirectoryTree(source: string): boolean {
  const lines = source.trim().split(/\r?\n/).filter(line => line.trim())
  if (lines.length < 2) return false
  const branchLines = lines.filter(line => branchPattern.test(line)).length
  return branchLines >= Math.max(1, Math.floor(lines.length / 2))
}

export function sanitizeMarkdown(markdown: string): string {
  let fence: { marker: string; length: number; repaired: boolean } | null = null
  return markdown
    .split('\n')
    .map(line => {
      const match = /^( {0,3})(`(?:(?:\u200B|\u200C|\u200D|\uFEFF)*`){2,}|~{3,})([^\r]*)(\r?)$/.exec(line)
      if (!match) return line
      const marker = match[2].replace(invisibleCharacters, '')
      if (fence) {
        if (marker !== match[2] && !fence.repaired) return line
        if (marker[0] !== fence.marker || marker.length < fence.length || match[3].trim()) return line
        fence = null
      } else {
        if (marker[0] === '`' && match[3].includes('`')) return line
        fence = { marker: marker[0], length: marker.length, repaired: marker !== match[2] }
      }
      return match[1] + marker + match[3] + match[4]
    })
    .join('\n')
}
