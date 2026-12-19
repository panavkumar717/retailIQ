import React from "react";
import { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="retail-card p-10 text-center flex flex-col items-center justify-center border-dashed border-border-strong">
      <div className="w-12 h-12 rounded-xl bg-accent-sage-soft border border-accent-sage/30 flex items-center justify-center text-accent-olive mb-3.5">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-semibold text-ink-primary">{title}</h3>
      <p className="text-xs text-ink-secondary mt-1 max-w-sm leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
