// React doctype exercise 1/3 — charts, dates, icons, reducer state.
// Pressure: recharts (ResizeObserver + SVG), date-fns + a date-fns SUBPATH
// import, lucide-react icons, clsx, generics, discriminated-union reducer,
// `satisfies`, `as const`, Tailwind utilities incl. responsive/hover variants.
import React, { useMemo, useReducer, useState } from 'react';
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { addDays, format, startOfWeek } from 'date-fns';
import { enUS } from 'date-fns/locale';
import clsx from 'clsx';
import { Activity, TrendingDown, TrendingUp, Filter } from 'lucide-react';

type Region = 'north' | 'south' | 'east' | 'west';
interface Sale { day: Date; region: Region; units: number; revenue: number }

const REGIONS = ['north', 'south', 'east', 'west'] as const satisfies readonly Region[];

function groupBy<T, K extends PropertyKey>(items: readonly T[], key: (item: T) => K): Record<K, T[]> {
  return items.reduce((acc, item) => {
    (acc[key(item)] ||= []).push(item);
    return acc;
  }, {} as Record<K, T[]>);
}

function seededSales(weekStart: Date): Sale[] {
  let seed = 7;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: 14 }, (_, d) =>
    REGIONS.map((region) => {
      const units = Math.round(20 + rand() * 80);
      return { day: addDays(weekStart, d), region, units, revenue: units * (35 + Math.round(rand() * 20)) };
    }),
  ).flat();
}

type State = { active: Set<Region>; metric: 'units' | 'revenue' };
type Action =
  | { type: 'toggle'; region: Region }
  | { type: 'metric'; metric: State['metric'] }
  | { type: 'reset' };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'toggle': {
      const active = new Set(state.active);
      if (active.has(action.region)) active.delete(action.region);
      else active.add(action.region);
      return { ...state, active: active.size ? active : state.active };
    }
    case 'metric':
      return { ...state, metric: action.metric };
    case 'reset':
      return { active: new Set(REGIONS), metric: 'units' };
  }
}

const COLORS: Record<Region, string> = { north: '#2563eb', south: '#16a34a', east: '#d97706', west: '#db2777' };

function Kpi({ label, value, delta }: { label: string; value: string; delta: number }) {
  const up = delta >= 0;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
      <div className={clsx('mt-1 flex items-center gap-1 text-sm', up ? 'text-emerald-600' : 'text-rose-600')}>
        {up ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
        {up ? '+' : ''}{delta.toFixed(1)}% vs last week
      </div>
    </div>
  );
}

export default function AnalyticsDashboard() {
  const weekStart = useMemo(() => startOfWeek(new Date(2026, 9, 12), { locale: enUS }), []);
  const sales = useMemo(() => seededSales(weekStart), [weekStart]);
  const [state, dispatch] = useReducer(reducer, { active: new Set(REGIONS), metric: 'units' });
  const [hovered, setHovered] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const grouped = groupBy(sales.filter((s) => state.active.has(s.region)), (s) => format(s.day, 'MMM d', { locale: enUS }));
    return Object.entries(grouped).map(([day, rows]) => ({
      day,
      ...Object.fromEntries(REGIONS.map((r) => [r, rows.filter((x) => x.region === r).reduce((n, x) => n + x[state.metric], 0)])),
    }));
  }, [sales, state]);

  const totals = useMemo(() => {
    const half = (from: number, to: number) => byDay.slice(from, to).reduce((n, row) =>
      n + REGIONS.reduce((m, r) => m + (state.active.has(r) ? Number((row as Record<string, unknown>)[r]) : 0), 0), 0);
    const thisWeek = half(7, 14);
    const lastWeek = half(0, 7);
    return { thisWeek, delta: lastWeek ? ((thisWeek - lastWeek) / lastWeek) * 100 : 0 };
  }, [byDay, state.active]);

  return (
    <div className="min-h-[640px] bg-slate-50 p-6 font-sans text-slate-800">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-blue-600 p-2 text-white"><Activity size={20} /></span>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Regional Sales</h1>
            <p className="text-sm text-slate-500">Weeks of {format(weekStart, 'PPP', { locale: enUS })}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Filter size={16} className="text-slate-400" />
          {(['units', 'revenue'] as const).map((m) => (
            <button
              key={m}
              onClick={() => dispatch({ type: 'metric', metric: m })}
              className={clsx('rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                state.metric === m ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100')}
            >
              {m}
            </button>
          ))}
          <button onClick={() => dispatch({ type: 'reset' })} className="rounded-md px-3 py-1.5 text-sm text-blue-600 hover:underline">reset</button>
        </div>
      </header>

      <section className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Kpi label={`This week (${state.metric})`} value={totals.thisWeek.toLocaleString('en-US')} delta={totals.delta} />
        <Kpi label="Active regions" value={`${state.active.size} / ${REGIONS.length}`} delta={0} />
        <Kpi label="Hovered day" value={hovered ?? '—'} delta={-2.5} />
      </section>

      <div className="mb-4 flex flex-wrap gap-2">
        {REGIONS.map((r) => (
          <button
            key={r}
            onClick={() => dispatch({ type: 'toggle', region: r })}
            className={clsx('rounded-full border px-3 py-1 text-xs font-semibold capitalize',
              state.active.has(r) ? 'border-transparent text-white' : 'border-slate-300 bg-white text-slate-400')}
            style={state.active.has(r) ? { backgroundColor: COLORS[r] } : undefined}
          >
            {r}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-72 rounded-xl border border-slate-200 bg-white p-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={byDay} onMouseMove={(e) => setHovered(e?.activeLabel ? String(e.activeLabel) : null)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              {REGIONS.filter((r) => state.active.has(r)).map((r) => (
                <Line key={r} type="monotone" dataKey={r} stroke={COLORS[r]} strokeWidth={2} dot={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="h-72 rounded-xl border border-slate-200 bg-white p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byDay.slice(7)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              {REGIONS.filter((r) => state.active.has(r)).map((r) => (
                <Bar key={r} dataKey={r} stackId="a" fill={COLORS[r]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
