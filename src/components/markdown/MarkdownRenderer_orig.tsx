import { lazy, Suspense, useId, type ComponentPropsWithoutRef } from 'react'
import ReactMarkdown from 'react-markdown'
import type { Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeRaw from 'rehype-raw'
import rehypeSlug from 'rehype-slug'
import rehypeMathjax from 'rehype-mathjax'
import { ViteMDXDCodeBlock } from './MdxCodeblock'
import { DirectoryTree } from './DirectoryTree'
import { looksLikeDirectoryTree, sanitizeMarkdown } from './directory-tree'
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

        if (
            match &&
            (match[1] === 'directory-tree' ||
                match[1] === 'file-tree' ||
                (['text', 'txt', 'plaintext'].includes(match[1]) && looksLikeDirectoryTree(codeContent)))
        ) {
            return <DirectoryTree source={codeContent} />
        }

        // Handle mermaid diagrams — lazy-loaded with Suspense
        if (match && match[1] === 'mermaid') {
            return (
                <Suspense fallback={
                    <div className="p-4 text-sm text-muted-foreground">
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
                {sanitizeMarkdown(children)}
            </code>
        )
    },
    img({ src, alt, ...props }) {
        return <MarkdownImage src={src} alt={alt} {...props} />
    },
    video({ node: _node, children, ...props }) {
        return <MarkdownVideo {...props}>{children}</MarkdownVideo>
    },
    // Headings, links, blockquotes and table cells are styled by the
    // `.markdown-content` type ramp in src/styles/index.css; only the
    // table needs a wrapper so wide tables scroll instead of overflowing.
    table({ node: _node, children, ...props }) {
        return (
            <div className="markdown-table-wrapper">
                <table {...props}>{children}</table>
            </div>
        )
    }
}

// ── Plugin arrays — also module-level to avoid re-allocation ────────

const remarkPlugins = [remarkGfm, remarkMath]
const rehypePlugins = [rehypeSlug, rehypeMathjax, rehypeRaw]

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
                {children}
            </ReactMarkdown>
        </div>
    )
}

export default MarkdownRenderer
