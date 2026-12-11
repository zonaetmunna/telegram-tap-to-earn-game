import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

export type LedgerDb = PostgresJsDatabase<typeof schema>;
export type LedgerTx = Parameters<Parameters<LedgerDb['transaction']>[0]>[0];

export function createLedgerDb(url: string) {
  const client = postgres(url, { max: 10, onnotice: () => {} });
  return { db: drizzle({ client, schema }), close: () => client.end() };
}
