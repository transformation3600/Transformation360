export default function Loading() {
  return (
    <div className="animate-fade space-y-4" aria-busy="true" aria-label="Chargement">
      <div className="h-10 w-1/2 animate-pulse rounded-2xl bg-line" />
      <div className="h-32 animate-pulse rounded-card bg-surface" />
      <div className="h-64 animate-pulse rounded-card bg-surface" />
    </div>
  );
}
