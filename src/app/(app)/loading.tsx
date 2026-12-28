export default function Loading() {
  return (
    <div className="space-y-4" aria-busy aria-label="Loading">
      <div className="h-9 w-48 animate-pulse rounded bg-surface-2" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-36 animate-pulse rounded-xl bg-surface-2" />)}
      </div>
    </div>
  );
}
