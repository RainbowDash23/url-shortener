import { getDatabase } from '@/lib/db';
import { NotFoundError, SlugConflictError } from '@/lib/errors';
import { emitLinkEvent } from '@/lib/events';
import {
  LinksRepository,
  isUniqueConstraintError,
  type LinkRecord,
} from '@/lib/links-repository';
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

export class LinksService {
  private readonly repo: LinksRepository;
  private readonly slugFn: () => string;
  private readonly maxCollisionRetries: number;

  constructor(repo?: LinksRepository, options?: LinksServiceOptions) {
    this.repo = repo ?? new LinksRepository(getDatabase());
    this.slugFn = options?.generateSlug ?? (() => generateSlug());
    this.maxCollisionRetries = options?.maxCollisionRetries ?? 5;
  }

  createShortLink(rawInput: unknown): LinkRecord {
    const { targetUrl, customSlug } = validateCreateLinkInput(rawInput);

    if (customSlug !== undefined) {
      try {
        const created = this.repo.insert({ slug: customSlug, targetUrl });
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
        const created = this.repo.insert({ slug: candidate, targetUrl });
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

  getAllLinks(): LinksListResponse {
    const links = this.repo.listAll();
    const totalClicks = links.reduce((sum, item) => sum + item.clicks, 0);
    return {
      links,
      stats: {
        totalLinks: links.length,
        totalClicks,
      },
    };
  }

  resolveSlugAndRecordClick(slug: string): LinkRecord | null {
    const trimmed = slug.trim();
    if (!trimmed) return null;

    const updated = this.repo.incrementClickBySlug(trimmed);
    if (!updated) {
      return null;
    }

    emitLinkEvent({ type: 'link:clicked', payload: { link: updated } });
    return updated;
  }

  removeLink(id: number): number {
    const deleted = this.repo.deleteById(id);
    if (!deleted) {
      throw new NotFoundError(`No se encontró un enlace con ID ${id}.`);
    }

    emitLinkEvent({ type: 'link:deleted', payload: { id } });
    return id;
  }
}

export function getLinksService(): LinksService {
  return new LinksService(new LinksRepository(getDatabase()));
}

export function createShortLink(rawInput: unknown): LinkRecord {
  return getLinksService().createShortLink(rawInput);
}

export function getAllLinks(): LinksListResponse {
  return getLinksService().getAllLinks();
}

export function resolveSlugAndRecordClick(slug: string): LinkRecord | null {
  return getLinksService().resolveSlugAndRecordClick(slug);
}

export function removeLink(id: number): number {
  return getLinksService().removeLink(id);
}
