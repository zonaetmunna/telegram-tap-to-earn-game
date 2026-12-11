import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, Wallet } from 'lucide-react';
import type { TokenState } from '@tap/shared';
import { api } from '@/shared/api/client';
import { formatNumber } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { Loading } from '@/shared/ui/Loading';

function shorten(a: string): string {
  return a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}

export function TokenScreen({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery<TokenState>({ queryKey: ['token'], queryFn: api.getToken });
  const [addr, setAddr] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [tx, setTx] = useState<string | null>(null);

  const connect = useMutation({
    mutationFn: () => api.connectWallet(addr.trim()),
    onSuccess: (s) => {
      qc.setQueryData(['token'], s);
      setAddr('');
      setMsg('Wallet connected ✓');
    },
    onError: (e) => setMsg((e as Error).message),
  });

  const claim = useMutation({
    mutationFn: () => api.claimTokens(),
    onSuccess: (r) => {
      qc.setQueryData(['token'], r.state);
      setTx(r.txHash);
      setMsg(`Claimed ${formatNumber(r.amount)} $TAP!`);
    },
    onError: (e) => setMsg((e as Error).message),
  });

  const t = q.data;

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
        <h1 className="text-lg font-bold">$TAP Wallet</h1>
      </header>

      <div
        className="flex-1 space-y-3 overflow-y-auto p-4"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <div className="rounded-lg bg-amber-500/10 p-2 text-center text-xs text-amber-600">
          Pre-launch preview — on-chain claims go live at the Token Generation Event.
        </div>

        {q.isLoading && <Loading />}
        {msg && (
          <div className="rounded-lg bg-secondary p-2 text-center text-sm font-medium">{msg}</div>
        )}

        {t && (
          <>
            <div className="rounded-2xl bg-brand p-5 text-center text-white shadow-md">
              <div className="text-sm opacity-90">Your $TAP balance</div>
              <div className="mt-1 text-4xl font-extrabold tabular-nums">
                💎 {formatNumber(t.claimed)}
              </div>
              <div className="mt-1 text-xs opacity-80">
                1 $TAP per {formatNumber(t.rate)} coins earned
              </div>
            </div>

            <div className="rounded-xl border bg-card p-4 text-center">
              <div className="text-sm text-muted-foreground">Ready to claim</div>
              <div className="text-2xl font-bold tabular-nums">
                {formatNumber(t.claimable)} $TAP
              </div>
            </div>

            {t.walletAddress ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-secondary text-amber-500">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">TON wallet</div>
                    <div className="truncate font-mono text-xs text-muted-foreground">
                      {shorten(t.walletAddress)}
                    </div>
                  </div>
                  <Check className="h-4 w-4 shrink-0 text-green-600" />
                </div>
                <button
                  type="button"
                  onClick={() => claim.mutate()}
                  disabled={t.claimable <= 0 || claim.isPending}
                  className="w-full rounded-2xl bg-brand py-4 text-lg font-bold text-white shadow-lg transition active:scale-95 disabled:opacity-50"
                >
                  {claim.isPending
                    ? 'Claiming…'
                    : t.claimable > 0
                      ? `Claim ${formatNumber(t.claimable)} $TAP`
                      : 'Nothing to claim yet'}
                </button>
                {tx && (
                  <div className="rounded-lg bg-secondary p-2 text-center text-xs">
                    Tx: <span className="font-mono">{shorten(tx)}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border bg-card p-4">
                <div className="font-semibold">Connect your TON wallet</div>
                <p className="text-xs text-muted-foreground">
                  Paste your TON address to link it. One-tap TON Connect login arrives at launch.
                </p>
                <input
                  value={addr}
                  onChange={(e) => setAddr(e.target.value)}
                  placeholder="EQ… or UQ…"
                  className="w-full rounded-lg border bg-secondary px-3 py-2 font-mono text-sm"
                />
                <Button
                  onClick={() => connect.mutate()}
                  disabled={addr.trim().length < 48 || connect.isPending}
                  className="w-full"
                >
                  Connect wallet
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
