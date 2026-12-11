import { createLedgerDb } from './client.js';
import { migrateLedger } from './migrator.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const { db, close } = createLedgerDb(url);
await migrateLedger(db);
await close();
console.log('ledger migrations applied');
