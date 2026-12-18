/** Client-side helpers shared by the customer order pages. */

export interface SavedOrderCredential {
  id: string;
  token: string;
}

const KEY = "retailiq_customer_orders";

export function loadSavedOrders(): SavedOrderCredential[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOrderCredential(cred: SavedOrderCredential) {
  try {
    const list = loadSavedOrders().filter((o) => o.id !== cred.id);
    list.unshift(cred);
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    /* storage unavailable: the order link still works */
  }
}

export function formatDateTime(iso: string | undefined, timeZone: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function formatDateOnly(iso: string | undefined): string {
  if (!iso) return "No expiry";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "No expiry";
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-status-warning-bg text-status-warning border-status-warning/25",
  COMPLETED: "bg-status-success-bg text-status-success border-status-success/20",
  EXPIRED: "bg-status-danger-bg text-status-danger border-status-danger/25",
  CANCELLED: "bg-bg-secondary text-ink-secondary border-border-warm",
};

/** Hook-free helper: remaining ms computed from the SERVER clock offset. */
export function remainingFromServer(expiresAt: string, serverNow: string, fetchedAtClient: number): number {
  const offset = new Date(serverNow).getTime() - fetchedAtClient;
  return new Date(expiresAt).getTime() - (Date.now() + offset);
}
