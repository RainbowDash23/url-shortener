'use client';

import { WarningCircle } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CreateLinkForm } from '@/components/CreateLinkForm/CreateLinkForm';
import { HeaderBar, type SyncMode } from '@/components/HeaderBar/HeaderBar';
import { LinksTable } from '@/components/LinksTable/LinksTable';
import type { LinkEvent } from '@/lib/events';
import type { LinkRecord } from '@/lib/links-repository';

interface ShortenerWorkspaceProps {
  initialLinks: LinkRecord[];
}

const POLL_INTERVAL_MS = 5_000;

function resolveConfiguredOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function ShortenerWorkspace({ initialLinks }: ShortenerWorkspaceProps) {
  const [links, setLinks] = useState<LinkRecord[]>(initialLinks);
  const [hasSession, setHasSession] = useState(initialLinks.length > 0);
  const [origin, setOrigin] = useState<string>(resolveConfiguredOrigin);
  const [syncMode, setSyncMode] = useState<SyncMode>('sync');
  const [tableError, setTableError] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<Set<number>>(new Set());
  const [flashedIds, setFlashedIds] = useState<Set<number>>(new Set());
  const flashTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const originHost = useMemo(() => {
    try {
      return new URL(origin).host;
    } catch {
      return 'lioshort.vercel.app';
    }
  }, [origin]);

  const totalClicks = useMemo(
    () => links.reduce((sum, item) => sum + item.clicks, 0),
    [links],
  );

  const triggerClickFlash = useCallback((id: number) => {
    setFlashedIds((prev) => new Set(prev).add(id));
    const existing = flashTimersRef.current.get(id);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      setFlashedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      flashTimersRef.current.delete(id);
    }, 650);
    flashTimersRef.current.set(id, timer);
  }, []);

  const refreshLinks = useCallback(async () => {
    try {
      const response = await fetch('/api/links', { cache: 'no-store' });
      if (!response.ok) return;
      const data = (await response.json()) as { links?: LinkRecord[] };
      if (Array.isArray(data.links)) {
        setLinks((prev) => {
          const prevClicks = new Map(prev.map((item) => [item.id, item.clicks]));
          for (const nextLink of data.links!) {
            const oldClicks = prevClicks.get(nextLink.id);
            if (oldClicks !== undefined && nextLink.clicks > oldClicks) {
              triggerClickFlash(nextLink.id);
            }
          }
          return data.links!;
        });
        setTableError(null);
      }
    } catch {
      // Keep current list on transient network blip
    }
  }, [triggerClickFlash]);

  useEffect(() => {
    const configured = process.env.NEXT_PUBLIC_BASE_URL?.trim();
    if (!configured && typeof window !== 'undefined' && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const hostname = window.location.hostname;
    const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
    let source: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    if (isLocalHost && typeof EventSource !== 'undefined') {
      source = new EventSource('/api/events');

      source.onopen = () => {
        setSyncMode('live');
      };

      source.onerror = () => {
        setSyncMode('offline');
      };

      source.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data) as LinkEvent;
          if (event.type === 'link:created') {
            setLinks((prev) => {
              if (prev.some((item) => item.id === event.payload.link.id)) {
                return prev;
              }
              return [event.payload.link, ...prev];
            });
          } else if (event.type === 'link:clicked') {
            setLinks((prev) =>
              prev.map((item) =>
                item.id === event.payload.link.id ? event.payload.link : item,
              ),
            );
            triggerClickFlash(event.payload.link.id);
          } else if (event.type === 'link:deleted') {
            setLinks((prev) => prev.filter((item) => item.id !== event.payload.id));
          }
        } catch {
          // Ignore non-JSON heartbeat comments
        }
      };
    } else {
      // Serverless-safe periodic refresh only while the tab is visible
      setSyncMode('sync');
      pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          void refreshLinks();
        }
      }, POLL_INTERVAL_MS);
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshLinks();
      }
    };

    const handleFocus = () => {
      void refreshLinks();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    const timers = flashTimersRef.current;
    return () => {
      source?.close();
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, [hasSession, refreshLinks, triggerClickFlash]);

  const handleCreated = useCallback((link: LinkRecord) => {
    setHasSession(true);
    setLinks((prev) => {
      if (prev.some((item) => item.id === link.id)) return prev;
      return [link, ...prev];
    });
    setTableError(null);
  }, []);

  const handleDelete = useCallback(async (id: number) => {
    setDeletingIds((prev) => new Set(prev).add(id));
    setTableError(null);

    try {
      const response = await fetch(`/api/links/${id}`, { method: 'DELETE' });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setTableError(payload.error?.message ?? 'No se pudo eliminar el enlace.');
        return;
      }

      setLinks((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setTableError('Error de conexión al eliminar el enlace.');
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, []);

  return (
    <div className="min-h-screen bg-canvas">
      <HeaderBar
        totalLinks={links.length}
        totalClicks={totalClicks}
        originHost={originHost}
        syncMode={syncMode}
      />

      <main className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <CreateLinkForm originHost={originHost} onCreated={handleCreated} />

        {tableError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-md border border-status-error-border bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg"
          >
            <span className="flex items-center gap-2">
              <WarningCircle size={14} weight="fill" aria-hidden="true" />
              <span>{tableError}</span>
            </span>
            <button
              type="button"
              onClick={() => void refreshLinks()}
              className="font-medium underline underline-offset-2"
            >
              Reintentar
            </button>
          </div>
        ) : null}

        <LinksTable
          links={links}
          origin={origin}
          isLoading={false}
          deletingIds={deletingIds}
          flashedIds={flashedIds}
          onDelete={handleDelete}
        />
      </main>
    </div>
  );
}
