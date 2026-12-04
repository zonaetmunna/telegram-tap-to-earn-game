import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Leaderboard, LeaderboardScope } from '@tap/shared';
import { Loading } from '@/shared/ui/Loading';
import { formatNumber as fmt } from '@/shared/lib/format';
import { api } from '@/shared/api/client';

function medal(rank: number): string {
  return rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
}

const SCOPES: LeaderboardScope[] = ['global', 'weekly'];

export function LeaderboardScreen() {
  const [scope, setScope] = useState<LeaderboardScope>('global');
  const q = useQuery<Leaderboard>({
    queryKey: ['leaderboard', scope],
    queryFn: () => api.getLeaderboard(scope),
    // Scores move when the server settles taps, every couple of seconds.
    refetchInterval: 10_000,
  });

  const me = q.data?.me;
  const inTop = me ? (q.data?.top.some((e) => e.telegramId === me.telegramId) ?? false) : false;

  return (
    <div className="flex flex-1 flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Leaderboard</h1>
        <div className="flex rounded-lg bg-secondary p-0.5 text-sm">
          {SCOPES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={`rounded-md px-3 py-1 capitalize ${
                scope === s ? 'bg-background font-semibold' : 'text-muted-foreground'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="text-xs text-muted-foreground">
        {fmt(q.data?.total ?? 0)} players
        {me ? ` · you are #${fmt(me.rank)}` : ' · tap to get on the board'}
      </div>

      {q.isLoading && <Loading />}
      {q.data?.top.map((e) => {
        const isMe = me?.telegramId === e.telegramId;
        return (
          <div
            key={e.telegramId}
            className={`flex items-center gap-3 rounded-xl border p-3 ${
              isMe ? 'border-amber-500 bg-amber-500/5' : 'bg-card'
            }`}
          >
            <div className="w-8 text-center font-bold">{medal(e.rank)}</div>
            <div className="min-w-0 flex-1 truncate font-medium">{isMe ? 'You' : e.name}</div>
            <div className="shrink-0 text-sm tabular-nums text-muted-foreground">
              🪙 {fmt(e.totalEarned)}
            </div>
          </div>
        );
      })}

      {me && !inTop && (
        <div className="mt-1 flex items-center gap-3 rounded-xl border border-amber-500 bg-amber-500/10 p-3">
          <div className="w-8 text-center font-bold">#{fmt(me.rank)}</div>
          <div className="flex-1 font-medium">You</div>
          <div className="text-sm tabular-nums">🪙 {fmt(me.totalEarned)}</div>
        </div>
      )}
    </div>
  );
}
