import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <main className="min-h-screen bg-canvas px-6 py-16 flex items-center justify-center">
      <div className="w-full max-w-md rounded-lg border border-border-default bg-surface p-6">
        <p className="font-mono text-xs text-fg-muted">HTTP 404</p>
        <h1 className="mt-2 text-lg font-semibold tracking-tight text-fg-primary">
          Ruta no encontrada
        </h1>
        <p className="mt-2 text-sm text-fg-secondary">
          La dirección solicitada no corresponde a ningún enlace registrado en esta instancia local.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-9 items-center justify-center rounded-md bg-accent px-3.5 text-sm font-medium text-accent-fg transition-colors duration-150 hover:bg-accent-hover"
        >
          Volver al acortador
        </Link>
      </div>
    </main>
  );
}
