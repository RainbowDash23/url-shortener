// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateLinkForm } from '@/components/CreateLinkForm/CreateLinkForm';
import { HeaderBar } from '@/components/HeaderBar/HeaderBar';
import { CopyButton } from '@/components/LinksTable/CopyButton';
import { LinksTable } from '@/components/LinksTable/LinksTable';
import { ThemeToggle } from '@/components/ThemeToggle/ThemeToggle';
import type { LinkRecord } from '@/lib/links-repository';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  Object.defineProperty(window, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('dark');
  vi.restoreAllMocks();
});

describe('Minimalist lioshort UI components', () => {
  it('renders a clean empty state when no links exist', () => {
    render(
      <LinksTable
        links={[]}
        origin="https://lioshort.vercel.app"
        isLoading={false}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText(/Aún no hay enlaces acortados/i)).toBeTruthy();
  });

  it('toggles collapsible custom alias input with proper ARIA attributes and validates inline', async () => {
    const onCreated = vi.fn();
    render(<CreateLinkForm originHost="lioshort.vercel.app" onCreated={onCreated} />);

    const urlInput = screen.getByLabelText(/URL de destino/i);
    expect(urlInput).toBeTruthy();

    const toggle = screen.getByRole('button', { name: /Personalizar alias/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText(/Alias personalizado/i)).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByLabelText(/Alias personalizado/i)).toBeTruthy();

    const submitBtn = screen.getByRole('button', { name: /Acortar/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/Ingresa una URL/i);
    });
    expect(urlInput.getAttribute('aria-invalid')).toBe('true');
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('switches CopyButton to Copiado immediately after copying to clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<CopyButton value="https://lioshort.vercel.app/abc234" slug="abc234" />);

    const copyBtn = screen.getByRole('button', { name: /Copiar enlace corto \/abc234/i });
    expect(copyBtn.textContent).toContain('Copiar');

    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('https://lioshort.vercel.app/abc234');
      expect(copyBtn.textContent).toContain('Copiado');
    });
  });

  it('renders link rows with monospace slug, truncated target URL, click count, and inline delete confirmation', async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const sampleLinks: LinkRecord[] = [
      {
        id: 7,
        slug: 'docs24',
        targetUrl: 'https://nextjs.org/docs/app/building-your-application/routing/route-handlers',
        clicks: 14,
        createdAt: '2026-12-06T14:00:00.000Z',
        lastClickAt: '2026-12-06T14:05:00.000Z',
      },
    ];

    render(
      <LinksTable
        links={sampleLinks}
        origin="https://lioshort.vercel.app"
        isLoading={false}
        onDelete={onDelete}
      />,
    );

    expect(screen.getAllByText('/docs24').length).toBeGreaterThan(0);
    expect(screen.getAllByText('14').length).toBeGreaterThan(0);

    const deleteButtons = screen.getAllByRole('button', { name: /Eliminar enlace \/docs24/i });
    fireEvent.click(deleteButtons[0]);

    const confirmBtn = screen.getAllByRole('button', { name: /Confirmar eliminación/i })[0];
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(onDelete).toHaveBeenCalledWith(7);
    });
  });

  it('toggles dark and light mode, updates html.dark class, and persists preference in localStorage', () => {
    render(<ThemeToggle />);

    const btn = screen.getByRole('button', { name: /Cambiar a modo oscuro/i });
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(btn);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('lioshort-theme')).toBe('dark');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(btn.getAttribute('aria-label')).toMatch(/Cambiar a modo claro/i);

    fireEvent.click(btn);

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('lioshort-theme')).toBe('light');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('renders HeaderBar with lioshort branding, live metrics, and theme toggle', () => {
    render(
      <HeaderBar
        totalLinks={3}
        totalClicks={21}
        originHost="lioshort.vercel.app"
        syncMode="live"
      />,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('lioshort');
    expect(screen.getByText('lioshort.vercel.app')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Cambiar a modo/i })).toBeTruthy();
  });
});
