import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Users } from 'lucide-react';
import type { ReferralInfo } from '@tap/shared';
import { Loading } from '@/shared/ui/Loading';
import { formatNumber as fmt } from '@/shared/lib/format';
import { api } from '@/shared/api/client';
import { Button } from '@/shared/ui/Button';
import { ClansScreen } from '@/features/clan/ClansScreen';

export function FriendsScreen() {
  const q = useQuery<ReferralInfo>({ queryKey: ['referrals'], queryFn: api.getReferrals });
  const [copied, setCopied] = useState(false);
  const [clansOpen, setClansOpen] = useState(false);
  const link = q.data?.inviteLink ?? '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  const friends = q.data?.friends ?? [];

  return (
    <div className="flex flex-1 flex-col gap-3 p-4">
      <h1 className="text-lg font-bold">Friends</h1>

      <button
        type="button"
        onClick={() => setClansOpen(true)}
        className="flex items-center gap-3 rounded-xl border bg-card p-3 text-left"
      >
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-secondary text-2xl">
          🛡️
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Squads</div>
          <div className="text-xs text-muted-foreground">Team up & climb the squad leaderboard</div>
        </div>
        <span className="text-muted-foreground">›</span>
      </button>

      <div className="rounded-xl border bg-card p-4 text-center">
        <div className="text-4xl">🤝</div>
        <p className="mt-1 text-sm text-muted-foreground">
          Invite friends — you both earn a bonus.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <input
            readOnly
            value={link}
            className="min-w-0 flex-1 rounded-lg border bg-secondary px-3 py-2 text-xs"
          />
          <Button onClick={copy} className="flex shrink-0 items-center gap-1 rounded-lg px-3">
            <Copy className="h-4 w-4" />
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-muted-foreground">Your friends</h2>
        <span className="text-sm font-medium">{q.data?.count ?? 0}</span>
      </div>

      {q.isLoading ? (
        <Loading />
      ) : friends.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No friends yet — share your link!
        </p>
      ) : (
        friends.map((f) => (
          <div key={f.telegramId} className="flex items-center gap-3 rounded-xl border bg-card p-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary">
              <Users className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 truncate font-medium">{f.name}</div>
            <div className="shrink-0 text-sm tabular-nums text-muted-foreground">
              🪙 {fmt(f.totalEarned)}
            </div>
          </div>
        ))
      )}

      {clansOpen && <ClansScreen onClose={() => setClansOpen(false)} />}
    </div>
  );
}
