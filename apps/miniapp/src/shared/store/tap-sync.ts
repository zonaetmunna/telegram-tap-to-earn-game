import type { StoreApi } from 'zustand';
import { api } from '@/shared/api/client';
import type { GameStore } from './game.types';

type Set = StoreApi<GameStore>['setState'];
type Get = StoreApi<GameStore>['getState'];

/** Send pending taps as one batch. A batch keeps its id until the server answers,
 *  so a retry after a network error is not counted twice. */
export async function syncTaps(set: Set, get: Get): Promise<void> {
  let batch = get().inflight;
  if (!batch) {
    const taps = get().pending;
    if (taps <= 0) return;
    batch = { batchId: crypto.randomUUID(), taps };
    set({ inflight: batch, pending: 0 });
  }
  const sent = batch;
  try {
    const res = await api.tap(sent);
    set((st) => {
      if (st.inflight?.batchId !== sent.batchId) return {};
      // Taps the server refused (rate limit or energy) were already shown locally; take them back.
      const refused = (sent.taps - res.applied) * st.coinsPerTap;
      return {
        balance: st.balance - refused,
        totalEarned: st.totalEarned - refused,
        energy: Math.max(0, res.energy - st.pending),
        inflight: null,
      };
    });
  } catch {
    /* keep the batch; the next tick resends it with the same id */
  }
}
