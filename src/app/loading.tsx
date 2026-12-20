export default function Loading() {
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="space-y-2">
        <div className="h-7 w-52 bg-bg-secondary rounded-lg animate-pulse" />
        <div className="h-4 w-72 bg-bg-secondary/70 rounded animate-pulse" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="retail-card h-24 animate-pulse bg-white" />
        ))}
      </div>
      <div className="retail-card h-64 animate-pulse bg-white" />
    </div>
  );
}
