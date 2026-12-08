import { Pool } from 'pg';
import type {
  ClickResolutionResult,
  ILinksRepository,
  LinkRecord,
} from '@/lib/links-repository';

export interface PostgresQueryResult {
  rows: Record<string, unknown>[];
  rowCount: number | null;
}

export interface PostgresQueryClient {
  query: (text: string, values?: unknown[]) => Promise<PostgresQueryResult>;
}

const POSTGRES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS links (
  id            BIGSERIAL PRIMARY KEY,
  owner_id      TEXT,
  slug          TEXT NOT NULL,
  target_url    TEXT NOT NULL,
  clicks        INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_click_at TIMESTAMPTZ
);

ALTER TABLE links ADD COLUMN IF NOT EXISTS owner_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_links_slug_lower ON links (LOWER(slug));
CREATE INDEX IF NOT EXISTS idx_links_owner_created ON links (owner_id, created_at DESC, id DESC);
`;

function toIsoTimestamp(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return String(value);
}

function mapPostgresRow(row: Record<string, unknown>): LinkRecord {
  return {
    id: Number(row.id),
    slug: String(row.slug),
    targetUrl: String(row.target_url),
    clicks: Number(row.clicks),
    createdAt: toIsoTimestamp(row.created_at),
    lastClickAt:
      row.last_click_at === null || row.last_click_at === undefined
        ? null
        : toIsoTimestamp(row.last_click_at),
  };
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  if (code === '23505') return true;
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return message.includes('unique constraint failed') || message.includes('duplicate key value');
  }
  return false;
}

export function resolvePostgresUrl(): string | null {
  const url = process.env.POSTGRES_URL ?? process.env.DATABASE_URL;
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('postgres://') || trimmed.startsWith('postgresql://')
    ? trimmed
    : null;
}

const globalForPg = globalThis as typeof globalThis & {
  __lioshortPgPools?: Map<string, Pool>;
};

function getPoolRegistry(): Map<string, Pool> {
  if (!globalForPg.__lioshortPgPools) {
    globalForPg.__lioshortPgPools = new Map<string, Pool>();
  }
  return globalForPg.__lioshortPgPools;
}

export function getPostgresPool(connectionString: string): Pool {
  const registry = getPoolRegistry();
  const existing = registry.get(connectionString);
  if (existing) {
    return existing;
  }

  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  });

  registry.set(connectionString, pool);
  return pool;
}

export class PostgresLinksRepository implements ILinksRepository {
  private schemaReady: Promise<void> | null = null;

  constructor(private readonly client: PostgresQueryClient) {}

  private async ensureSchema(): Promise<void> {
    if (!this.schemaReady) {
      this.schemaReady = this.client
        .query(POSTGRES_SCHEMA_SQL)
        .then(() => undefined)
        .catch((error) => {
          this.schemaReady = null;
          throw error;
        });
    }
    await this.schemaReady;
  }

  async listByOwner(ownerId: string): Promise<LinkRecord[]> {
    await this.ensureSchema();
    const result = await this.client.query(
      `SELECT id, slug, target_url, clicks, created_at, last_click_at
       FROM links
       WHERE owner_id = $1
       ORDER BY created_at DESC, id DESC`,
      [ownerId],
    );
    return result.rows.map(mapPostgresRow);
  }

  async findBySlug(slug: string): Promise<LinkRecord | null> {
    await this.ensureSchema();
    const result = await this.client.query(
      `SELECT id, slug, target_url, clicks, created_at, last_click_at
       FROM links
       WHERE LOWER(slug) = LOWER($1)
       LIMIT 1`,
      [slug],
    );
    return result.rows[0] ? mapPostgresRow(result.rows[0]) : null;
  }

  async insert(params: {
    ownerId: string;
    slug: string;
    targetUrl: string;
  }): Promise<LinkRecord> {
    await this.ensureSchema();
    const result = await this.client.query(
      `INSERT INTO links (owner_id, slug, target_url)
       VALUES ($1, $2, $3)
       RETURNING id, slug, target_url, clicks, created_at, last_click_at`,
      [params.ownerId, params.slug, params.targetUrl],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to insert link record in PostgreSQL.');
    }
    return mapPostgresRow(row);
  }

  async incrementClickBySlug(slug: string): Promise<ClickResolutionResult | null> {
    await this.ensureSchema();
    const result = await this.client.query(
      `UPDATE links
       SET clicks = clicks + 1,
           last_click_at = NOW()
       WHERE LOWER(slug) = LOWER($1)
       RETURNING id, owner_id, slug, target_url, clicks, created_at, last_click_at`,
      [slug],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      link: mapPostgresRow(row),
      ownerId:
        row.owner_id === null || row.owner_id === undefined ? null : String(row.owner_id),
    };
  }

  async deleteByIdForOwner(id: number, ownerId: string): Promise<boolean> {
    await this.ensureSchema();
    const result = await this.client.query(
      `DELETE FROM links WHERE id = $1 AND owner_id = $2`,
      [id, ownerId],
    );
    return (result.rowCount ?? 0) > 0;
  }
}
