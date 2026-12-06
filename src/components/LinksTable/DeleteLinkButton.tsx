'use client';

import { SpinnerGap, Trash } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

interface DeleteLinkButtonProps {
  slug: string;
  isDeleting: boolean;
  onConfirm: () => Promise<void> | void;
}

export function DeleteLinkButton({ slug, isDeleting, onConfirm }: DeleteLinkButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!confirming) return;

    timerRef.current = setTimeout(() => {
      setConfirming(false);
    }, 3500);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConfirming(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirming]);

  if (confirming) {
    return (
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          disabled={isDeleting}
          aria-label={`Confirmar eliminación de /${slug}`}
          onClick={() => {
            setConfirming(false);
            void onConfirm();
          }}
          className="inline-flex h-7 items-center rounded-md border border-status-error-border bg-status-error-bg px-2 text-xs font-medium text-status-error-fg transition-colors duration-150 hover:opacity-90 disabled:opacity-50"
        >
          {isDeleting ? (
            <SpinnerGap size={12} weight="bold" className="animate-spin" aria-hidden="true" />
          ) : (
            'Eliminar'
          )}
        </button>
        <button
          type="button"
          disabled={isDeleting}
          onClick={() => setConfirming(false)}
          className="inline-flex h-7 items-center rounded-md border border-border-default bg-surface px-2 text-xs text-fg-secondary transition-colors duration-150 hover:text-fg-primary"
        >
          No
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={isDeleting}
      aria-label={`Eliminar enlace /${slug}`}
      onClick={() => setConfirming(true)}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-fg-muted transition-colors duration-150 hover:border-border-default hover:bg-canvas hover:text-status-error-fg disabled:opacity-50"
    >
      {isDeleting ? (
        <SpinnerGap size={14} weight="bold" className="animate-spin" aria-hidden="true" />
      ) : (
        <Trash size={14} weight="regular" aria-hidden="true" />
      )}
    </button>
  );
}
