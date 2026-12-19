import React from "react";
import { STATUS_STYLES } from "@/lib/order-client";

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-[0.02em] border whitespace-nowrap ${
        STATUS_STYLES[status] || STATUS_STYLES.CANCELLED
      }`}
    >
      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      <span>{status}</span>
    </span>
  );
}
