import type { BattlePass, GameConfig, LeaderboardEntry, LeaderboardScope } from '@tap/shared';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000';

const KEY = 'tap_admin_token';
let token: string | null = localStorage.getItem(KEY);

export function setToken(t: string): void {
  token = t;
  localStorage.setItem(KEY, t);
}
export function clearToken(): void {
  token = null;
  localStorage.removeItem(KEY);
}
export function hasToken(): boolean {
  return !!token;
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (res.status === 401) clearToken();
  if (!res.ok) {
    const b = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(b.error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export interface DashboardData {
  users: number;
  active24h: number;
  coinsInCirculation: number;
  totalEarned: number;
  starsRevenue: number;
  purchases: number;
  adRevenue: number;
  flagged: number;
  tapClaimed: number;
  tapClaims: number;
  topReferrers: { name: string; referralCount: number }[];
}
export interface AdminUserRow {
  id: string;
  telegramId: number;
  name: string;
  username: string;
  balance: number;
  totalEarned: number;
  referralCount: number;
  isBanned: boolean;
  flagged: boolean;
  flagReasons?: string[];
}
export interface UsersPage {
  items: AdminUserRow[];
  total: number;
  page: number;
}
export interface AdminTask {
  _id: string;
  title: string;
  type: string;
  target: string;
  reward: number;
  icon?: string;
  isActive: boolean;
  sortOrder?: number;
  sponsor?: string;
  budget?: number;
  costPerComplete?: number;
  spent?: number;
  completions?: number;
}
export interface Point {
  label: string;
  value: number;
}
export interface AnalyticsData {
  newUsers: Point[];
  dau: Point[];
  revenue: Point[];
  activeToday: number;
  wau: number;
  mau: number;
  payers: number;
  arpu: number;
  arppu: number;
  d1Retention: number;
  d7Retention: number;
}

export const api = {
  login: (email: string, password: string) =>
    req<{ token: string }>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  dashboard: () => req<DashboardData>('/admin/dashboard'),
  users: (search: string, page: number, flagged = false) =>
    req<UsersPage>(
      `/admin/users?search=${encodeURIComponent(search)}&page=${page}&flagged=${flagged}`,
    ),
  updateUser: (
    id: string,
    patch: { isBanned?: boolean; balanceDelta?: number; clearFlags?: boolean },
  ) => req(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  getConfig: () => req<GameConfig>('/admin/config'),
  saveConfig: (config: GameConfig) =>
    req<GameConfig>('/admin/config', { method: 'PUT', body: JSON.stringify(config) }),
  getBattlePass: () => req<BattlePass>('/admin/battlepass'),
  saveBattlePass: (season: BattlePass) =>
    req<BattlePass>('/admin/battlepass', { method: 'PUT', body: JSON.stringify(season) }),
  tasks: () => req<AdminTask[]>('/admin/tasks'),
  createTask: (t: Partial<AdminTask>) =>
    req('/admin/tasks', { method: 'POST', body: JSON.stringify(t) }),
  updateTask: (id: string, t: Partial<AdminTask>) =>
    req(`/admin/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(t) }),
  deleteTask: (id: string) => req(`/admin/tasks/${id}`, { method: 'DELETE' }),
  leaderboard: (scope: LeaderboardScope = 'global') =>
    req<LeaderboardEntry[]>(`/admin/leaderboard?scope=${scope}`),
  analytics: () => req<AnalyticsData>('/admin/analytics'),
  broadcast: (message: string) =>
    req<{ sent: number }>('/admin/broadcast', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
};
