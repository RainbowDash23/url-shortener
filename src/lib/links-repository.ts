import type { SqliteDatabase } from '@/lib/db';

export interface LinkRecord {
  id: number;
  slug: string;
  targetUrl: string;
  clicks: number;
  createdAt: string;
  lastClickAt: string | null;
}

function mapRow(row: Record<string, unknown>): LinkRecord {
  return {
    id: Number(row.id),
    slug: String(row.slug),
    targetUrl: String(row.target_url),
    clicks: Number(row.clicks),
    createdAt: String(row.created_at),
    lastClickAt: row.last_click_at === null || row.last_click_at === undefined ? null : String(row.last_click_at),
  };
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return message.includes('unique constraint failed') || message.includes('constraint failed');
}

export class LinksRepository {
  constructor(private readonly db: SqliteDatabase) {}

  listAll(): LinkRecord[] {
    const stmt = this.db.prepare(
      `SELECT id, slug, target_url, clicks, created_at, last_click_at
       FROM links
       ORDER BY created_at DESC, id DESC`,
    );
    return stmt.all().map(mapRow);
  }

  findBySlug(slug: string): LinkRecord | null {
    const stmt = this.db.prepare(
      `SELECT id, slug, target_url, clicks, created_at, last_click_at
       FROM links
       WHERE slug = ?
       LIMIT 1`,
    );
    const row = stmt.get(slug);
    return row ? mapRow(row) : null;
  }

  insert(params: { slug: string; targetUrl: string }): LinkRecord {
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

  incrementClickBySlug(slug: string): LinkRecord | null {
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

  deleteById(id: number): boolean {
    const stmt = this.db.prepare(`DELETE FROM links WHERE id = ?`);
    const result = stmt.run(id);
    return Number(result.changes) > 0;
  }
}
