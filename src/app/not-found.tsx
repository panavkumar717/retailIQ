import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="retail-card p-10 max-w-md mx-auto mt-14 text-center space-y-4">
      <div className="w-12 h-12 rounded-xl bg-accent-amber-soft border border-accent-amber/25 text-accent-amber flex items-center justify-center mx-auto">
        <Compass className="w-6 h-6" />
      </div>
      <div className="space-y-1">
        <p className="font-mono text-xs font-semibold text-accent-amber">404</p>
        <h1 className="text-xl font-bold text-ink-primary">Page Not Found</h1>
        <p className="text-sm text-ink-secondary leading-relaxed">
          The page you are looking for does not exist in Retail IQ.
        </p>
      </div>
      <Link href="/dashboard" className="retail-btn-primary inline-flex">
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Dashboard</span>
      </Link>
    </div>
  );
}
