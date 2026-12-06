// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreateLinkForm } from '@/components/CreateLinkForm/CreateLinkForm';
import { CopyButton } from '@/components/LinksTable/CopyButton';
import { LinksTable } from '@/components/LinksTable/LinksTable';
import type { LinkRecord } from '@/lib/links-repository';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Minimalist URL Shortener UI components', () => {
  it('renders a clean empty state when no links exist', () => {
    render(
      <LinksTable
        links={[]}
        origin="http://localhost:3000"
        isLoading={false}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText(/Aún no hay enlaces acortados/i)).toBeTruthy();
  });

  it('toggles collapsible custom alias input with proper ARIA attributes and validates inline', async () => {
    const onCreated = vi.fn();
    render(<CreateLinkForm originHost="localhost:3000" onCreated={onCreated} />);

    const urlInput = screen.getByLabelText(/URL de destino/i);
    expect(urlInput).toBeTruthy();

    const toggle = screen.getByRole('button', { name: /Personalizar alias/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText(/Alias personalizado/i)).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByLabelText(/Alias personalizado/i)).toBeTruthy();

    // Submit empty URL -> inline validation error without network call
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

    render(<CopyButton value="http://localhost:3000/abc234" slug="abc234" />);

    const copyBtn = screen.getByRole('button', { name: /Copiar enlace corto \/abc234/i });
    expect(copyBtn.textContent).toContain('Copiar');

    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('http://localhost:3000/abc234');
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
        origin="http://localhost:3000"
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
});
