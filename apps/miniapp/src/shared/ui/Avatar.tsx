import { useState } from 'react';
import { cn } from '@/shared/lib/utils';

/** Deterministic gradient from a seed — the offline fallback avatar. */
function gradientFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return `linear-gradient(135deg, hsl(${h}, 70%, 55%), hsl(${(h + 45) % 360}, 70%, 45%))`;
}

/**
 * Avatar with graceful fallbacks:
 * 1. real Telegram photo → 2. generated DiceBear avatar (unique per seed) →
 * 3. gradient + initial (fully offline, never fails).
 */
export function Avatar({
  seed,
  photoUrl,
  name,
  size = 32,
  className,
}: {
  seed: string;
  photoUrl?: string;
  name?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const dims = { width: size, height: size };

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt=""
        style={dims}
        className={cn('rounded-full object-cover', className)}
      />
    );
  }

  if (!failed) {
    const url = `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(
      seed,
    )}&radius=50&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf,c6f6d5`;
    return (
      <img
        src={url}
        alt=""
        style={dims}
        onError={() => setFailed(true)}
        className={cn('rounded-full bg-secondary object-cover', className)}
      />
    );
  }

  return (
    <div
      style={{ ...dims, fontSize: size * 0.42, background: gradientFor(seed) }}
      className={cn('grid place-items-center rounded-full font-bold text-white', className)}
    >
      {(name ?? 'P').charAt(0).toUpperCase()}
    </div>
  );
}
