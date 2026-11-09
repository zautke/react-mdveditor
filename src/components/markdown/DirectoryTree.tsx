import { useMemo, useState } from 'react'

/**
 * DirectoryTree — reusable renderer for `directory-tree` fenced code blocks.
 *
 *     ```directory-tree
 *     my-agent-plugin/
 *     ├── plugin.json        # manifest
 *     └── skills/
 *         └── pg-zero-downtime-migrator/
 *             └── SKILL.md
 *     ```
 *
 * Also auto-invoked by MarkdownRenderer_orig for `text`/unlabelled fences whose
 * content is predominantly tree-glyph lines, so pasted exports that lost their
 * fence language still render as a tree.
 */

interface TreeNode {
    id: string
    name: string
    comment: string | null
    isDir: boolean
    children: TreeNode[]
}

const BRANCH_RE = /^(\s*(?:│\s*)*)(├──|└──)\s*(.+)$/

function parseTree(source: string): TreeNode[] {
    const lines = source.replace(/\n$/, '').split('\n')
    const roots: TreeNode[] = []
    const stack: { node: TreeNode; depth: number }[] = []
    let idSeq = 0

    const push = (node: TreeNode, depth: number) => {
        while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop()
        if (stack.length === 0) roots.push(node)
        else stack[stack.length - 1].node.children.push(node)
        stack.push({ node, depth })
    }

    for (const raw of lines) {
        if (!raw.trim()) continue

        const m = BRANCH_RE.exec(raw)
        let depth: number
        let label: string

        if (m) {
            // Depth from the horizontal offset of the branch glyph:
            // each box-drawing level is conventionally 4 columns wide
            // ("│   " / "    " per level).
            const prefix = m[1].replace(/│/g, ' ').replace(/\t/g, '    ')
            depth = Math.round(prefix.length / 4) + 1
            label = m[3]
        } else if (roots.length === 0 && stack.length === 0) {
            depth = 0
            label = raw.trim()
        } else {
            // Plain-indented fallback (no glyphs): 2/4-space indent steps
            const indent = raw.match(/^\s*/)?.[0].replace(/\t/g, '    ') ?? ''
            depth = Math.min(1, roots.length) + Math.round(indent.length / 2)
            label = raw.trim()
            if (depth === 0 && roots.length) depth = 1
        }

        let name = label
        let comment: string | null = null
        const commentMatch = /^(.*?)\s{2,}(#|\/\/)\s*(.*)$/.exec(label)
        if (commentMatch) {
            name = commentMatch[1].replace(/\s+$/, '')
            comment = commentMatch[3]
        }

        const isDir = name.endsWith('/')
        push(
            {
                id: `dt-${idSeq++}`,
                name: isDir ? name.slice(0, -1) : name,
                comment,
                isDir,
                children: [],
            },
            depth,
        )
    }

    // A node with children is a folder even without trailing slash
    const markDirs = (ns: TreeNode[]) => {
        for (const n of ns) {
            if (n.children.length) n.isDir = true
            markDirs(n.children)
        }
    }
    markDirs(roots)
    return roots
}

/** Heuristic used by the markdown renderer: does this block look like a tree? */
export function looksLikeDirectoryTree(source: string): boolean {
    const lines = source
        .trim()
        .split('\n')
        .filter(l => l.trim())
    if (lines.length < 2) return false
    const glyphLines = lines.filter(l => /├──|└──/.test(l)).length
    return glyphLines >= Math.max(2, Math.floor(lines.length * 0.5))
}

function TreeRow({ node, depth }: { node: TreeNode; depth: number }) {
    const [open, setOpen] = useState(true)
    const hasKids = node.children.length > 0

    return (
        <li role="treeitem" aria-expanded={hasKids ? open : undefined} className="list-none">
            <div
                className="group flex items-baseline gap-1.5 rounded px-1 py-px leading-relaxed hover:bg-black/5 dark:hover:bg-white/10"
                style={{ paddingLeft: `${depth * 1.25}rem` }}
            >
                {hasKids ? (
                    <button
                        type="button"
                        aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
                        onClick={() => setOpen(o => !o)}
                        className="size-4 shrink-0 cursor-pointer place-items-center rounded text-[10px] text-foreground/50 hover:bg-black/10 hover:text-foreground dark:hover:bg-white/10 inline-grid"
                    >
                        <span
                            className="transition-transform"
                            style={{ transform: `rotate(${open ? 90 : 0}deg)` }}
                        >
                            ▶
                        </span>
                    </button>
                ) : (
                    <span className="inline-block size-4 shrink-0" aria-hidden="true" />
                )}
                <span aria-hidden="true" className="shrink-0 text-foreground/70">
                    {node.isDir ? '📁' : '📄'}
                </span>
                <span className={node.isDir ? 'font-semibold text-foreground' : 'text-foreground/90'}>
                    {node.name}
                    {node.isDir ? '/' : ''}
                </span>
                {node.comment && (
                    <span className="truncate pl-2 italic text-foreground/45"># {node.comment}</span>
                )}
            </div>
            {hasKids && open && (
                <ul
                    role="group"
                    className="m-0 p-0"
                    style={{
                        marginLeft: `${depth * 1.25 + 0.45}rem`,
                        borderLeft: '1px solid color-mix(in oklab, currentColor 18%, transparent)',
                    }}
                >
                    {node.children.map(c => (
                        <TreeRow key={c.id} node={c} depth={depth + 1} />
                    ))}
                </ul>
            )}
        </li>
    )
}

export function DirectoryTree({ source }: { source: string }) {
    const roots = useMemo(() => parseTree(source), [source])

    if (roots.length === 0) return null

    return (
        <figure
            className="directory-tree not-prose my-4 overflow-x-auto rounded-lg border border-foreground/15 bg-black/[0.03] px-4 py-3 font-mono text-[13px] dark:bg-white/[0.04]"
            data-directory-tree
        >
            <ul role="tree" aria-label="Directory structure" className="m-0 p-0">
                {roots.map(r => (
                    <TreeRow key={r.id} node={r} depth={0} />
                ))}
            </ul>
            <details className="mt-2 text-xs text-foreground/50">
                <summary className="cursor-pointer select-none">View source</summary>
                <pre className="mt-1 overflow-x-auto whitespace-pre">{source}</pre>
            </details>
        </figure>
    )
}

export default DirectoryTree
