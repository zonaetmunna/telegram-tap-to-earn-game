import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { SPIN_PRIZES } from '@tap/shared';
import { api } from '@/shared/api/client';
import { formatNumber } from '@/shared/lib/format';
import { useGame } from '@/shared/store/game.store';

const SEG = 360 / SPIN_PRIZES.length;

/** conic-gradient with alternating amber shades, one wedge per prize. */
const WHEEL_BG = `conic-gradient(${SPIN_PRIZES.map(
  (_, i) => `${i % 2 ? '#f59e0b' : '#fbbf24'} ${i * SEG}deg ${(i + 1) * SEG}deg`,
).join(',')})`;

export function SpinScreen({ onClose }: { onClose: () => void }) {
  const setState = useGame((s) => s.setState);
  const canSpin = useGame((s) => s.canSpin);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const doSpin = async () => {
    if (!canSpin || spinning) return;
    setSpinning(true);
    setResult(null);
    try {
      const { index, state } = await api.spin();
      const prize = SPIN_PRIZES[index];
      // Land the winning wedge's center under the top pointer, after 6 turns.
      const target = 360 * 6 - (index * SEG + SEG / 2);
      setRotation((prev) => Math.ceil(prev / 360) * 360 + target);
      window.setTimeout(() => {
        setState(state);
        setResult(
          prize.kind === 'energy' ? '⚡ Full energy!' : `+${formatNumber(prize.amount)} coins!`,
        );
        setSpinning(false);
      }, 4200);
    } catch (e) {
      setResult((e as Error).message);
      setSpinning(false);
    }
  };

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
        <h1 className="text-lg font-bold">Lucky Spin</h1>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-8 p-6">
        <div className="relative h-72 w-72">
          {/* pointer */}
          <div className="absolute left-1/2 top-[-10px] z-10 -translate-x-1/2 text-3xl drop-shadow">
            🔻
          </div>
          {/* wheel */}
          <div
            className="grid h-full w-full place-items-center rounded-full border-4 border-amber-500 shadow-xl ease-out"
            style={{
              background: WHEEL_BG,
              transform: `rotate(${rotation}deg)`,
              transition: 'transform 4s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {SPIN_PRIZES.map((p, i) => (
              <span
                key={p.label}
                className="absolute text-sm font-extrabold text-white drop-shadow"
                style={{
                  transform: `rotate(${i * SEG + SEG / 2}deg) translateY(-108px)`,
                  transformOrigin: 'center',
                }}
              >
                {p.label}
              </span>
            ))}
            {/* hub */}
            <div className="z-10 grid h-14 w-14 place-items-center rounded-full border-4 border-white bg-amber-600 text-xl shadow-inner">
              🎯
            </div>
          </div>
        </div>

        <div className="h-6 text-center text-lg font-bold text-brand">{result}</div>

        <button
          type="button"
          onClick={doSpin}
          disabled={!canSpin || spinning}
          className="w-full max-w-xs rounded-2xl bg-brand py-4 text-lg font-bold text-white shadow-lg transition active:scale-95 disabled:opacity-50"
        >
          {spinning ? 'Spinning…' : canSpin ? 'SPIN' : 'Come back tomorrow'}
        </button>
        <p className="text-center text-xs text-muted-foreground">One free spin every day.</p>
      </div>
    </div>
  );
}
