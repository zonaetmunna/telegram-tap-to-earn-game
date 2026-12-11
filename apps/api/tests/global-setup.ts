import { createLedgerDb, migrateLedger } from '@tap/ledger';
import { testServices } from './services.js';

export default async function setup(): Promise<void> {
  const { db, close } = createLedgerDb(testServices.DATABASE_URL);
  await migrateLedger(db);
  await close();
}
