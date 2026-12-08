import { resolveSlugAndRecordClick } from '@/lib/links-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SlugRouteContext {
  params: Promise<{ slug: string }>;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderNotFoundHtml(slug: string): string {
  const safeSlug = escapeHtml(slug);
  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>404 — lioshort</title>
    <style>
      :root {
        color-scheme: light dark;
        --bg: #FAFAFA;
        --surface: #FFFFFF;
        --subtle: #F4F4F5;
        --border: #E5E5E5;
        --fg: #111111;
        --fg-2: #525252;
        --fg-muted: #666666;
        --accent: #111111;
        --accent-hover: #262626;
        --accent-fg: #FFFFFF;
      }
      @media (prefers-color-scheme: dark) {
        :root {
          --bg: #0A0A0A;
          --surface: #121212;
          --subtle: #1C1C1C;
          --border: #2B2B2B;
          --fg: #F5F5F5;
          --fg-2: #B3B3B3;
          --fg-muted: #9A9A9A;
          --accent: #F5F5F5;
          --accent-hover: #E5E5E5;
          --accent-fg: #0A0A0A;
        }
      }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        background: var(--bg);
        color: var(--fg);
        font-family: system-ui, -apple-system, sans-serif;
        padding: 24px;
      }
      main {
        width: 100%;
        max-width: 440px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 24px;
      }
      .code {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 12px;
        color: var(--fg-muted);
        margin: 0 0 8px;
      }
      h1 {
        font-size: 18px;
        font-weight: 600;
        letter-spacing: -0.01em;
        margin: 0 0 8px;
      }
      p {
        font-size: 14px;
        line-height: 1.5;
        color: var(--fg-2);
        margin: 0 0 20px;
      }
      code {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        background: var(--subtle);
        border: 1px solid var(--border);
        border-radius: 4px;
        padding: 1px 6px;
        font-size: 13px;
        color: var(--fg);
      }
      a {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 36px;
        padding: 0 14px;
        background: var(--accent);
        color: var(--accent-fg);
        text-decoration: none;
        font-size: 13px;
        font-weight: 500;
        border-radius: 6px;
      }
      a:hover { background: var(--accent-hover); }
    </style>
  </head>
  <body>
    <main>
      <p class="code">HTTP 404 · lioshort</p>
      <h1>Enlace corto no encontrado</h1>
      <p>El alias <code>/${safeSlug}</code> no existe o fue eliminado.</p>
      <a href="/">Volver a lioshort</a>
    </main>
  </body>
</html>`;
}

export async function GET(_request: Request, context: SlugRouteContext): Promise<Response> {
  const { slug } = await context.params;
  const link = await resolveSlugAndRecordClick(slug);

  if (!link) {
    return new Response(renderNotFoundHtml(slug), {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: link.targetUrl,
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
