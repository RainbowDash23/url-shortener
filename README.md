# lioshort

Acortador de URLs minimalista con interfaz utilitaria en modo claro/oscuro, redirección HTTP `302` real, conteo atómico de clics y persistencia dual: **SQLite embebido en local** y **PostgreSQL (Neon / Vercel Marketplace) 24/7 en producción**.

## Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Estilos e iconografía:** Tailwind CSS v4 (tokens semánticos claro/oscuro auditados con WCAG 2.2 AA en `src/app/globals.css`), `Geist` + `JetBrains Mono` (`next/font/google`) y `@phosphor-icons/react`
- **Persistencia dual:**
  - **Local (sin variables de entorno):** SQLite nativo (`node:sqlite`, modo `WAL`) en `data/links.db`
  - **Producción (Vercel / Neon):** PostgreSQL vía `pg` cuando existe `POSTGRES_URL` o `DATABASE_URL` (creación automática de tabla e índices al primer acceso)
- **Validación y pruebas:** Zod + Vitest (`@testing-library/react`, `jsdom`)

## Inicio rápido en local

Requisitos: Node.js `>= 22.5` y `pnpm`.

```bash
pnpm install
pnpm run dev
```

Abre `http://localhost:3000`. En local la app usa `data/links.db` sin configuración adicional y sincroniza clics al instante por SSE.

## Despliegue 24/7 en Vercel (`lioshort.vercel.app` o dominio propio)

Para que tus enlaces acortados funcionen en todo momento desde cualquier dispositivo sin tener tu PC encendido:

1. **Inicia sesión y vincula el proyecto en Vercel:**
   ```bash
   vercel login
   vercel link --repo
   ```
   *(O importa `https://github.com/RainbowDash23/url-shortener` desde vercel.com nombrando el proyecto `lioshort` para obtener `https://lioshort.vercel.app/[slug]`).*
2. **Añade PostgreSQL (Neon) con 1 clic en Vercel:**
   - En tu proyecto de Vercel ve a **Storage → Create Database → Neon (Postgres)**.
   - Vercel inyecta automáticamente `POSTGRES_URL` / `DATABASE_URL`. Al recibir la primera petición, `lioshort` crea la tabla `links` y sus índices automáticamente.
3. **(Opcional) Dominio propio o URL canónica:**
   - Configura `NEXT_PUBLIC_BASE_URL` (ver `.env.example`) si quieres fijar un dominio personalizado como `https://lioshort.link`.
4. **Despliegue a producción:**
   - Cada `git push` a `main` despliega automáticamente, o ejecuta `vercel --prod`.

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
│   ├── layout.tsx              # Tipografía Geist + JetBrains Mono y script anti-FOUC de tema
│   ├── globals.css             # Tokens semánticos claro/oscuro (WCAG 2.2 AA) y accesibilidad
│   ├── page.tsx                # Server Component con carga inicial directa desde DB
│   ├── not-found.tsx           # Respuesta 404 limpia
│   ├── [slug]/route.ts         # Redirección HTTP 302 (Cache-Control: no-store) + conteo atómico
│   └── api/
│       ├── links/route.ts      # GET (listar + estadísticas) y POST (crear enlace)
│       ├── links/[id]/route.ts # DELETE (eliminar enlace)
│       └── events/route.ts     # GET stream SSE para entorno local
├── components/
│   ├── HeaderBar/              # Cabecera fija con marca lioshort, métricas y ThemeToggle
│   ├── ThemeToggle/            # Alternador claro/oscuro persistente en localStorage
│   ├── CreateLinkForm/         # Input de URL, alias colapsable y validación inline
│   ├── LinksTable/             # Tabla densa, CopyButton, confirmación inline y skeleton
│   └── ShortenerWorkspace/     # Sincronización SSE (local) o polling visible (serverless)
└── lib/
    ├── db.ts                   # Conexión singleton node:sqlite (local)
    ├── postgres-repository.ts  # Pool pg + esquema PostgreSQL optimizado (producción)
    ├── links-repository.ts     # Interfaz ILinksRepository + implementación SQLite
    ├── links-service.ts        # Selección automática SQLite/Postgres, colisiones y eventos
    ├── slug.ts                 # Generador criptográfico de 6 chars sin caracteres ambiguos
    ├── validation.ts           # Esquemas Zod (http/https y lista negra de rutas reservadas)
    ├── errors.ts               # Errores de dominio tipados (404, 409, 422)
    ├── events.ts               # Bus de eventos en memoria para SSE local
    └── http.ts                 # Serialización consistente de respuestas de error
```

## Seguridad y privacidad

- **Aislamiento por usuario (anti-IDOR):** Cada navegador recibe una cookie opaca `HttpOnly`, `SameSite=Lax` y `Secure` (`lioshort_sid`, 256 bits de entropía criptográfica) al crear su primer enlace. En base de datos solo se guarda su hash `SHA-256` (`owner_id`), nunca el token ni contraseñas. Cada usuario únicamente puede listar, ver clics y eliminar sus propios enlaces (`Cache-Control: private, no-store`, `Vary: Cookie`), mientras las redirecciones `GET /[slug]` siguen siendo públicas.
- **Protección CSRF y cabeceras HTTP:** Validación `Origin` vs `Host` en `POST`/`DELETE`, cabeceras `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` y `HSTS` en `next.config.ts`.
- **Cero secretos en el repositorio:** `.gitignore` bloquea `.env`, `.env.*` (salvo `.env.example`), `.vercel`, bases locales y claves privadas.

## Endpoints

- `GET /api/links` — Devuelve `{ links, stats: { totalLinks, totalClicks } }`.
- `POST /api/links` — Recibe `{ targetUrl, customSlug? }`; responde `201`, `400`, `409` (alias duplicado) o `422` (validación).
- `DELETE /api/links/[id]` — Elimina el enlace por ID; responde `200`, `404` o `422`.
- `GET /api/events` — Stream `text/event-stream` en entorno local.
- `GET /[slug]` — Redirección `302 Found` con `Cache-Control: no-store, no-cache, must-revalidate` para conteo exacto de clics.
