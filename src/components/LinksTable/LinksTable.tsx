'use client';

import { ArrowUpRight } from '@phosphor-icons/react';
import { CopyButton } from '@/components/LinksTable/CopyButton';
import { DeleteLinkButton } from '@/components/LinksTable/DeleteLinkButton';
import { LinksTableSkeleton } from '@/components/LinksTable/LinksTableSkeleton';
import type { LinkRecord } from '@/lib/links-repository';

interface LinksTableProps {
  links: LinkRecord[];
  origin: string;
  isLoading: boolean;
  deletingIds?: ReadonlySet<number>;
  flashedIds?: ReadonlySet<number>;
  onDelete: (id: number) => Promise<void> | void;
}

function formatShortTimestamp(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function LinksTable({
  links,
  origin,
  isLoading,
  deletingIds = new Set(),
  flashedIds = new Set(),
  onDelete,
}: LinksTableProps) {
  if (isLoading) {
    return <LinksTableSkeleton />;
  }

  if (links.length === 0) {
    return (
      <section
        role="status"
        aria-label="Historial de enlaces vacío"
        className="rounded-lg border border-border-default bg-surface px-6 py-12 text-center"
      >
        <p className="text-sm font-medium text-fg-primary">Aún no hay enlaces acortados</p>
        <p className="mt-1 text-xs text-fg-muted">
          Pega una URL en el campo superior para generar tu primer enlace corto.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Historial de enlaces acortados"
      className="rounded-lg border border-border-default bg-surface overflow-hidden"
    >
      {/* Desktop semantic table (md+) */}
      <div className="hidden md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-border-default bg-canvas text-[11px] font-medium uppercase tracking-wider text-fg-muted">
              <th scope="col" className="w-[30%] px-4 py-2.5">
                Enlace corto
              </th>
              <th scope="col" className="w-[37%] px-4 py-2.5">
                Destino original
              </th>
              <th scope="col" className="w-[9%] px-4 py-2.5 text-right">
                Clics
              </th>
              <th scope="col" className="w-[17%] px-4 py-2.5 text-right">
                Creado
              </th>
              <th scope="col" className="w-[7%] px-4 py-2.5 text-right">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle text-sm">
            {links.map((link) => {
              const shortUrl = `${origin}/${link.slug}`;
              const isFlashed = flashedIds.has(link.id);
              const isDeleting = deletingIds.has(link.id);

              return (
                <tr
                  key={link.id}
                  className="transition-colors duration-150 hover:bg-canvas/80"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={`/${link.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group inline-flex min-w-0 items-center gap-1 font-mono text-xs font-medium text-fg-primary hover:underline"
                      >
                        <span className="truncate">/{link.slug}</span>
                        <ArrowUpRight
                          size={12}
                          weight="bold"
                          className="shrink-0 text-fg-muted transition-colors group-hover:text-fg-primary"
                          aria-hidden="true"
                        />
                      </a>
                      <CopyButton value={shortUrl} slug={link.slug} />
                    </div>
                  </td>

                  <td className="px-4 py-2.5">
                    <a
                      href={link.targetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={link.targetUrl}
                      className="block truncate text-xs text-fg-secondary transition-colors hover:text-fg-primary"
                    >
                      {link.targetUrl}
                    </a>
                  </td>

                  <td className="px-4 py-2.5 text-right">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums transition-colors duration-150 ${
                        isFlashed
                          ? 'bg-status-success-bg text-status-success-fg'
                          : 'text-fg-primary'
                      }`}
                    >
                      {link.clicks}
                    </span>
                  </td>

                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[11px] tabular-nums text-fg-muted">
                    {formatShortTimestamp(link.createdAt)}
                  </td>

                  <td className="px-4 py-2.5 text-right">
                    <DeleteLinkButton
                      slug={link.slug}
                      isDeleting={isDeleting}
                      onConfirm={() => onDelete(link.id)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Compact stacked rows for mobile (< md, 320px+) */}
      <ul className="divide-y divide-border-subtle md:hidden">
        {links.map((link) => {
          const shortUrl = `${origin}/${link.slug}`;
          const isFlashed = flashedIds.has(link.id);
          const isDeleting = deletingIds.has(link.id);

          return (
            <li key={link.id} className="space-y-2 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <a
                  href={`/${link.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 items-center gap-1 font-mono text-xs font-medium text-fg-primary"
                >
                  <span className="truncate">/{link.slug}</span>
                  <ArrowUpRight size={12} weight="bold" className="shrink-0 text-fg-muted" aria-hidden="true" />
                </a>
                <div className="flex shrink-0 items-center gap-1.5">
                  <CopyButton value={shortUrl} slug={link.slug} />
                  <DeleteLinkButton
                    slug={link.slug}
                    isDeleting={isDeleting}
                    onConfirm={() => onDelete(link.id)}
                  />
                </div>
              </div>

              <p title={link.targetUrl} className="truncate text-xs text-fg-secondary">
                {link.targetUrl}
              </p>

              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-fg-muted">
                <span
                  className={`rounded px-1.5 py-0.5 transition-colors duration-150 ${
                    isFlashed
                      ? 'bg-status-success-bg text-status-success-fg'
                      : 'bg-canvas text-fg-secondary'
                  }`}
                >
                  {link.clicks} {link.clicks === 1 ? 'clic' : 'clics'}
                </span>
                <span>{formatShortTimestamp(link.createdAt)}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
