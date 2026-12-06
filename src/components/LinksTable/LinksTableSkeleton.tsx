export function LinksTableSkeleton() {
  return (
    <div
      className="rounded-lg border border-border-default bg-surface overflow-hidden"
      aria-busy="true"
      aria-label="Cargando historial de enlaces"
    >
      <div className="divide-y divide-border-subtle">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex h-12 items-center justify-between gap-4 px-4">
            <div className="h-4 w-28 animate-pulse rounded bg-subtle" />
            <div className="hidden h-4 flex-1 animate-pulse rounded bg-subtle sm:block" />
            <div className="h-4 w-12 animate-pulse rounded bg-subtle" />
          </div>
        ))}
      </div>
    </div>
  );
}
