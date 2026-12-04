export interface SpinPrize {
  label: string;
  kind: 'coins' | 'energy';
  amount: number;
  weight: number;
}

/** The wheel segments (shared by client for rendering + server for weighted pick). */
export const SPIN_PRIZES: SpinPrize[] = [
  { label: '2K', kind: 'coins', amount: 2_000, weight: 30 },
  { label: '5K', kind: 'coins', amount: 5_000, weight: 22 },
  { label: '⚡', kind: 'energy', amount: 0, weight: 15 },
  { label: '10K', kind: 'coins', amount: 10_000, weight: 14 },
  { label: '25K', kind: 'coins', amount: 25_000, weight: 10 },
  { label: '50K', kind: 'coins', amount: 50_000, weight: 5 },
  { label: '100K', kind: 'coins', amount: 100_000, weight: 3 },
  { label: '🎁', kind: 'coins', amount: 250_000, weight: 1 },
];
