import { lazy, Suspense, useId, type ComponentPropsWithoutRef } from 'react'
import ReactMarkdown from 'react-markdown'
import type { Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeRaw from 'rehype-raw'
import rehypeSlug from 'rehype-slug'
import rehypeMathjax from 'rehype-mathjax'
import { ViteMDXDCodeBlock } from './MdxCodeblock'
import { DirectoryTree, looksLikeDirectoryTree } from './DirectoryTree'
import { MediaAssetFrame } from './media/MediaAssetFrame'
import { cn } from '@/lib/utils'

// Lazy-load MermaidDiagram — the mermaid library is ~2.3 MB and only needed
// when a ```mermaid code fence is actually encountered.
const LazyMermaidDiagram = lazy(() => import('./MermaidDiagram'))

function MarkdownImage({ src, alt, ...props }: ComponentPropsWithoutRef<'img'>) {
    const assetId = useId()

    if (!src) return null

    return (
        <MediaAssetFrame
            assetId={`markdown-image-${assetId}`}
            label={alt?.trim() ? `Expanded image: ${alt}` : 'Expanded image'}
            contentClassName="p-0"
            modalClassName="bg-background/95"
            sourceText={src}
            sourceLabel="Copy image URL"
            renderContent={({ zoomed }) => (
                <img
                    src={src}
                    alt={alt}
                    {...props}
                    className={cn(
                        "block h-auto max-w-full object-contain",
                        zoomed
                            ? "max-h-[calc(90vh-2rem)] max-w-[calc(90vw-2rem)] rounded-xl"
                            : "max-w-full rounded-xl"
                    )}
                />
            )}
        />
    )
}

function MarkdownVideo(props: ComponentPropsWithoutRef<'video'>) {
    const assetId = useId()
    const { children, className, title, controls, ...rest } = props
    const videoSrc = typeof rest.src === 'string' ? rest.src : undefined

    return (
        <MediaAssetFrame
            assetId={`markdown-video-${assetId}`}
            label={title?.trim() ? `Expanded video: ${title}` : 'Expanded video'}
            contentClassName="p-0"
            modalClassName="bg-background/95"
            sourceText={videoSrc}
            sourceLabel="Copy video URL"
            renderContent={({ zoomed }) => (
                <video
                    controls={controls ?? true}
                    className={cn(
                        "block max-w-full rounded-xl bg-black/80",
                        className,
                        zoomed
                            ? "max-h-[calc(90vh-2rem)] max-w-[calc(90vw-2rem)] object-contain"
                            : "max-w-full"
                    )}
                    {...rest}
                >
                    {children}
                </video>
            )}
        />
    )
}

// ── Module-level components config ──────────────────────────────────
// Defined at module scope so ReactMarkdown receives the same object reference
// on every render.  This prevents the remark/rehype pipeline from being
// rebuilt on every keystroke (ReactMarkdown treats a new `components` object
// as a signal to re-initialize).

const markdownComponents: Components = {
    code({ className, children, node: _node, ...props }) {
        const match = /language-([\w-]+)/.exec(className || '')
        const codeContent = String(children).replace(/\n$/, '')

        // Reusable directory-tree block: explicit `directory-tree` language,
        // or auto-detected from box-drawing glyphs in plain `text` fences
        // (chat exports frequently lose the fence language on ASCII trees).
        if (
            match &&
            (match[1] === 'directory-tree' ||
                match[1] === 'file-tree' ||
                ((match[1] === 'text' || match[1] === 'txt' || match[1] === 'plaintext') &&
                    looksLikeDirectoryTree(codeContent)))
        ) {
            return <DirectoryTree source={codeContent} />
        }

        // Handle mermaid diagrams — lazy-loaded with Suspense
        if (match && match[1] === 'mermaid') {
            return (
                <Suspense fallback={
                    <div style={{ padding: '1rem', color: '#888', fontStyle: 'italic' }}>
                        Loading diagram…
                    </div>
                }>
                    <LazyMermaidDiagram chart={codeContent} />
                </Suspense>
            )
        }

        return match ? (
            <ViteMDXDCodeBlock
                language={match[1]}
                codeContent={codeContent}
            />
        ) : (
            <code className={className} {...props}>
                {children}
            </code>
        )
    },
    img({ src, alt, ...props }) {
        return <MarkdownImage src={src} alt={alt} {...props} />
    },
    video({ node: _node, children, ...props }) {
        return <MarkdownVideo {...props}>{children}</MarkdownVideo>
    },
    table({ children, ...props }) {
        return (
            <div style={{ overflowX: 'auto', margin: '1rem 0' }}>
                <table
                    style={{
                        borderCollapse: 'collapse',
                        width: '100%',
                        border: '1px solid #e0e0e0'
                    }}
                    {...props}
                >
                    {children}
                </table>
            </div>
        )
    },
    th({ children, ...props }) {
        return (
            <th
                style={{
                    border: '1px solid #e0e0e0',
                    padding: '0.5rem',
                    backgroundColor: '#f5f5f5',
                    textAlign: 'left'
                }}
                {...props}
            >
                {children}
            </th>
        )
    },
    td({ children, ...props }) {
        return (
            <td
                style={{
                    border: '1px solid #e0e0e0',
                    padding: '0.5rem'
                }}
                {...props}
            >
                {children}
            </td>
        )
    },
    blockquote({ children, ...props }) {
        return (
            <blockquote
                style={{
                    borderLeft: '4px solid #007acc',
                    paddingLeft: '1rem',
                    margin: '1rem 0',
                    fontStyle: 'italic',
                    backgroundColor: '#f8f9fa'
                }}
                {...props}
            >
                {children}
            </blockquote>
        )
    },
    h1({ children, ...props }) {
        return (
            <h1
                style={{
                    borderBottom: '2px solid #e0e0e0',
                    paddingBottom: '0.3rem',
                    margin: '2rem 0 1rem 0'
                }}
                {...props}
            >
                {children}
            </h1>
        )
    },
    h2({ children, ...props }) {
        return (
            <h2
                style={{
                    borderBottom: '1px solid #e0e0e0',
                    paddingBottom: '0.2rem',
                    margin: '1.5rem 0 0.8rem 0'
                }}
                {...props}
            >
                {children}
            </h2>
        )
    },
    a({ children, href, ...props }) {
        return (
            <a
                href={href}
                style={{
                    color: '#007acc',
                    textDecoration: 'none'
                }}
                onMouseEnter={(e) => e.currentTarget.style.textDecoration = 'underline'}
                onMouseLeave={(e) => e.currentTarget.style.textDecoration = 'none'}
                {...props}
            >
                {children}
            </a>
        )
    }
}

// ── Plugin arrays — also module-level to avoid re-allocation ────────

const remarkPlugins = [remarkGfm, remarkMath]
const rehypePlugins = [rehypeSlug, rehypeMathjax, rehypeRaw]

/**
 * Repair fences corrupted by invisible Unicode. Chat-app exporters (observed:
 * Gemini web, 2026-10-26) splice U+200B zero-width spaces *between* the
 * backticks of fenced code blocks — `` `\u200B`\u200B` `` — which remark
 * cannot tokenize as a fence. The whole block then degrades into inline-code
 * soup (this destroyed a 60-line ASCII directory tree in the wild).
 *
 * We strip invisible chars only from lines that contain a fence-like backtick
 * run, leaving legitimate prose untouched.
 */
const INVISIBLE_RE = /[\u200B\u200C\u200D\uFEFF]/g
function sanitizeMarkdown(markdown: string): string {
    return markdown
        .split('\n')
        .map(line => (/`{2,}/.test(line) || /^\s*```/.test(line.replace(INVISIBLE_RE, '')) ? line.replace(INVISIBLE_RE, '') : line))
        .join('\n')
}

// ── Component ───────────────────────────────────────────────────────

interface MarkdownRendererProps {
    children: string
    className?: string
}

function MarkdownRenderer({ children, className = '' }: MarkdownRendererProps) {
    return (
        <div className={`markdown-content ${className}`}>
            <ReactMarkdown
                remarkPlugins={remarkPlugins}
                rehypePlugins={rehypePlugins}
                components={markdownComponents}
            >
                {sanitizeMarkdown(children)}
            </ReactMarkdown>
        </div>
    )
}

export default MarkdownRenderer
