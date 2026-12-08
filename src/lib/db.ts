import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

export interface SqliteRunResult {
  changes: number | bigint;
  lastInsertRowid: number | bigint;
}

export interface SqliteStatement {
  all: (...params: unknown[]) => Record<string, unknown>[];
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  run: (...params: unknown[]) => SqliteRunResult;
}

export interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  close: () => void;
}

interface NodeSqliteModule {
  DatabaseSync: new (location: string) => SqliteDatabase;
}

const requireNode = createRequire(import.meta.url);

function loadSqliteModule(): NodeSqliteModule {
  return requireNode('node:sqlite') as NodeSqliteModule;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS links (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id      TEXT,
  slug          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  target_url    TEXT    NOT NULL,
  clicks        INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_click_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_links_created_at ON links (created_at DESC);
`;

function ensureOwnerColumn(db: SqliteDatabase): void {
  const columns = db.prepare('PRAGMA table_info(links)').all();
  const hasOwnerId = columns.some((col) => String(col.name) === 'owner_id');
  if (!hasOwnerId) {
    db.exec('ALTER TABLE links ADD COLUMN owner_id TEXT;');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_links_owner_created ON links (owner_id, created_at DESC, id DESC);');
}

export function resolveDatabasePath(customPath?: string): string {
  if (customPath) return customPath;
  if (process.env.DATABASE_PATH) return process.env.DATABASE_PATH;
  return path.join(process.cwd(), 'data', 'links.db');
}

export function createDatabase(dbPath?: string): SqliteDatabase {
  const targetPath = resolveDatabasePath(dbPath);

  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const { DatabaseSync } = loadSqliteModule();
  const db = new DatabaseSync(targetPath);

  if (targetPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA_SQL);
  ensureOwnerColumn(db);

  return db;
}

const globalForSqlite = globalThis as typeof globalThis & {
  __urlShortenerDbs?: Map<string, SqliteDatabase>;
};

function getRegistry(): Map<string, SqliteDatabase> {
  if (!globalForSqlite.__urlShortenerDbs) {
    globalForSqlite.__urlShortenerDbs = new Map<string, SqliteDatabase>();
  }
  return globalForSqlite.__urlShortenerDbs;
}

export function getDatabase(dbPath?: string): SqliteDatabase {
  const targetPath = resolveDatabasePath(dbPath);
  const registry = getRegistry();
  const existing = registry.get(targetPath);
  if (existing) {
    return existing;
  }

  const db = createDatabase(targetPath);
  registry.set(targetPath, db);
  return db;
}

export function closeAllDatabases(): void {
  const registry = getRegistry();
  for (const db of registry.values()) {
    try {
      db.close();
    } catch {
      // Ignore already closed connections
    }
  }
  registry.clear();
}
