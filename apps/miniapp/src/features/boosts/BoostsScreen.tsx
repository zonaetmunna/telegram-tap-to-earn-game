import { useState } from 'react';
import { BatteryCharging, MousePointerClick, Tractor, Zap, type LucideIcon } from 'lucide-react';
import type { UpgradeKey } from '@tap/shared';
import { formatNumber as fmt } from '@/shared/lib/format';
import { useGame } from '@/shared/store/game.store';
import { Button } from '@/shared/ui/Button';

const META: Record<UpgradeKey, { name: string; icon: LucideIcon; desc: (v: number) => string }> = {
  multitap: { name: 'Multitap', icon: MousePointerClick, desc: (v) => `+${v} / tap` },
  energyLimit: { name: 'Energy Limit', icon: Zap, desc: (v) => `${v} max energy` },
  recharge: { name: 'Recharge Speed', icon: BatteryCharging, desc: (v) => `${v} / sec regen` },
  autoFarm: { name: 'Auto-Farm', icon: Tractor, desc: (v) => `${v} / sec offline` },
};

export function BoostsScreen() {
  const balance = useGame((s) => s.balance);
  const upgrades = useGame((s) => s.upgrades);
  const buy = useGame((s) => s.buy);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const onBuy = async (key: UpgradeKey) => {
    setBusy(key);
    setErr(null);
    const r = await buy(key);
    if (!r.ok) setErr(r.error ?? 'Purchase failed');
    setBusy(null);
  };

  return (
    <div className="flex flex-1 flex-col gap-3 p-4">
      <h1 className="text-lg font-bold">Boosts</h1>

      {err && (
        <div className="rounded-lg bg-destructive/10 p-2 text-center text-sm text-destructive">
          {err}
        </div>
      )}

      {upgrades.map((u) => {
        const m = META[u.key];
        const Icon = m.icon;
        const affordable = u.nextCost !== null && balance >= u.nextCost;
        return (
          <div key={u.key} className="flex items-center gap-3 rounded-xl border bg-card p-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-secondary text-amber-500">
              <Icon className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {m.name} <span className="text-xs text-muted-foreground">Lv {u.level}</span>
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {u.maxed ? 'Maxed out' : `${m.desc(u.value)} → ${m.desc(u.nextValue ?? u.value)}`}
              </div>
            </div>
            <Button
              disabled={u.maxed || !affordable || busy === u.key}
              onClick={() => onBuy(u.key)}
              className="min-w-[86px] shrink-0 rounded-lg px-3"
            >
              {u.maxed ? 'Max' : `🪙 ${fmt(u.nextCost ?? 0)}`}
            </Button>
          </div>
        );
      })}
    </div>
  );
}
