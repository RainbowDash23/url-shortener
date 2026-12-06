'use client';

import { Check, Copy } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

interface CopyButtonProps {
  value: string;
  slug: string;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({ value, slug }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    const ok = await copyTextToClipboard(value);
    if (!ok) return;

    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setCopied(false);
    }, 1800);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? `Enlace /${slug} copiado` : `Copiar enlace corto /${slug}`}
      className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-all duration-150 ease-out active:scale-[0.98] ${
        copied
          ? 'border-status-success-border bg-status-success-bg text-status-success-fg'
          : 'border-border-default bg-surface text-fg-secondary hover:border-border-strong hover:text-fg-primary'
      }`}
    >
      {copied ? (
        <Check size={13} weight="bold" aria-hidden="true" />
      ) : (
        <Copy size={13} weight="regular" aria-hidden="true" />
      )}
      <span>{copied ? 'Copiado' : 'Copiar'}</span>
      <span className="sr-only" aria-live="polite">
        {copied ? `Enlace ${value} copiado al portapapeles` : ''}
      </span>
    </button>
  );
}
