import 'dotenv/config';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

export const contract = contractFromJson<Contract>(contractJson);

const createDbClient = () =>
  postgres({
    contract,
    url: process.env['DATABASE_URL']!,
  });

type DbClient = ReturnType<typeof createDbClient>;

const globalForDb = globalThis as unknown as {
  db?: DbClient;
};

export const db = globalForDb.db ?? createDbClient();

if (process.env.NODE_ENV !== 'production') {
  globalForDb.db = db;
}
