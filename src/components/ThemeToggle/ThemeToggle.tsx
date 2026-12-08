'use client';

import { Moon, Sun } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'lioshort-theme';

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  function handleToggle() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextDark ? 'dark' : 'light');
    } catch {
      // Ignore storage quota or private mode restrictions
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={isDark}
      aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      title={isDark ? 'Modo claro' : 'Modo oscuro'}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border-default bg-canvas text-fg-secondary transition-all duration-150 ease-out hover:border-border-strong hover:text-fg-primary active:scale-[0.96]"
    >
      {isDark ? (
        <Sun size={14} weight="bold" aria-hidden="true" />
      ) : (
        <Moon size={14} weight="bold" aria-hidden="true" />
      )}
    </button>
  );
}
