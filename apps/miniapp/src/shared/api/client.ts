import type {
  AdRewardType,
  BattlePassState,
  ClanDetail,
  ClanSummary,
  GameState,
  Leaderboard,
  LeaderboardScope,
  ReferralInfo,
  StoreProduct,
  TapRequest,
  TapResponse,
  Task,
  TokenState,
  UpgradeKey,
} from '@tap/shared';

const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000';

const TOKEN_KEY = 'tap_token';
let token: string | null = localStorage.getItem(TOKEN_KEY);

export function setToken(t: string): void {
  token = t;
  localStorage.setItem(TOKEN_KEY, t);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export const api = {
  authTelegram: (body: { initData?: string; devUser?: unknown; startParam?: string }) =>
    request<{ token: string; state: GameState; offlineEarned: number }>('/auth/telegram', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getState: () => request<GameState>('/game/state'),
  tap: (batch: TapRequest) =>
    request<TapResponse>('/game/tap', { method: 'POST', body: JSON.stringify(batch) }),
  upgrade: (key: UpgradeKey) =>
    request<GameState>('/game/upgrade', { method: 'POST', body: JSON.stringify({ key }) }),
  claimDaily: () =>
    request<{ reward: number; day: number; state: GameState }>('/game/claim-daily', {
      method: 'POST',
    }),
  getTasks: () => request<Task[]>('/tasks'),
  claimTask: (id: string) =>
    request<{ reward: number; state: GameState }>(`/tasks/${id}/claim`, { method: 'POST' }),
  getReferrals: () => request<ReferralInfo>('/referrals'),
  getLeaderboard: (scope: LeaderboardScope = 'global') =>
    request<Leaderboard>(`/leaderboard?scope=${scope}`),
  adReward: (type: AdRewardType) =>
    request<GameState>('/ads/reward', { method: 'POST', body: JSON.stringify({ type }) }),
  getProducts: () => request<StoreProduct[]>('/store/products'),
  createInvoice: (productId: string) =>
    request<{ link: string }>('/store/invoice', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    }),
  setSettings: (body: { notificationsEnabled?: boolean }) =>
    request<GameState>('/game/settings', { method: 'POST', body: JSON.stringify(body) }),
  spin: () => request<{ index: number; state: GameState }>('/game/spin', { method: 'POST' }),
  clanLeaderboard: () => request<ClanSummary[]>('/clans'),
  myClan: () => request<ClanDetail | null>('/clans/mine'),
  createClan: (name: string, emoji: string) =>
    request<ClanDetail>('/clans', { method: 'POST', body: JSON.stringify({ name, emoji }) }),
  joinClan: (id: string) => request<ClanDetail>(`/clans/${id}/join`, { method: 'POST' }),
  leaveClan: () => request<{ ok: boolean }>('/clans/leave', { method: 'POST' }),
  getBattlePass: () => request<BattlePassState>('/battlepass'),
  claimBpTier: (level: number, track: 'free' | 'premium') =>
    request<{ reward: number; state: BattlePassState }>('/battlepass/claim', {
      method: 'POST',
      body: JSON.stringify({ level, track }),
    }),
  getToken: () => request<TokenState>('/token'),
  connectWallet: (address: string) =>
    request<TokenState>('/token/wallet', { method: 'POST', body: JSON.stringify({ address }) }),
  claimTokens: () =>
    request<{ amount: number; txHash: string; state: TokenState }>('/token/claim', {
      method: 'POST',
    }),
};
