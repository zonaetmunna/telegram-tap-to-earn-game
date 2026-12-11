import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import type { LedgerDb } from './client.js';

const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));

/** Apply every pending SQL migration in `migrations/`. */
export function migrateLedger(db: LedgerDb): Promise<void> {
  return migrate(db, { migrationsFolder: MIGRATIONS });
}
