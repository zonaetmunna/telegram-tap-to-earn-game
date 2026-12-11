import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, LogOut } from 'lucide-react';
import { CLAN_CREATE_COST, type ClanDetail, type ClanSummary } from '@tap/shared';
import { api } from '@/shared/api/client';
import { formatNumber } from '@/shared/lib/format';
import { useGame } from '@/shared/store/game.store';
import { Button } from '@/shared/ui/Button';
import { Loading } from '@/shared/ui/Loading';

function medal(rank: number): string {
  return rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
}

export function ClansScreen({ onClose }: { onClose: () => void }) {
  const setGameState = useGame((s) => s.setState);
  const qc = useQueryClient();
  const mineQ = useQuery<ClanDetail | null>({ queryKey: ['clan', 'mine'], queryFn: api.myClan });
  const boardQ = useQuery<ClanSummary[]>({
    queryKey: ['clan', 'board'],
    queryFn: api.clanLeaderboard,
  });
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['clan'] });
    setGameState(await api.getState());
  };

  const create = useMutation({
    mutationFn: () => api.createClan(name, '🛡️'),
    onSuccess: () => {
      setName('');
      void refresh();
    },
    onError: (e) => setMsg((e as Error).message),
  });
  const join = useMutation({
    mutationFn: (id: string) => api.joinClan(id),
    onSuccess: () => void refresh(),
    onError: (e) => setMsg((e as Error).message),
  });
  const leave = useMutation({ mutationFn: () => api.leaveClan(), onSuccess: () => void refresh() });

  const mine = mineQ.data;
  const busy = create.isPending || join.isPending || leave.isPending;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background animate-in fade-in slide-in-from-bottom-4 duration-300">
      <header
        className="flex items-center gap-2 border-b px-3 py-2"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-lg hover:bg-secondary"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-bold">Squads</h1>
      </header>

      <div
        className="flex-1 space-y-3 overflow-y-auto p-4"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        {msg && (
          <div className="rounded-lg bg-destructive/10 p-2 text-center text-sm text-destructive">
            {msg}
          </div>
        )}

        {mineQ.isLoading ? (
          <Loading />
        ) : mine ? (
          <>
            <div className="rounded-xl border bg-card p-4 text-center">
              <div className="text-4xl">{mine.emoji}</div>
              <div className="mt-1 text-lg font-bold">{mine.name}</div>
              <div className="text-sm text-muted-foreground">
                Rank {medal(mine.rank)} · {mine.memberCount} members
              </div>
              <div className="mt-1 flex items-center justify-center gap-1 font-bold tabular-nums">
                🪙 {formatNumber(mine.totalEarned)}
              </div>
              <button
                type="button"
                onClick={() => leave.mutate()}
                disabled={busy}
                className="mx-auto mt-3 flex items-center gap-1 rounded-lg bg-secondary px-3 py-2 text-sm font-medium disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" /> Leave squad
              </button>
            </div>
            <h2 className="text-sm font-semibold text-muted-foreground">Members</h2>
            {mine.members.map((m) => (
              <div
                key={m.telegramId}
                className="flex items-center gap-3 rounded-xl border bg-card p-3"
              >
                <div className="min-w-0 flex-1 truncate font-medium">{m.name}</div>
                <div className="shrink-0 text-sm tabular-nums text-muted-foreground">
                  🪙 {formatNumber(m.totalEarned)}
                </div>
              </div>
            ))}
          </>
        ) : (
          <>
            <div className="space-y-2 rounded-xl border bg-card p-4">
              <div className="font-semibold">Create a squad</div>
              <div className="text-xs text-muted-foreground">
                Costs 🪙 {formatNumber(CLAN_CREATE_COST)}
              </div>
              <div className="flex gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Squad name"
                  className="min-w-0 flex-1 rounded-lg border bg-secondary px-3 py-2 text-sm"
                />
                <Button
                  onClick={() => create.mutate()}
                  disabled={name.trim().length < 3 || busy}
                  className="shrink-0"
                >
                  Create
                </Button>
              </div>
            </div>

            <h2 className="text-sm font-semibold text-muted-foreground">Top squads</h2>
            {boardQ.isLoading && <Loading />}
            {!boardQ.isLoading && (boardQ.data ?? []).length === 0 && (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                No squads yet — be the first!
              </p>
            )}
            {(boardQ.data ?? []).map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-xl border bg-card p-3">
                <div className="w-8 text-center font-bold">{medal(c.rank)}</div>
                <div className="text-2xl">{c.emoji}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{c.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.memberCount} members · 🪙 {formatNumber(c.totalEarned)}
                  </div>
                </div>
                <Button onClick={() => join.mutate(c.id)} disabled={busy} className="shrink-0 px-3">
                  Join
                </Button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
