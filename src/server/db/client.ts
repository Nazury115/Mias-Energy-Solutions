import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PgliteDatabase<typeof schema>;

// Local development database: PostgreSQL (PGlite) stored in .data/pglite unless MIAS_DB_DIR says otherwise.
// When DATABASE_URL is set (the hosted site), this module connects to hosted PostgreSQL instead; the rest of the app is unchanged.
export const databaseDir = () => path.resolve(process.env.MIAS_DB_DIR ?? path.join(process.cwd(), ".data", "pglite"));
export const lockFile = () => path.join(path.dirname(databaseDir()), "pglite.lock");

const store = globalThis as typeof globalThis & { miasDatabase?: Promise<Database> };

function processAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM"; }
}

async function open(): Promise<Database> {
  const dir = databaseDir();
  mkdirSync(dir, { recursive: true });
  // PGlite allows one process at a time: refuse to open a database another running copy of the website holds,
  // and record our own process so scripts/db.mjs (and other copies) can refuse in turn.
  let holder = 0;
  try { holder = Number(readFileSync(lockFile(), "utf8")); } catch { /* no lock yet */ }
  if (holder && holder !== process.pid && processAlive(holder)) {
    throw new Error(`Another copy of the Mias website (process ${holder}) is already using the database in ${path.dirname(lockFile())}. Close it first. If no other copy is running, delete pglite.lock there.`);
  }
  writeFileSync(lockFile(), String(process.pid));
  process.once("exit", () => {
    try { if (readFileSync(lockFile(), "utf8") === String(process.pid)) rmSync(lockFile()); } catch { /* already gone */ }
  });
  const client = await PGlite.create(dir);
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db;
}

/**
 * Hosted PostgreSQL (for example Supabase's transaction pooler). Migrations are applied before a release,
 * not on every cold start. Prepared statements are off because the pooler shares connections.
 */
async function openHosted(url: string): Promise<Database> {
  const client = postgres(url, { prepare: false, max: Number(process.env.MIAS_DB_POOL_SIZE ?? 3), idle_timeout: 20, connect_timeout: 15 });
  // The query builder API is the same for both drivers; the type follows the local driver.
  return drizzlePostgres({ client, schema }) as unknown as Database;
}

/** One shared connection per server process, surviving development hot reloads. */
export function getDb(): Promise<Database> {
  const hosted = process.env.DATABASE_URL?.trim();
  store.miasDatabase ??= (hosted ? openHosted(hosted) : open()).catch(error => {
    store.miasDatabase = undefined;
    throw error;
  });
  return store.miasDatabase;
}
