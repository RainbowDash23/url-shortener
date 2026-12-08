'use client';

import { LinkSimple } from '@phosphor-icons/react';
import { ThemeToggle } from '@/components/ThemeToggle/ThemeToggle';

export type SyncMode = 'live' | 'sync' | 'offline';

interface HeaderBarProps {
  totalLinks: number;
  totalClicks: number;
  originHost: string;
  syncMode: SyncMode;
}

export function HeaderBar({
  totalLinks,
  totalClicks,
  originHost,
  syncMode,
}: HeaderBarProps) {
  const statusLabel =
    syncMode === 'live' ? 'En vivo' : syncMode === 'sync' ? 'Activo' : 'Local';

  return (
    <header className="h-14 border-b border-border-default bg-surface transition-colors duration-150">
      <div className="mx-auto flex h-full w-full max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border-default bg-canvas text-fg-primary">
            <LinkSimple size={15} weight="bold" aria-hidden="true" />
          </span>
          <h1 className="truncate text-sm font-semibold tracking-tight text-fg-primary">
            lioshort
          </h1>
          <span className="hidden rounded border border-border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-fg-muted sm:inline-block">
            {originHost}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums text-fg-secondary">
          <span>
            <strong className="font-medium text-fg-primary">{totalLinks}</strong>{' '}
            {totalLinks === 1 ? 'enlace' : 'enlaces'}
          </span>
          <span aria-hidden="true" className="text-border-strong">
            /
          </span>
          <span>
            <strong className="font-medium text-fg-primary">{totalClicks}</strong>{' '}
            {totalClicks === 1 ? 'clic' : 'clics'}
          </span>
          <span
            className="hidden items-center gap-1.5 border-l border-border-subtle pl-3 text-[11px] text-fg-muted sm:inline-flex"
            aria-label={`Estado de sincronización: ${statusLabel}`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                syncMode === 'offline' ? 'bg-fg-muted' : 'bg-status-success-fg'
              }`}
            />
            <span>{statusLabel}</span>
          </span>
          <div className="border-l border-border-subtle pl-2.5">
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
