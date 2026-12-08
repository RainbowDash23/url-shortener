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

  async createShortLink(rawInput: unknown, ownerId: string): Promise<LinkRecord> {
    const { targetUrl, customSlug } = validateCreateLinkInput(rawInput);

    if (customSlug !== undefined) {
      try {
        const created = await this.repo.insert({ ownerId, slug: customSlug, targetUrl });
        emitLinkEvent(ownerId, { type: 'link:created', payload: { link: created } });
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
        const created = await this.repo.insert({ ownerId, slug: candidate, targetUrl });
        emitLinkEvent(ownerId, { type: 'link:created', payload: { link: created } });
        return created;
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error;
        }
      }
    }

    throw new Error('No fue posible generar un alias único. Intenta nuevamente.');
  }

  async getLinksForOwner(ownerId: string | null): Promise<LinksListResponse> {
    if (!ownerId) {
      return {
        links: [],
        stats: { totalLinks: 0, totalClicks: 0 },
      };
    }

    const links = await this.repo.listByOwner(ownerId);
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

    const result = await this.repo.incrementClickBySlug(trimmed);
    if (!result) {
      return null;
    }

    emitLinkEvent(result.ownerId, { type: 'link:clicked', payload: { link: result.link } });
    return result.link;
  }

  async removeLinkForOwner(id: number, ownerId: string | null): Promise<number> {
    if (!ownerId) {
      throw new NotFoundError(`No se encontró un enlace con ID ${id}.`);
    }

    const deleted = await this.repo.deleteByIdForOwner(id, ownerId);
    if (!deleted) {
      throw new NotFoundError(`No se encontró un enlace con ID ${id}.`);
    }

    emitLinkEvent(ownerId, { type: 'link:deleted', payload: { id } });
    return id;
  }
}

export function getLinksService(): LinksService {
  return new LinksService(getDefaultRepository());
}

export async function createShortLink(rawInput: unknown, ownerId: string): Promise<LinkRecord> {
  return getLinksService().createShortLink(rawInput, ownerId);
}

export async function getLinksForOwner(ownerId: string | null): Promise<LinksListResponse> {
  return getLinksService().getLinksForOwner(ownerId);
}

export async function resolveSlugAndRecordClick(slug: string): Promise<LinkRecord | null> {
  return getLinksService().resolveSlugAndRecordClick(slug);
}

export async function removeLinkForOwner(id: number, ownerId: string | null): Promise<number> {
  return getLinksService().removeLinkForOwner(id, ownerId);
}
