import { create } from 'zustand';
import { api } from '@/shared/api/client';
import type { GameStore } from './game.types';
import { syncTaps } from './tap-sync';

export const useGame = create<GameStore>()((set, get) => ({
  loaded: false,
  coinsPerTap: 1,
  maxEnergy: 1000,
  regenPerSec: 1,
  balance: 0,
  totalEarned: 0,
  energy: 0,
  upgrades: [],
  daily: { canClaim: false, streak: 0, nextReward: 0 },
  pending: 0,
  inflight: null,
  offlineEarned: 0,
  profile: {},
  referralCount: 0,
  notificationsEnabled: true,
  canSpin: false,

  setState: (s) =>
    set({
      loaded: true,
      coinsPerTap: s.coinsPerTap,
      maxEnergy: s.maxEnergy,
      regenPerSec: s.regenPerSec,
      balance: s.user.balance,
      totalEarned: s.user.totalEarned,
      energy: s.user.energy,
      upgrades: s.upgrades,
      daily: s.daily,
      profile: {
        telegramId: s.user.telegramId,
        firstName: s.user.firstName,
        username: s.user.username,
        photoUrl: s.user.photoUrl,
      },
      referralCount: s.user.referralCount,
      notificationsEnabled: s.user.notificationsEnabled,
      canSpin: s.canSpin,
      pending: 0,
      inflight: null,
    }),

  setOffline: (n) => set({ offlineEarned: n }),
  clearOffline: () => set({ offlineEarned: 0 }),

  tap: () => {
    const s = get();
    if (s.energy < 1) return false;
    set({
      energy: s.energy - 1,
      balance: s.balance + s.coinsPerTap,
      totalEarned: s.totalEarned + s.coinsPerTap,
      pending: s.pending + 1,
    });
    return true;
  },

  regen: (dtSec) => {
    const s = get();
    if (s.energy >= s.maxEnergy) return;
    set({ energy: Math.min(s.maxEnergy, s.energy + s.regenPerSec * dtSec) });
  },

  sync: () => syncTaps(set, get),

  buy: async (key) => {
    await get().sync();
    try {
      get().setState(await api.upgrade(key));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  },

  claimDaily: async () => {
    try {
      const r = await api.claimDaily();
      get().setState(r.state);
      return { ok: true, reward: r.reward, day: r.day };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  },

  claimTask: async (id) => {
    await get().sync();
    try {
      const r = await api.claimTask(id);
      get().setState(r.state);
      return { ok: true, reward: r.reward };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  },

  adReward: async (type) => {
    try {
      get().setState(await api.adReward(type));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  },

  setNotifications: async (enabled) => {
    try {
      get().setState(await api.setSettings({ notificationsEnabled: enabled }));
    } catch {
      /* ignore */
    }
  },
}));
