export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-2xl animate-fade space-y-4 px-4 pt-8 sm:px-6 lg:max-w-3xl lg:pt-14" aria-busy="true" aria-label="Chargement">
      <div className="h-4 w-24 animate-pulse rounded-full bg-line" />
      <div className="h-10 w-2/3 animate-pulse rounded-2xl bg-line" />
      <div className="h-44 animate-pulse rounded-card bg-surface" />
      <div className="h-28 animate-pulse rounded-card bg-surface" />
    </div>
  );
}
