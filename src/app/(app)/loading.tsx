export default function Loading() {
  return (
    <div className="space-y-4 p-6">
      <div className="h-6 w-48 animate-pulse rounded-md bg-hover" />
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-44 animate-pulse rounded-xl border border-border bg-elev" />
        ))}
      </div>
    </div>
  );
}
