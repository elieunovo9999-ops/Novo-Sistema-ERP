import 'dotenv/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const isDatabaseConfigured = Boolean(
  process.env['SQL_HOST']?.trim() &&
    process.env['SQL_DB_NAME']?.trim() &&
    process.env['SQL_USER']?.trim()
);

function createChainableMock(resolvedValue: unknown = []): any {
  const fn: any = () => createChainableMock(resolvedValue);
  return new Proxy(fn, {
    get(_, prop) {
      if (prop === 'then') {
        return (onFulfilled: any, onRejected: any) =>
          Promise.resolve(resolvedValue).then(onFulfilled, onRejected);
      }
      if (prop === 'catch') {
        return (onRejected: any) => Promise.resolve(resolvedValue).catch(onRejected);
      }
      if (prop === 'finally') {
        return (onFinally: any) => Promise.resolve(resolvedValue).finally(onFinally);
      }
      if (prop === 'transaction') {
        return async () => null;
      }
      if (prop === 'query') {
        const noOp = {
          findMany: async () => [],
          findFirst: async () => null,
          findUnique: async () => null,
          create: async (d: any) => d?.data ?? {},
          update: async (d: any) => d?.data ?? {},
          delete: async () => ({}),
        };
        return new Proxy({}, { get: () => noOp });
      }
      return () => createChainableMock(resolvedValue);
    },
  });
}

let pool: Pool;
let db: NodePgDatabase<typeof schema>;

if (isDatabaseConfigured) {
  try {
    if (!global._postgresPool) {
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: 10,
        connectionTimeoutMillis: 15000,
      });

      global._postgresPool.on('error', (err) => {
        console.error('Unexpected error on idle SQL pool client:', err);
      });
    }
    pool = global._postgresPool;
    db = drizzle(pool, { schema });
  } catch (err) {
    console.warn('[AI Studio] Database not connected — using mock:', err);
    pool = {
      query: async () => ({ rows: [] }),
      connect: async () => ({ query: async () => ({ rows: [] }), release: () => {} }),
      on: () => {},
    } as unknown as Pool;
    db = createChainableMock([]) as unknown as NodePgDatabase<typeof schema>;
  }
} else {
  console.warn('[AI Studio] Database not connected (SQL_HOST/SQL_DB_NAME not set) — using mock');
  pool = {
    query: async () => ({ rows: [] }),
    connect: async () => ({ query: async () => ({ rows: [] }), release: () => {} }),
    on: () => {},
  } as unknown as Pool;
  db = createChainableMock([]) as unknown as NodePgDatabase<typeof schema>;
}

export const createPool = () => pool;
export { db, pool };
