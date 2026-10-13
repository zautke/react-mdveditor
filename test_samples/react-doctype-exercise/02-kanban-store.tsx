// React doctype exercise 2/3 — external store, immer, animation, validation.
// Pressure: zustand + the zustand/middleware/immer SUBPATH (hooks from a
// package — needs ONE React instance), immer, framer-motion
// (AnimatePresence/layout), nanoid, zod runtime validation, a TS `enum`,
// interfaces, generics, Tailwind grid + transitions.
import React, { useState } from 'react';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { produce } from 'immer';
import { AnimatePresence, motion } from 'framer-motion';
import { nanoid } from 'nanoid';
import { z } from 'zod';

enum Column {
  Todo = 'todo',
  Doing = 'doing',
  Done = 'done',
}

const TaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(3, 'Title needs at least 3 characters').max(60),
  column: z.nativeEnum(Column),
  points: z.number().int().min(1).max(13),
});
type Task = z.infer<typeof TaskSchema>;

interface BoardState {
  tasks: Task[];
  add: (title: string, points: number) => string | null;
  move: (id: string, direction: 1 | -1) => void;
  remove: (id: string) => void;
}

const ORDER = [Column.Todo, Column.Doing, Column.Done] as const;

const useBoard = create<BoardState>()(
  immer((set) => ({
    tasks: [
      { id: nanoid(), title: 'Wire module sidecar', column: Column.Done, points: 5 },
      { id: nanoid(), title: 'Tailwind in preview', column: Column.Doing, points: 3 },
      { id: nanoid(), title: 'Stress-test React doctype', column: Column.Todo, points: 8 },
    ],
    add: (title, points) => {
      const parsed = TaskSchema.safeParse({ id: nanoid(), title, column: Column.Todo, points });
      if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Invalid task';
      set((s) => { s.tasks.push(parsed.data); });
      return null;
    },
    move: (id, direction) => set((s) => {
      const task = s.tasks.find((t) => t.id === id);
      if (!task) return;
      const next = ORDER[ORDER.indexOf(task.column) + direction];
      if (next) task.column = next;
    }),
    remove: (id) => set((s) => { s.tasks = s.tasks.filter((t) => t.id !== id); }),
  })),
);

function sumBy<T>(items: readonly T[], pick: (item: T) => number): number {
  return items.reduce((n, item) => n + pick(item), 0);
}

const LABELS: Record<Column, { title: string; tone: string }> = {
  [Column.Todo]: { title: 'To do', tone: 'bg-slate-100 text-slate-700' },
  [Column.Doing]: { title: 'In progress', tone: 'bg-amber-100 text-amber-800' },
  [Column.Done]: { title: 'Done', tone: 'bg-emerald-100 text-emerald-800' },
};

function Card({ task }: { task: Task }) {
  const move = useBoard((s) => s.move);
  const remove = useBoard((s) => s.remove);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="group rounded-lg border border-slate-200 bg-white p-3 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-slate-800">{task.title}</span>
        <span className="rounded bg-indigo-50 px-1.5 text-xs font-semibold text-indigo-700">{task.points}</span>
      </div>
      <div className="mt-2 flex gap-1 opacity-70 transition-opacity group-hover:opacity-100">
        <button aria-label={`Move ${task.title} left`} onClick={() => move(task.id, -1)} className="rounded px-2 text-xs hover:bg-slate-100">◀</button>
        <button aria-label={`Move ${task.title} right`} onClick={() => move(task.id, 1)} className="rounded px-2 text-xs hover:bg-slate-100">▶</button>
        <button aria-label={`Delete ${task.title}`} onClick={() => remove(task.id)} className="ml-auto rounded px-2 text-xs text-rose-600 hover:bg-rose-50">✕</button>
      </div>
    </motion.li>
  );
}

export default function KanbanBoard() {
  const tasks = useBoard((s) => s.tasks);
  const add = useBoard((s) => s.add);
  const [draft, setDraft] = useState({ title: '', points: 3 });
  const [error, setError] = useState<string | null>(null);

  // immer used directly as well as through the zustand middleware
  const bumpPoints = () => setDraft((d) => produce(d, (x) => { x.points = Math.min(13, x.points + 2); }));

  return (
    <div className="min-h-[560px] bg-gradient-to-br from-indigo-50 to-white p-6">
      <header className="mb-5 flex items-end justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sprint Board</h1>
          <p className="text-sm text-slate-500">{tasks.length} tasks · {sumBy(tasks, (t) => t.points)} points</p>
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const message = add(draft.title, draft.points);
            setError(message);
            if (!message) setDraft({ title: '', points: 3 });
          }}
        >
          <input
            aria-label="New task title"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="New task…"
            className="w-48 rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button type="button" onClick={bumpPoints} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm">{draft.points} pts</button>
          <button type="submit" className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500">Add</button>
        </form>
      </header>
      {error && <p role="alert" className="mb-3 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      <div className="grid grid-cols-3 gap-4">
        {ORDER.map((column) => {
          const items = tasks.filter((t) => t.column === column);
          return (
            <section key={column} className="rounded-xl bg-white/60 p-3 ring-1 ring-slate-200">
              <h2 className={`mb-3 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${LABELS[column].tone}`}>
                {LABELS[column].title} · {sumBy(items, (t) => t.points)}
              </h2>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {items.map((task) => <Card key={task.id} task={task} />)}
                </AnimatePresence>
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
