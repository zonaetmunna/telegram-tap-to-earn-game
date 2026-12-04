import { createLedgerDb } from '@tap/ledger';
import { env } from '../config/env.js';

export const { db: ledger, close: closeLedger } = createLedgerDb(env.DATABASE_URL);

export function userAccount(telegramId: number): string {
  return `user:${telegramId}`;
}
