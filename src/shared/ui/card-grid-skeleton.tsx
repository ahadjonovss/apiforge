export function CardGridSkeleton({ count = 3, label = false }: { count?: number; label?: boolean }) {
  return (
    <div aria-busy="true" className="flex animate-pulse flex-col gap-5">
      {label && <div className="h-3 w-24 rounded bg-muted" />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-start gap-3">
              <div className="size-10 shrink-0 rounded-lg bg-muted" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="h-3.5 w-2/3 rounded bg-muted" />
                <div className="h-3 w-full rounded bg-muted" />
              </div>
            </div>
            <div className="mt-4 h-3 w-1/3 rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  )
}
