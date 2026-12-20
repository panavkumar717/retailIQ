import React from "react";
import { StockStatus } from "@/types/retail";

const STATUS_MAP: Record<
  StockStatus,
  { label: string; className: string; dotClass: string }
> = {
  in_stock: {
    label: "In Stock",
    className: "bg-status-success-bg text-status-success border-status-success/25",
    dotClass: "bg-status-success",
  },
  low_stock: {
    label: "Low Stock",
    className: "bg-status-warning-bg text-status-warning border-status-warning/30",
    dotClass: "bg-status-warning",
  },
  expiring_soon: {
    label: "Expiring Soon",
    className: "bg-status-warning-bg text-status-warning border-status-warning/30",
    dotClass: "bg-accent-amber",
  },
  expired: {
    label: "Expired",
    className: "bg-status-danger-bg text-status-danger border-status-danger/30",
    dotClass: "bg-status-danger",
  },
  out_of_stock: {
    label: "Out of Stock",
    className: "bg-bg-secondary text-ink-secondary border-border-strong/60",
    dotClass: "bg-ink-muted",
  },
};

export function StatusBadge({ status }: { status: StockStatus }) {
  const config = STATUS_MAP[status] || STATUS_MAP.in_stock;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-[0.01em] border whitespace-nowrap ${config.className}`}
    >
      <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dotClass}`} />
      <span>{config.label}</span>
    </span>
  );
}
