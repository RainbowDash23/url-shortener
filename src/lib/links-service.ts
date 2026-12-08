import { getDatabase } from '@/lib/db';
import { NotFoundError, SlugConflictError } from '@/lib/errors';
import { emitLinkEvent } from '@/lib/events';
import {
  LinksRepository,
  isUniqueConstraintError,
  type ILinksRepository,
  type LinkRecord,
} from '@/lib/links-repository';
import {
  PostgresLinksRepository,
  getPostgresPool,
  resolvePostgresUrl,
} from '@/lib/postgres-repository';
import { generateSlug } from '@/lib/slug';
import { validateCreateLinkInput } from '@/lib/validation';

export interface LinkStats {
  totalLinks: number;
  totalClicks: number;
}

export interface LinksListResponse {
  links: LinkRecord[];
  stats: LinkStats;
}

interface LinksServiceOptions {
  generateSlug?: () => string;
  maxCollisionRetries?: number;
}

const globalForPgRepo = globalThis as typeof globalThis & {
  __lioshortPgRepos?: Map<string, PostgresLinksRepository>;
};

export function getDefaultRepository(): ILinksRepository {
  const pgUrl = resolvePostgresUrl();
  if (pgUrl) {
    if (!globalForPgRepo.__lioshortPgRepos) {
      globalForPgRepo.__lioshortPgRepos = new Map();
    }
    let repo = globalForPgRepo.__lioshortPgRepos.get(pgUrl);
    if (!repo) {
      repo = new PostgresLinksRepository(getPostgresPool(pgUrl));
      globalForPgRepo.__lioshortPgRepos.set(pgUrl, repo);
    }
    return repo;
  }

  return new LinksRepository(getDatabase());
}

export class LinksService {
  private readonly repo: ILinksRepository;
  private readonly slugFn: () => string;
  private readonly maxCollisionRetries: number;

  constructor(repo?: ILinksRepository, options?: LinksServiceOptions) {
    this.repo = repo ?? getDefaultRepository();
    this.slugFn = options?.generateSlug ?? (() => generateSlug());
    this.maxCollisionRetries = options?.maxCollisionRetries ?? 5;
  }

  async createShortLink(rawInput: unknown): Promise<LinkRecord> {
    const { targetUrl, customSlug } = validateCreateLinkInput(rawInput);

    if (customSlug !== undefined) {
      try {
        const created = await this.repo.insert({ slug: customSlug, targetUrl });
        emitLinkEvent({ type: 'link:created', payload: { link: created } });
        return created;
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new SlugConflictError(customSlug);
        }
        throw error;
      }
    }

    for (let attempt = 0; attempt < this.maxCollisionRetries; attempt += 1) {
      const candidate = this.slugFn();
      try {
        const created = await this.repo.insert({ slug: candidate, targetUrl });
        emitLinkEvent({ type: 'link:created', payload: { link: created } });
        return created;
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error;
        }
      }
    }

    throw new Error('No fue posible generar un alias único. Intenta nuevamente.');
  }

  async getAllLinks(): Promise<LinksListResponse> {
    const links = await this.repo.listAll();
    const totalClicks = links.reduce((sum, item) => sum + item.clicks, 0);
    return {
      links,
      stats: {
        totalLinks: links.length,
        totalClicks,
      },
    };
  }

  async resolveSlugAndRecordClick(slug: string): Promise<LinkRecord | null> {
    const trimmed = slug.trim();
    if (!trimmed) return null;

    const updated = await this.repo.incrementClickBySlug(trimmed);
    if (!updated) {
      return null;
    }

    emitLinkEvent({ type: 'link:clicked', payload: { link: updated } });
    return updated;
  }

  async removeLink(id: number): Promise<number> {
    const deleted = await this.repo.deleteById(id);
    if (!deleted) {
      throw new NotFoundError(`No se encontró un enlace con ID ${id}.`);
    }

    emitLinkEvent({ type: 'link:deleted', payload: { id } });
    return id;
  }
}

export function getLinksService(): LinksService {
  return new LinksService(getDefaultRepository());
}

export async function createShortLink(rawInput: unknown): Promise<LinkRecord> {
  return getLinksService().createShortLink(rawInput);
}

export async function getAllLinks(): Promise<LinksListResponse> {
  return getLinksService().getAllLinks();
}

export async function resolveSlugAndRecordClick(slug: string): Promise<LinkRecord | null> {
  return getLinksService().resolveSlugAndRecordClick(slug);
}

export async function removeLink(id: number): Promise<number> {
  return getLinksService().removeLink(id);
}
