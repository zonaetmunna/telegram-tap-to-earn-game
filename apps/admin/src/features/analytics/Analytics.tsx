import { useQuery } from '@tanstack/react-query';
import { api, type AnalyticsData, type Point } from '@/shared/api/client';

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums">{value}</div>
    </div>
  );
}

/** Single-series magnitude-over-time: one hue, baseline-anchored rounded bars,
 *  recessive axis labels, per-bar hover. No legend — the title names the series. */
function BarChart({ title, data, unit }: { title: string; data: Point[]; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="flex h-32 items-end gap-[2px]">
        {data.map((d) => (
          <div
            key={d.label}
            className="flex flex-1 items-end justify-center"
            title={`${d.label}: ${fmt(d.value)}${unit ? ` ${unit}` : ''}`}
          >
            <div
              className="w-full rounded-t-[3px] bg-amber-500 transition-[height]"
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 3 : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
        <span>{data[0]?.label}</span>
        <span>peak {fmt(max)}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  );
}

export function Analytics() {
  const q = useQuery<AnalyticsData>({ queryKey: ['analytics'], queryFn: api.analytics });
  const d = q.data;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Analytics</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Active today (DAU)" value={fmt(d?.activeToday ?? 0)} />
        <Kpi label="WAU (7d)" value={fmt(d?.wau ?? 0)} />
        <Kpi label="MAU (30d)" value={fmt(d?.mau ?? 0)} />
        <Kpi label="Payers" value={fmt(d?.payers ?? 0)} />
        <Kpi label="D1 retention" value={`${d?.d1Retention ?? 0}%`} />
        <Kpi label="D7 retention" value={`${d?.d7Retention ?? 0}%`} />
        <Kpi label="ARPU (⭐)" value={fmt(d?.arpu ?? 0)} />
        <Kpi label="ARPPU (⭐)" value={fmt(d?.arppu ?? 0)} />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <BarChart title="New users / day" data={d?.newUsers ?? []} />
        <BarChart title="Active users / day (DAU)" data={d?.dau ?? []} />
        <BarChart title="Revenue / day" data={d?.revenue ?? []} unit="⭐" />
      </div>

      <p className="text-xs text-muted-foreground">
        Last 14 days · UTC · hover a bar for its value.
      </p>
    </div>
  );
}
