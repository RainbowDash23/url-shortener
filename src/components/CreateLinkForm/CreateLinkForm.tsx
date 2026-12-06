'use client';

import { Check, SlidersHorizontal, SpinnerGap, WarningCircle } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import type { LinkRecord } from '@/lib/links-repository';

interface CreateLinkFormProps {
  originHost: string;
  onCreated: (link: LinkRecord) => void;
}

type FeedbackState =
  | { kind: 'idle' }
  | { kind: 'error'; message: string; field?: string }
  | { kind: 'success'; slug: string };

interface ApiErrorPayload {
  error?: {
    message?: string;
    field?: string;
  };
}

function validateUrlLocally(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Ingresa una URL de destino.';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'La URL debe comenzar con http:// o https://.';
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== 'localhost' && (!host.includes('.') || host.startsWith('.') || host.endsWith('.'))) {
      return 'Ingresa un dominio válido (ej. https://ejemplo.com/ruta).';
    }
    return null;
  } catch {
    return 'Ingresa una URL válida que comience con http:// o https://.';
  }
}

export function CreateLinkForm({ originHost, onCreated }: CreateLinkFormProps) {
  const [targetUrl, setTargetUrl] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [showAlias, setShowAlias] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>({ kind: 'idle' });

  const urlInvalid = feedback.kind === 'error' && (!feedback.field || feedback.field === 'targetUrl');
  const slugInvalid = feedback.kind === 'error' && feedback.field === 'customSlug';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const localError = validateUrlLocally(targetUrl);
    if (localError) {
      setFeedback({ kind: 'error', message: localError, field: 'targetUrl' });
      return;
    }

    setIsSubmitting(true);
    setFeedback({ kind: 'idle' });

    try {
      const response = await fetch('/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: targetUrl.trim(),
          customSlug: customSlug.trim() || undefined,
        }),
      });

      const payload = (await response.json()) as { link?: LinkRecord } & ApiErrorPayload;

      if (!response.ok || !payload.link) {
        setFeedback({
          kind: 'error',
          message: payload.error?.message ?? 'No se pudo acortar la URL.',
          field: payload.error?.field,
        });
        return;
      }

      onCreated(payload.link);
      setTargetUrl('');
      setCustomSlug('');
      setFeedback({ kind: 'success', slug: payload.link.slug });
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Sin conexión con el servidor local. Verifica que la instancia siga activa.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Acortar nueva URL"
      className="rounded-lg border border-border-default bg-surface p-4 sm:p-5"
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="target-url" className="text-xs font-medium text-fg-secondary">
            URL de destino
          </label>
          <span className="hidden items-center gap-1 text-[11px] text-fg-muted sm:inline-flex">
            Pulsa
            <kbd className="rounded border border-border-default bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">
              Enter
            </kbd>
          </span>
        </div>

        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="target-url"
            name="targetUrl"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://developer.mozilla.org/es/docs/Web/HTTP"
            value={targetUrl}
            onChange={(e) => {
              setTargetUrl(e.target.value);
              if (feedback.kind !== 'idle') setFeedback({ kind: 'idle' });
            }}
            aria-invalid={urlInvalid}
            aria-describedby="create-link-feedback"
            disabled={isSubmitting}
            className={`h-10 w-full flex-1 rounded-md border bg-surface px-3 text-sm text-fg-primary placeholder:text-fg-muted transition-colors duration-150 ${
              urlInvalid
                ? 'border-status-error-border bg-status-error-bg/40'
                : 'border-border-default hover:border-border-strong focus:border-fg-primary'
            }`}
          />

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-fg transition-all duration-150 ease-out hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <SpinnerGap size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                <span>Creando</span>
              </>
            ) : (
              <span>Acortar</span>
            )}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={showAlias}
            aria-controls="custom-slug-panel"
            onClick={() => setShowAlias((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-medium text-fg-secondary transition-colors duration-150 hover:text-fg-primary"
          >
            <SlidersHorizontal size={13} weight="bold" aria-hidden="true" />
            <span>Personalizar alias</span>
            {!showAlias && customSlug.trim() ? (
              <span className="rounded border border-border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-fg-primary">
                /{customSlug.trim()}
              </span>
            ) : null}
          </button>
        </div>

        {showAlias ? (
          <div
            id="custom-slug-panel"
            className="mt-3 rounded-md border border-border-subtle bg-canvas p-3"
          >
            <label htmlFor="custom-slug" className="block text-xs font-medium text-fg-secondary">
              Alias personalizado (opcional)
            </label>
            <div className="mt-1.5 flex items-center rounded-md border border-border-default bg-surface focus-within:border-fg-primary">
              <span className="select-none border-r border-border-subtle bg-canvas px-2.5 py-2 font-mono text-xs text-fg-muted">
                {originHost}/
              </span>
              <input
                id="custom-slug"
                name="customSlug"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="mi-alias"
                value={customSlug}
                onChange={(e) => {
                  setCustomSlug(e.target.value);
                  if (feedback.kind !== 'idle') setFeedback({ kind: 'idle' });
                }}
                aria-invalid={slugInvalid}
                aria-describedby="custom-slug-help create-link-feedback"
                disabled={isSubmitting}
                className="h-9 w-full flex-1 bg-transparent px-2.5 font-mono text-xs text-fg-primary placeholder:text-fg-muted focus:outline-none"
              />
            </div>
            <p id="custom-slug-help" className="mt-1.5 text-[11px] text-fg-muted">
              Entre 2 y 40 caracteres alfanuméricos o guiones simples. Si se deja vacío se genera uno de 6 caracteres.
            </p>
          </div>
        ) : null}

        {/* Fixed-height status line prevents vertical chrome shift */}
        <div
          id="create-link-feedback"
          className="mt-3 flex h-6 items-center overflow-hidden text-xs"
        >
          {feedback.kind === 'error' ? (
            <p role="alert" className="flex min-w-0 items-center gap-1.5 truncate text-status-error-fg">
              <WarningCircle size={14} weight="fill" className="shrink-0" aria-hidden="true" />
              <span className="truncate">{feedback.message}</span>
            </p>
          ) : feedback.kind === 'success' ? (
            <p role="status" className="flex min-w-0 items-center gap-1.5 truncate text-status-success-fg">
              <Check size={14} weight="bold" className="shrink-0" aria-hidden="true" />
              <span className="truncate">
                Enlace creado:{' '}
                <span className="font-mono font-medium">
                  {originHost}/{feedback.slug}
                </span>
              </span>
            </p>
          ) : (
            <p className="truncate text-fg-muted">
              Redirección HTTP 302 inmediata sin caché de navegador para conteo exacto de clics.
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
