import type { SqliteDatabase } from '@/lib/db';

export interface LinkRecord {
  id: number;
  slug: string;
  targetUrl: string;
  clicks: number;
  createdAt: string;
  lastClickAt: string | null;
}

export interface ILinksRepository {
  listAll(): Promise<LinkRecord[]>;
  findBySlug(slug: string): Promise<LinkRecord | null>;
  insert(params: { slug: string; targetUrl: string }): Promise<LinkRecord>;
  incrementClickBySlug(slug: string): Promise<LinkRecord | null>;
  deleteById(id: number): Promise<boolean>;
}

function mapRow(row: Record<string, unknown>): LinkRecord {
  return {
    id: Number(row.id),
    slug: String(row.slug),
    targetUrl: String(row.target_url),
    clicks: Number(row.clicks),
    createdAt: String(row.created_at),
    lastClickAt:
      row.last_click_at === null || row.last_click_at === undefined
        ? null
        : String(row.last_click_at),
  };
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  if (code === '23505') return true;
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return (
      message.includes('unique constraint failed') ||
      message.includes('constraint failed') ||
      message.includes('duplicate key value')
    );
  }
  return false;
}

export class LinksRepository implements ILinksRepository {
  constructor(private readonly db: SqliteDatabase) {}

  async listAll(): Promise<LinkRecord[]> {
    const stmt = this.db.prepare(
      `SELECT id, slug, target_url, clicks, created_at, last_click_at
       FROM links
       ORDER BY created_at DESC, id DESC`,
    );
    return stmt.all().map(mapRow);
  }

  async findBySlug(slug: string): Promise<LinkRecord | null> {
    const stmt = this.db.prepare(
      `SELECT id, slug, target_url, clicks, created_at, last_click_at
       FROM links
       WHERE slug = ?
       LIMIT 1`,
    );
    const row = stmt.get(slug);
    return row ? mapRow(row) : null;
  }

  async insert(params: { slug: string; targetUrl: string }): Promise<LinkRecord> {
    const stmt = this.db.prepare(
      `INSERT INTO links (slug, target_url)
       VALUES (?, ?)
       RETURNING id, slug, target_url, clicks, created_at, last_click_at`,
    );
    const row = stmt.get(params.slug, params.targetUrl);
    if (!row) {
      throw new Error('Failed to insert link record.');
    }
    return mapRow(row);
  }

  async incrementClickBySlug(slug: string): Promise<LinkRecord | null> {
    const stmt = this.db.prepare(
      `UPDATE links
       SET clicks = clicks + 1,
           last_click_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE slug = ?
       RETURNING id, slug, target_url, clicks, created_at, last_click_at`,
    );
    const row = stmt.get(slug);
    return row ? mapRow(row) : null;
  }

  async deleteById(id: number): Promise<boolean> {
    const stmt = this.db.prepare(`DELETE FROM links WHERE id = ?`);
    const result = stmt.run(id);
    return Number(result.changes) > 0;
  }
}
