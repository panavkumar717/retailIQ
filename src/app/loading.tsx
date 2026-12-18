export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-56 bg-bg-secondary rounded-lg animate-pulse" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="retail-card h-24 animate-pulse bg-white" />
        ))}
      </div>
      <div className="retail-card h-64 animate-pulse bg-white" />
    </div>
  );
}
