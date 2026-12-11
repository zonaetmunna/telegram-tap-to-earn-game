import { createLedgerDb, migrateLedger } from '../src/index.js';

export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://tap:tap@127.0.0.1:15460/tap_test';
  const { db, close } = createLedgerDb(url);
  await migrateLedger(db);
  await close();
}
