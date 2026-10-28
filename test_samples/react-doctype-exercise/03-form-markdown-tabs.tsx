// React doctype exercise 3/3 — forms, schema resolver, headless tabs, markdown.
// Pressure: react-hook-form + zod through the SCOPED SUBPATH
// @hookform/resolvers/zod, @radix-ui/react-tabs (scoped, context-based),
// react-markdown + remark-gfm (ESM-only deps), react-syntax-highlighter with
// a deep style SUBPATH, createContext/useContext, forwardRef, useId, a
// generic custom hook, Tailwind data-attribute variants.
import React, { createContext, forwardRef, useContext, useId, useMemo, useState } from 'react';
import { useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as Tabs from '@radix-ui/react-tabs';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const ReleaseSchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Use semver, e.g. 1.4.0'),
  title: z.string().min(4, 'Title needs at least 4 characters'),
  notes: z.string().min(10, 'Write at least 10 characters of notes'),
  breaking: z.boolean(),
});
type Release = z.infer<typeof ReleaseSchema>;

const ThemeContext = createContext<{ accent: string }>({ accent: 'violet' });

function useHistory<T>(limit = 5) {
  const [items, setItems] = useState<T[]>([]);
  return { items, push: (item: T) => setItems((xs) => [item, ...xs].slice(0, limit)) };
}

const Field = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }>(
  ({ label, error, ...props }, ref) => {
    const id = useId();
    return (
      <div className="space-y-1">
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">{label}</label>
        <input id={id} ref={ref} {...props}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none aria-[invalid=true]:border-rose-500"
          aria-invalid={Boolean(error)} />
        {error && <p className="text-xs text-rose-600">{error}</p>}
      </div>
    );
  },
);
Field.displayName = 'Field';

const SAMPLE = `## What's new

- Module sidecar resolves **verbatim** subpaths
- Tailwind utilities in previews

| Mode | Styling |
|---|---|
| Shared | scoped utilities |
| Isolated | browser build |

\`\`\`ts
const ok: boolean = true;
\`\`\``;

function Preview({ markdown }: { markdown: string }) {
  const { accent } = useContext(ThemeContext);
  return (
    <article className="prose-sm max-w-none space-y-3 text-slate-800">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }) => <h2 className={`text-lg font-bold text-${accent}-700`}>{children}</h2>,
          table: ({ children }) => <table className="w-full border-collapse text-sm">{children}</table>,
          th: ({ children }) => <th className="border-b border-slate-300 px-2 py-1 text-left">{children}</th>,
          td: ({ children }) => <td className="border-b border-slate-100 px-2 py-1">{children}</td>,
          code: ({ className, children }) => {
            const lang = /language-(\w+)/.exec(className ?? '')?.[1];
            return lang
              ? <SyntaxHighlighter language={lang} style={vscDarkPlus} PreTag="div" customStyle={{ borderRadius: 8, margin: 0 }}>{String(children).replace(/\n$/, '')}</SyntaxHighlighter>
              : <code className="rounded bg-slate-100 px-1 text-pink-600">{children}</code>;
          },
        }}
      >
        {markdown}
      </ReactMarkdown>
    </article>
  );
}

export default function ReleaseComposer() {
  const history = useHistory<Release>();
  const { register, handleSubmit, control, formState: { errors, isSubmitSuccessful } } = useForm<Release>({
    resolver: zodResolver(ReleaseSchema),
    defaultValues: { version: '1.4.0', title: 'Preview upgrades', notes: SAMPLE, breaking: false },
  });
  const notes = useWatch({ control, name: 'notes' });
  const onSubmit: SubmitHandler<Release> = (release) => history.push(release);
  const theme = useMemo(() => ({ accent: 'violet' }), []);

  return (
    <ThemeContext.Provider value={theme}>
      <div className="min-h-[600px] bg-white p-6">
        <h1 className="mb-4 text-xl font-bold text-slate-900">Release Composer</h1>
        <Tabs.Root defaultValue="edit" className="rounded-xl border border-slate-200">
          <Tabs.List aria-label="Release composer" className="flex border-b border-slate-200 bg-slate-50">
            {(['edit', 'preview', 'history'] as const).map((tab) => (
              <Tabs.Trigger key={tab} value={tab}
                className="px-4 py-2 text-sm font-medium capitalize text-slate-500 data-[state=active]:border-b-2 data-[state=active]:border-violet-600 data-[state=active]:text-violet-700">
                {tab}{tab === 'history' ? ` (${history.items.length})` : ''}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <Tabs.Content value="edit" className="p-4">
            <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-2 gap-4">
              <Field label="Version" {...register('version')} error={errors.version?.message} />
              <Field label="Title" {...register('title')} error={errors.title?.message} />
              <div className="col-span-2 space-y-1">
                <label className="block text-sm font-medium text-slate-700" htmlFor="notes">Notes (markdown)</label>
                <textarea id="notes" rows={8} {...register('notes')}
                  className="w-full rounded-md border border-slate-300 p-2 font-mono text-xs focus:border-violet-500 focus:outline-none" />
                {errors.notes && <p className="text-xs text-rose-600">{errors.notes.message}</p>}
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" {...register('breaking')} className="h-4 w-4 accent-violet-600" /> Breaking change
              </label>
              <div className="flex items-center justify-end gap-3">
                {isSubmitSuccessful && <span className="text-sm text-emerald-600">Saved to history</span>}
                <button type="submit" className="rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500">Save release</button>
              </div>
            </form>
          </Tabs.Content>
          <Tabs.Content value="preview" className="p-4"><Preview markdown={notes} /></Tabs.Content>
          <Tabs.Content value="history" className="p-4">
            {history.items.length === 0
              ? <p className="text-sm text-slate-500">No releases saved yet.</p>
              : <ul className="space-y-2">{history.items.map((r, i) => (
                  <li key={i} className="flex justify-between rounded-md bg-slate-50 px-3 py-2 text-sm">
                    <span><b>v{r.version}</b> — {r.title}</span>
                    {r.breaking && <span className="rounded bg-rose-100 px-2 text-xs font-semibold text-rose-700">breaking</span>}
                  </li>))}
                </ul>}
          </Tabs.Content>
        </Tabs.Root>
      </div>
    </ThemeContext.Provider>
  );
}
