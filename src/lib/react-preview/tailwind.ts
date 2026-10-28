/**
 * Tailwind for React-preview user code.
 *
 * Shared mode renders inside the app document, which already has Tailwind's
 * preflight but only the utilities the app itself uses. So the preview's own
 * class names are compiled on demand with Tailwind's `compile()` (the same
 * route @tailwindcss/browser and react-email take): the theme layer plus the
 * utilities, no preflight (per the Tailwind docs on disabling it). Both the
 * utilities and the theme variables are nested under the preview container,
 * so they can neither restyle app elements that share a class name nor
 * redefine the app's own `--color-*` values.
 *
 * Isolated mode is a full page in a sandboxed iframe and loads
 * `@tailwindcss/browser` instead (see ReactPreview `buildIframeDoc`).
 */

type Compiler = { build(candidates: string[]): string }

/** Attribute that marks a Shared-mode preview container; all preview CSS is scoped to it. */
export const PREVIEW_TAILWIND_ATTR = 'data-preview-tailwind'

const entry = (scope: string) =>
  [
    '@layer theme, utilities;',
    '@import "tailwindcss/theme.css" layer(theme);',
    `@layer utilities { ${scope} { @tailwind utilities; } }`,
  ].join('\n')

// Direct literals and the first helper literal, including full template strings.
const CLASS_STRING =
  /(?:className\s*=\s*\{?\s*|\b(?:cn|clsx|cva|twMerge|classNames)\(\s*)(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g
const CONDITIONAL_CLASS = /className\s*=\s*\{([^{}]*\?[^{}]*)\}|\b(?:cn|clsx|cva|twMerge|classNames)\(([^)]*)\)/g
const CLASS_LITERAL = /"([^"]*)"|'([^']*)'|`([^`]*)`/g
// ponytail: a curated list, not Tailwind's grammar. Bare words need a boundary
// (`block` but not `blockquote`); Bootstrap-style `mb-3` still matches, since it
// is valid Tailwind too. Extend when a real preview uses a missing family.
const UTILITY =
  /^(?:[a-z0-9-]+:)*-?(?:(?:flex|grid|block|inline|hidden|contents|relative|absolute|fixed|sticky|container|prose|border|rounded|shadow|ring|transition|underline|truncate|uppercase|lowercase|capitalize|italic|sr-only|grow|shrink)(?=$|-|\/)|(?:p|m)[xytrblse]?-|gap-|space-[xy]-|[wh]-|size-|(?:min|max)-[wh]-|text-|font-|leading-|tracking-|bg-|from-|to-|via-|opacity-|items-|justify-|self-|place-|content-|overflow-|z-|inset-|top-|left-|right-|bottom-|divide-|duration-|ease-|animate-|cursor-|select-|break-|whitespace-|object-|aspect-|order-|col-|row-|basis-)/

/** True when the code's class strings use Tailwind utilities. */
export function usesTailwind(code: string): boolean {
  const hasUtility = (classes: string) =>
    classes.replace(/\$\{[^}]*\}/g, ' ').split(/\s+/).some((token) => UTILITY.test(token))
  if ([...code.matchAll(CLASS_STRING)].some((m) => hasUtility(m[1] ?? m[2] ?? m[3] ?? ''))) return true
  return [...code.matchAll(CONDITIONAL_CLASS)].some((m) =>
    [...(m[1] ?? m[2] ?? '').matchAll(CLASS_LITERAL)]
      .some((literal) => hasUtility(literal[1] ?? literal[2] ?? literal[3] ?? '')),
  )
}

/** Every class name used by `root` and its descendants (incl. SVG). */
export function classCandidates(root: Element): string[] {
  const seen = new Set<string>()
  for (const el of [root, ...root.querySelectorAll('[class]')]) {
    for (const token of (el.getAttribute('class') ?? '').split(/\s+/)) if (token) seen.add(token)
  }
  return [...seen]
}

/**
 * Returns `build(candidates)` → CSS for exactly those utilities, nested under
 * `scope`, with the theme block moved from `:root, :host` onto `scope`. The
 * compiler is created once, on first use; a failed load is retried next time.
 */
export function createTailwindBuilder(loadThemeCss: () => Promise<string>, scope: string) {
  let compiler: Promise<Compiler> | null = null
  return async (candidates: string[]): Promise<string> => {
    compiler ??= import('tailwindcss')
      .then(({ compile }) =>
        compile(entry(scope), {
          base: '/',
          loadStylesheet: async (id, base) => {
            if (!id.endsWith('theme.css')) throw new Error(`React preview Tailwind does not support @import "${id}"`)
            return { path: id, base, content: await loadThemeCss() }
          },
        }),
      )
      .catch((err: unknown) => {
        compiler = null
        throw err
      })
    return (await compiler).build(candidates).replace(/:root,\s*:host/g, scope)
  }
}
