import type {
  AdRewardType,
  DailyState,
  GameState,
  TapRequest,
  UpgradeKey,
  UpgradeState,
} from '@tap/shared';

export interface GameStore {
  loaded: boolean;
  coinsPerTap: number;
  maxEnergy: number;
  regenPerSec: number;
  balance: number;
  totalEarned: number;
  energy: number;
  upgrades: UpgradeState[];
  daily: DailyState;
  pending: number;
  // Batch being sent right now; see tap-sync.ts.
  inflight: TapRequest | null;
  offlineEarned: number;
  profile: { telegramId?: number; firstName?: string; username?: string; photoUrl?: string };
  referralCount: number;
  notificationsEnabled: boolean;
  canSpin: boolean;

  setState: (s: GameState) => void;
  setOffline: (n: number) => void;
  clearOffline: () => void;
  tap: () => boolean;
  regen: (dtSec: number) => void;
  sync: () => Promise<void>;
  buy: (key: UpgradeKey) => Promise<{ ok: boolean; error?: string }>;
  claimDaily: () => Promise<{ ok: boolean; reward?: number; day?: number; error?: string }>;
  claimTask: (id: string) => Promise<{ ok: boolean; reward?: number; error?: string }>;
  adReward: (type: AdRewardType) => Promise<{ ok: boolean; error?: string }>;
  setNotifications: (enabled: boolean) => Promise<void>;
}
