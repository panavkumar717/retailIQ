import React from "react";
import { STATUS_STYLES } from "@/lib/order-client";

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        STATUS_STYLES[status] || STATUS_STYLES.CANCELLED
      }`}
    >
      {status}
    </span>
  );
}
