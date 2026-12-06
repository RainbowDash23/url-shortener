# shortener

Acortador de URLs 100 % local con interfaz utilitaria minimalista, redirección HTTP `302` real, contador de clics en tiempo real vía SSE y persistencia SQLite embebida sin servicios externos.

## Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Estilos e iconografía:** Tailwind CSS v4 (tokens semánticos en `src/app/globals.css`), `Geist` + `JetBrains Mono` (`next/font/google`) y `@phosphor-icons/react`
- **Persistencia:** SQLite nativo mediante `node:sqlite` (Node.js 22.5+ / 25+) en `data/links.db` con modo `WAL`
- **Validación y pruebas:** Zod + Vitest (`@testing-library/react`, `jsdom`)

## Inicio rápido

Requisitos: Node.js `>= 22.5` (verificado en `v25.2.1`) y `pnpm`.

```bash
pnpm install
pnpm run dev
```

Abre `http://localhost:3000`. La base de datos `data/links.db` se inicializa automáticamente al primer acceso.

## Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `pnpm run dev` | Arranca el servidor local de desarrollo (`http://localhost:3000`) |
| `pnpm run build` | Compila la aplicación para producción |
| `pnpm run start` | Inicia la compilación de producción |
| `pnpm run typecheck` | Ejecuta `tsc --noEmit` en modo estricto |
| `pnpm run test` | Ejecuta la suite completa de Vitest |

## Estructura del proyecto

```text
src/
├── app/
│   ├── layout.tsx              # Tipografía Geist + JetBrains Mono y shell HTML
│   ├── globals.css             # Tokens semánticos Tailwind v4 y accesibilidad
│   ├── page.tsx                # Server Component con carga inicial directa desde SQLite
│   ├── not-found.tsx           # Respuesta 404 limpia
│   ├── [slug]/route.ts         # Redirección HTTP 302 (Cache-Control: no-store) + conteo atómico
│   └── api/
│       ├── links/route.ts      # GET (listar + estadísticas) y POST (crear enlace)
│       ├── links/[id]/route.ts # DELETE (eliminar enlace)
│       └── events/route.ts     # GET stream SSE para refresco en tiempo real
├── components/
│   ├── HeaderBar/              # Cabecera de altura fija con métricas y estado SSE
│   ├── CreateLinkForm/         # Input de URL, alias colapsable y validación inline
│   ├── LinksTable/             # Tabla densa, CopyButton, confirmación inline y skeleton
│   └── ShortenerWorkspace/     # Sincronización cliente con EventSource
└── lib/
    ├── db.ts                   # Conexión singleton node:sqlite (WAL) y esquema
    ├── links-repository.ts     # Consultas SQL parametrizadas
    ├── links-service.ts        # Lógica de negocio, reintento de colisiones y eventos
    ├── slug.ts                 # Generador criptográfico de 6 chars sin caracteres ambiguos
    ├── validation.ts           # Esquemas Zod (http/https y lista negra de rutas reservadas)
    ├── errors.ts               # Errores de dominio tipados (404, 409, 422)
    ├── events.ts               # Bus de eventos en memoria para SSE
    └── http.ts                 # Serialización consistente de respuestas de error
```

## Esquema SQLite

```sql
CREATE TABLE IF NOT EXISTS links (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  target_url    TEXT    NOT NULL,
  clicks        INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_click_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_links_created_at ON links (created_at DESC);
```

## Endpoints

- `GET /api/links` — Devuelve `{ links, stats: { totalLinks, totalClicks } }`.
- `POST /api/links` — Recibe `{ targetUrl, customSlug? }`; responde `201`, `400`, `409` (alias duplicado) o `422` (validación).
- `DELETE /api/links/[id]` — Elimina el enlace por ID; responde `200`, `404` o `422`.
- `GET /api/events` — Stream `text/event-stream` (`link:created`, `link:clicked`, `link:deleted`).
- `GET /[slug]` — Redirección `302 Found` con `Cache-Control: no-store, no-cache, must-revalidate` para garantizar que cada visita incremente el contador real de clics.
