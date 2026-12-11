import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, Lock } from 'lucide-react';
import type { BattlePassState } from '@tap/shared';
import { api } from '@/shared/api/client';
import { formatNumber } from '@/shared/lib/format';
import { tg } from '@/shared/lib/telegram';
import { useGame } from '@/shared/store/game.store';
import { Loading } from '@/shared/ui/Loading';

function daysLeft(endsAt: number): string {
  const ms = endsAt - Date.now();
  if (ms <= 0) return 'Ended';
  const days = Math.ceil(ms / 86_400_000);
  return `${days} day${days === 1 ? '' : 's'} left`;
}

function TierCell({
  reward,
  claimed,
  unlocked,
  locked,
  premium,
  disabled,
  onClaim,
}: {
  reward: number;
  claimed: boolean;
  unlocked: boolean;
  locked?: boolean;
  premium?: boolean;
  disabled: boolean;
  onClaim: () => void;
}) {
  return (
    <div
      className={`flex-1 rounded-lg border p-2 text-center ${premium ? 'border-amber-500/40 bg-amber-500/5' : ''}`}
    >
      <div className="text-xs font-semibold tabular-nums">🪙 {formatNumber(reward)}</div>
      {claimed ? (
        <div className="mt-1 flex items-center justify-center gap-1 text-xs font-medium text-green-600">
          <Check className="h-3 w-3" /> Got it
        </div>
      ) : locked ? (
        <div className="mt-1 flex items-center justify-center gap-1 text-xs text-muted-foreground">
          <Lock className="h-3 w-3" /> Premium
        </div>
      ) : (
        <button
          type="button"
          disabled={!unlocked || disabled}
          onClick={onClaim}
          className="mt-1 w-full rounded-md bg-brand px-2 py-1 text-xs font-semibold text-white disabled:bg-secondary disabled:text-muted-foreground"
        >
          {unlocked ? 'Claim' : 'Locked'}
        </button>
      )}
    </div>
  );
}

export function BattlePassScreen({ onClose }: { onClose: () => void }) {
  const setGameState = useGame((s) => s.setState);
  const qc = useQueryClient();
  const bpQ = useQuery<BattlePassState>({ queryKey: ['battlepass'], queryFn: api.getBattlePass });
  const [msg, setMsg] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);

  const claim = useMutation({
    mutationFn: ({ level, track }: { level: number; track: 'free' | 'premium' }) =>
      api.claimBpTier(level, track),
    onSuccess: async (r) => {
      setMsg(`+${formatNumber(r.reward)} claimed!`);
      qc.setQueryData(['battlepass'], r.state);
      setGameState(await api.getState());
    },
    onError: (e) => setMsg((e as Error).message),
  });

  const buyPremium = async () => {
    setBuying(true);
    setMsg(null);
    try {
      const { link } = await api.createInvoice('bp-premium');
      if (tg?.openInvoice) {
        tg.openInvoice(link, async (status) => {
          if (status === 'paid') {
            setMsg('✅ Premium unlocked!');
            await qc.invalidateQueries({ queryKey: ['battlepass'] });
          } else if (status === 'failed') {
            setMsg('Payment failed — try again.');
          }
          setBuying(false);
        });
      } else {
        setMsg('Open inside Telegram to pay with Stars.');
        setBuying(false);
      }
    } catch (e) {
      setMsg((e as Error).message);
      setBuying(false);
    }
  };

  const bp = bpQ.data;
  const pct = bp ? Math.min(100, Math.round((bp.xpIntoLevel / bp.xpPerLevel) * 100)) : 0;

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
        <h1 className="text-lg font-bold">Battle Pass</h1>
      </header>

      <div
        className="flex-1 space-y-3 overflow-y-auto p-4"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        {bpQ.isLoading && <Loading />}
        {msg && (
          <div className="rounded-lg bg-amber-500/10 p-2 text-center text-sm font-medium text-amber-600">
            {msg}
          </div>
        )}

        {bp && (
          <>
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-baseline justify-between gap-2">
                <div className="font-bold">{bp.title}</div>
                <div className="shrink-0 text-xs text-muted-foreground">{daysLeft(bp.endsAt)}</div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand text-sm font-bold text-white">
                  {bp.level}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {formatNumber(bp.xpIntoLevel)} / {formatNumber(bp.xpPerLevel)} to next level
                  </div>
                </div>
              </div>
            </div>

            {!bp.premium && (
              <button
                type="button"
                onClick={buyPremium}
                disabled={buying}
                className="w-full rounded-xl bg-brand p-4 text-left text-white shadow-md transition active:scale-[0.99] disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">🎟️</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">Unlock Premium</div>
                    <div className="text-xs opacity-90">Bigger rewards on every level</div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-bold">
                    ⭐ {bp.premiumPriceStars}
                  </span>
                </div>
              </button>
            )}

            <div className="flex gap-2 px-2 pt-1 text-xs font-semibold text-muted-foreground">
              <span className="w-8 shrink-0" />
              <span className="flex-1 text-center">Free</span>
              <span className="flex-1 text-center">Premium 🎟️</span>
            </div>

            {bp.tiers.map((t) => (
              <div key={t.level} className="flex items-center gap-2 rounded-xl border bg-card p-2">
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold ${
                    t.unlocked ? 'bg-brand text-white' : 'bg-secondary text-muted-foreground'
                  }`}
                >
                  {t.level}
                </span>
                <TierCell
                  reward={t.free}
                  claimed={t.freeClaimed}
                  unlocked={t.unlocked}
                  disabled={claim.isPending}
                  onClaim={() => claim.mutate({ level: t.level, track: 'free' })}
                />
                <TierCell
                  reward={t.premium}
                  claimed={t.premiumClaimed}
                  unlocked={t.unlocked && bp.premium}
                  locked={!bp.premium}
                  premium
                  disabled={claim.isPending}
                  onClaim={() => claim.mutate({ level: t.level, track: 'premium' })}
                />
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
