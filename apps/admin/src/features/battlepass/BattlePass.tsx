import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { BattlePass as Season, BattlePassTier } from '@tap/shared';
import { api } from '@/shared/api/client';

/** epoch ms <-> yyyy-mm-dd for the date input. */
function toDateInput(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function BattlePass() {
  const q = useQuery<Season>({ queryKey: ['admin-battlepass'], queryFn: api.getBattlePass });
  const [season, setSeason] = useState<Season | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (q.data) setSeason(structuredClone(q.data));
  }, [q.data]);

  if (!season) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const patch = (p: Partial<Season>) => setSeason({ ...season, ...p });
  const setTier = (i: number, p: Partial<BattlePassTier>) =>
    setSeason({ ...season, tiers: season.tiers.map((t, j) => (j === i ? { ...t, ...p } : t)) });

  const addTier = () =>
    setSeason({
      ...season,
      tiers: [...season.tiers, { level: season.tiers.length + 1, free: 0, premium: 0 }],
    });
  const removeTier = (i: number) =>
    setSeason({
      ...season,
      tiers: season.tiers.filter((_, j) => j !== i).map((t, j) => ({ ...t, level: j + 1 })),
    });

  const save = async () => {
    setMsg(null);
    try {
      await api.saveBattlePass(season);
      setMsg('Saved ✓ — the season is live');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const num = (v: string) => Number(v) || 0;

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Battle Pass</h1>
        <p className="text-sm text-muted-foreground">
          Edit the live season. Bumping the Season ID resets every player's progress and claims.
        </p>
      </div>
      {msg && <div className="rounded-lg bg-secondary p-2 text-sm">{msg}</div>}

      <div className="grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 sm:grid-cols-4">
        <label className="text-sm">
          <span className="text-muted-foreground">Season ID</span>
          <input
            type="number"
            value={season.seasonId}
            onChange={(e) => patch({ seasonId: num(e.target.value) })}
            className="mt-1 w-full rounded-lg border bg-background px-2 py-1.5"
          />
        </label>
        <label className="col-span-2 text-sm">
          <span className="text-muted-foreground">Title</span>
          <input
            value={season.title}
            onChange={(e) => patch({ title: e.target.value })}
            className="mt-1 w-full rounded-lg border bg-background px-2 py-1.5"
          />
        </label>
        <label className="text-sm">
          <span className="text-muted-foreground">Ends</span>
          <input
            type="date"
            value={toDateInput(season.endsAt)}
            onChange={(e) => patch({ endsAt: new Date(e.target.value).getTime() })}
            className="mt-1 w-full rounded-lg border bg-background px-2 py-1.5"
          />
        </label>
        <label className="text-sm">
          <span className="text-muted-foreground">Coins / level</span>
          <input
            type="number"
            value={season.xpPerLevel}
            onChange={(e) => patch({ xpPerLevel: num(e.target.value) })}
            className="mt-1 w-full rounded-lg border bg-background px-2 py-1.5"
          />
        </label>
        <label className="text-sm">
          <span className="text-muted-foreground">Premium ⭐</span>
          <input
            type="number"
            value={season.premiumPriceStars}
            onChange={(e) => patch({ premiumPriceStars: num(e.target.value) })}
            className="mt-1 w-full rounded-lg border bg-background px-2 py-1.5"
          />
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="p-3 font-medium">Level</th>
              <th className="p-3 font-medium">Free reward</th>
              <th className="p-3 font-medium">Premium reward</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {season.tiers.map((t, i) => (
              <tr key={t.level} className="border-b last:border-0">
                <td className="p-3 font-semibold">{t.level}</td>
                <td className="p-3">
                  <input
                    type="number"
                    value={t.free}
                    onChange={(e) => setTier(i, { free: num(e.target.value) })}
                    className="w-32 rounded-lg border bg-background px-2 py-1"
                  />
                </td>
                <td className="p-3">
                  <input
                    type="number"
                    value={t.premium}
                    onChange={(e) => setTier(i, { premium: num(e.target.value) })}
                    className="w-32 rounded-lg border bg-background px-2 py-1"
                  />
                </td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => removeTier(i)}
                    className="rounded-lg px-2 py-1 text-xs text-destructive hover:bg-secondary"
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={addTier}
          className="rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-secondary"
        >
          + Add level
        </button>
        <button
          type="button"
          onClick={save}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Save season
        </button>
      </div>
    </div>
  );
}
