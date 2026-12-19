import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  CustomerOrder,
  CustomerOrderItem,
  InventoryBatch,
  OrderReservation,
  RetailDatabase,
  Sale,
  SaleItem,
  StockMovement,
} from "@/types/retail";
import { getReservedByBatch, isCampaignActiveToday } from "@/lib/retail-logic";
import { readDatabase, writeDatabase } from "@/lib/store";

/**
 * Customer order reservation engine.
 *
 * Every function here is SYNCHRONOUS and operates on a RetailDatabase object.
 * Callers read the db, call one function, and write the db back without
 * awaiting in between. Because the JSON store is read/written synchronously
 * this makes each operation atomic with respect to every other request in the
 * same Node process (see the note in store.ts). All-or-nothing behaviour is
 * achieved by validating/allocating everything in memory first and only then
 * mutating the db.
 */

export const RESERVATION_DURATION_MS = 2 * 60 * 60 * 1000;

export type OrderErrorCode =
  | "VALIDATION"
  | "PRODUCT_UNAVAILABLE"
  | "INSUFFICIENT_STOCK"
  | "INVALID_QR"
  | "ORDER_NOT_FOUND"
  | "ORDER_EXPIRED"
  | "ORDER_CANCELLED"
  | "ALREADY_COLLECTED"
  | "ORDER_INCONSISTENT"
  | "BATCH_EXPIRED"
  | "INVALID_TRANSITION";

export class OrderError extends Error {
  code: OrderErrorCode;
  status: number;
  details?: unknown;
  constructor(code: OrderErrorCode, message: string, status = 400, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/* ------------------------------------------------------------------ */
/* Tokens                                                              */
/* ------------------------------------------------------------------ */

let cachedSecret: Buffer | null = null;

function getSecret(): Buffer {
  if (cachedSecret) return cachedSecret;
  const fromEnv = process.env.ORDER_TOKEN_SECRET;
  if (fromEnv && fromEnv.length >= 16) {
    cachedSecret = Buffer.from(fromEnv, "utf-8");
    return cachedSecret;
  }
  // No env secret: generate one once and persist it next to the data file.
  const dir = path.join(process.cwd(), "data");
  const file = path.join(dir, ".order-secret");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(file)) {
    cachedSecret = Buffer.from(fs.readFileSync(file, "utf-8").trim(), "hex");
  } else {
    const secret = crypto.randomBytes(32);
    fs.writeFileSync(file, secret.toString("hex"), { encoding: "utf-8", mode: 0o600 });
    cachedSecret = secret;
  }
  return cachedSecret;
}

/**
 * Tokens are HMAC-SHA256 values keyed with a server-side secret, so they are
 * unpredictable without the secret, but can be re-derived for the legitimate
 * customer (so the QR survives refreshes / other devices). Only SHA-256 hashes
 * of the tokens are stored on the order.
 */
function deriveToken(kind: "qr" | "access", orderId: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`${kind}:${orderId}`)
    .digest("base64url");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function hashMatches(token: unknown, storedHash: string): boolean {
  if (typeof token !== "string" || token.length < 10 || token.length > 200) return false;
  const a = Buffer.from(hashToken(token), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function checkAccessToken(order: CustomerOrder, token: unknown): boolean {
  return hashMatches(token, order.accessTokenHash);
}

const ID_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

function randomOrderId(): string {
  const bytes = crypto.randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  return `ORD-${out}`;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

/** Start of the UTC-agnostic "today" used by the existing expiry logic (local date). */
function startOfToday(now: Date): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Batch expiry classification, consistent with daysUntilExpiry(): a batch is
 * sellable through the end of its expiry date.
 *  - "expired": known expiry date strictly before today
 *  - "unknown": no (or unparseable) expiry date
 *  - "valid": known expiry date today or later
 */
function expiryClass(batch: InventoryBatch, now: Date): "expired" | "unknown" | "valid" {
  if (!batch.expiryDate) return "unknown";
  const t = new Date(batch.expiryDate).setHours(0, 0, 0, 0);
  if (Number.isNaN(t)) return "unknown";
  return t < startOfToday(now) ? "expired" : "valid";
}

function expiryTime(batch: InventoryBatch): number {
  return new Date(batch.expiryDate).getTime();
}

/** FEFO ordering: known expiry ascending, then unknown expiry; ties by createdAt then id. */
function fefoCompare(a: InventoryBatch, b: InventoryBatch, now: Date): number {
  const ca = expiryClass(a, now);
  const cb = expiryClass(b, now);
  if (ca !== cb) return ca === "valid" ? -1 : 1;
  if (ca === "valid") {
    const diff = expiryTime(a) - expiryTime(b);
    if (diff !== 0) return diff;
  }
  const created = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  if (created !== 0) return created;
  return a.id.localeCompare(b.id);
}

function isPurchasable(db: RetailDatabase, productId: string) {
  const p = db.products.find((x) => x.id === productId);
  return p && !p.isArchived && !p.deletedAt ? p : null;
}

interface Allocation {
  batch: InventoryBatch;
  take: number;
}

/**
 * Allocates `quantity` units of a product from the batches nearest to expiry.
 * `reserved` is a working map (batchId -> units already reserved) and is
 * updated so successive lines of the same order see each other's allocations.
 * Never touches the database.
 */
function allocateFefo(
  db: RetailDatabase,
  productId: string,
  quantity: number,
  reserved: Map<string, number>,
  now: Date
): { allocations: Allocation[]; shortBy: number; available: number } {
  const candidates = db.batches
    .filter((b) => b.productId === productId && expiryClass(b, now) !== "expired")
    .sort((a, b) => fefoCompare(a, b, now));

  const free = (b: InventoryBatch) => Math.max(0, b.quantity - (reserved.get(b.id) || 0));
  const available = candidates.reduce((s, b) => s + free(b), 0);

  const allocations: Allocation[] = [];
  let remaining = quantity;
  for (const batch of candidates) {
    if (remaining <= 0) break;
    const take = Math.min(free(batch), remaining);
    if (take <= 0) continue;
    allocations.push({ batch, take });
    remaining -= take;
  }
  if (remaining > 0) return { allocations: [], shortBy: remaining, available };

  for (const a of allocations) {
    reserved.set(a.batch.id, (reserved.get(a.batch.id) || 0) + a.take);
  }
  return { allocations, shortBy: 0, available };
}

/** Sellable quantity of a product right now: physical - reserved over non-expired batches. */
export function availableForProduct(db: RetailDatabase, productId: string, now = new Date()): number {
  const reserved = getReservedByBatch(db);
  return db.batches
    .filter((b) => b.productId === productId && expiryClass(b, now) !== "expired")
    .reduce((s, b) => s + Math.max(0, b.quantity - (reserved.get(b.id) || 0)), 0);
}

/* ------------------------------------------------------------------ */
/* Expiration                                                          */
/* ------------------------------------------------------------------ */

function releaseReservations(
  db: RetailDatabase,
  orderId: string,
  reason: "EXPIRED" | "CANCELLED" | "FULFILLED",
  nowIso: string
) {
  for (const r of db.reservations || []) {
    if (r.orderId === orderId && r.status === "ACTIVE") {
      r.status = reason === "FULFILLED" ? "FULFILLED" : "RELEASED";
      r.releasedAt = nowIso;
      r.releaseReason = reason;
    }
  }
}

/**
 * Expires every PENDING order whose deadline has passed (idempotent). Releases
 * its reservations, invalidates its QR and records the timestamp. Physical
 * stock is untouched. Returns the number of orders expired; the caller must
 * write the db when this is > 0.
 */
export function expireDueOrders(db: RetailDatabase, now = new Date()): number {
  let count = 0;
  const nowIso = now.toISOString();
  for (const order of db.orders || []) {
    if (order.status !== "PENDING") continue;
    if (new Date(order.expiresAt).getTime() > now.getTime()) continue;
    order.status = "EXPIRED";
    order.expiredAt = nowIso;
    order.qrTokenInvalidatedAt = nowIso;
    releaseReservations(db, order.id, "EXPIRED", nowIso);
    count++;
  }
  return count;
}

/** Read the db, expire due orders (persisting if anything changed) and return it. */
export function readDatabaseWithExpiry(now = new Date()): RetailDatabase {
  const db = readDatabase();
  if (expireDueOrders(db, now) > 0) writeDatabase(db);
  return db;
}

/* ------------------------------------------------------------------ */
/* Create order                                                        */
/* ------------------------------------------------------------------ */

export type OrderLineInput =
  | { type: "item"; productId: string; quantity: number }
  | { type: "combo"; comboId: string; quantity: number }
  | { type: "campaign"; campaignId: string; productId: string; quantity: number };

export interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  lines: OrderLineInput[];
}

interface Demand {
  productId: string;
  quantity: number;
  comboId?: string;
  /** Multiplier applied to the batch price (used for combo pricing). */
  priceRatio?: number;
  /** Fixed unit price override from an active campaign offer. */
  campaignUnitPrice?: number;
}

export function createOrder(db: RetailDatabase, input: CreateOrderInput, now = new Date()) {
  expireDueOrders(db, now);

  if (!input.lines.length) {
    throw new OrderError("VALIDATION", "Add at least one product to place an order.");
  }

  // 1. Resolve cart lines into per-product demands using SERVER-side data only.
  const reserved = getReservedByBatch(db);
  const demands: Demand[] = [];

  for (const line of input.lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new OrderError("VALIDATION", "Quantity must be a whole number of at least 1.");
    }
    if (line.type === "item") {
      const product = isPurchasable(db, line.productId);
      if (!product) {
        throw new OrderError("PRODUCT_UNAVAILABLE", "One of the products is no longer available.", 409);
      }
      demands.push({ productId: product.id, quantity: line.quantity });
    } else if (line.type === "campaign") {
      const campaign = (db.campaigns || []).find(
        (c) => c.id === line.campaignId && isCampaignActiveToday(c, db.shop.timezone || "Asia/Kolkata")
      );
      const campProduct = campaign?.products.find((cp) => cp.productId === line.productId);
      const product = campProduct ? isPurchasable(db, line.productId) : null;
      if (!campaign || !campProduct || !product) {
        throw new OrderError("PRODUCT_UNAVAILABLE", "This festival offer is no longer available.", 409);
      }
      demands.push({
        productId: product.id,
        quantity: line.quantity,
        campaignUnitPrice: campProduct.offerPrice,
      });
    } else {
      const combo = (db.combos || []).find((c) => c.id === line.comboId && c.isActive);
      if (!combo) {
        throw new OrderError("PRODUCT_UNAVAILABLE", "A combo offer in your bag is no longer available.", 409);
      }
      // Price each component at the current batch price, then scale so the
      // components sum to the combo price.
      let regular = 0;
      const comps: Demand[] = [];
      for (const item of combo.items) {
        const product = isPurchasable(db, item.productId);
        if (!product) {
          throw new OrderError("PRODUCT_UNAVAILABLE", `"${combo.name}" is no longer available.`, 409);
        }
        const price = currentUnitPrice(db, product.id, reserved, now);
        regular += price * item.quantity;
        comps.push({ productId: product.id, quantity: item.quantity * line.quantity, comboId: combo.id });
      }
      const ratio = regular > 0 ? combo.comboPrice / regular : 1;
      for (const c of comps) demands.push({ ...c, priceRatio: ratio });
    }
  }

  // 2. Allocate FEFO against a working copy of reserved quantities. Nothing is
  //    written until every line has been satisfied.
  const working = new Map(reserved);
  const planned: { demand: Demand; productName: string; allocations: Allocation[] }[] = [];

  for (const demand of demands) {
    const product = db.products.find((p) => p.id === demand.productId)!;
    const { allocations, shortBy, available } = allocateFefo(
      db,
      demand.productId,
      demand.quantity,
      working,
      now
    );
    if (shortBy > 0) {
      throw new OrderError(
        "INSUFFICIENT_STOCK",
        available > 0
          ? `Insufficient available stock for "${product.name}". You asked for ${demand.quantity}, only ${available} available.`
          : `"${product.name}" is out of stock.`,
        409,
        { productId: product.id, requested: demand.quantity, available }
      );
    }
    planned.push({ demand, productName: product.name, allocations });
  }

  // 3. Commit.
  const nowIso = now.toISOString();
  let id = randomOrderId();
  while ((db.orders || []).some((o) => o.id === id)) id = randomOrderId();

  const qrToken = deriveToken("qr", id);
  const accessToken = deriveToken("access", id);

  const items: CustomerOrderItem[] = [];
  const reservations: OrderReservation[] = [];

  for (const { demand, allocations } of planned) {
    const product = db.products.find((p) => p.id === demand.productId)!;
    const basePrice = allocations[0].batch.sellingPrice;
    const unitPrice = round2(
      demand.campaignUnitPrice !== undefined
        ? demand.campaignUnitPrice
        : basePrice * (demand.priceRatio ?? 1)
    );
    const item: CustomerOrderItem = {
      id: uid("oi"),
      orderId: id,
      productId: product.id,
      productNameSnapshot: product.name,
      brandSnapshot: product.brand,
      unitSnapshot: product.unit,
      quantity: demand.quantity,
      unitPrice,
      lineTotal: round2(unitPrice * demand.quantity),
      comboId: demand.comboId,
    };
    items.push(item);
    for (const a of allocations) {
      reservations.push({
        id: uid("rsv"),
        orderId: id,
        orderItemId: item.id,
        productId: product.id,
        batchId: a.batch.id,
        batchNumberSnapshot: a.batch.batchNumber,
        reservedQuantity: a.take,
        expiryDateSnapshot: a.batch.expiryDate,
        status: "ACTIVE",
        createdAt: nowIso,
      });
    }
  }

  const order: CustomerOrder = {
    id,
    shopId: db.shop.id,
    customerName: input.customerName.trim(),
    customerPhone: input.customerPhone.trim(),
    customerEmail: input.customerEmail?.trim() || undefined,
    status: "PENDING",
    totalAmount: round2(items.reduce((s, i) => s + i.lineTotal, 0)),
    totalItems: items.reduce((s, i) => s + i.quantity, 0),
    createdAt: nowIso,
    expiresAt: new Date(now.getTime() + RESERVATION_DURATION_MS).toISOString(),
    qrTokenHash: hashToken(qrToken),
    accessTokenHash: hashToken(accessToken),
  };

  db.orders = [order, ...(db.orders || [])];
  db.orderItems = [...items, ...(db.orderItems || [])];
  db.reservations = [...reservations, ...(db.reservations || [])];

  return { order, items, reservations, qrToken, accessToken };
}

/** Unit price a customer would currently pay for a product (earliest-expiry free batch). */
export function currentUnitPrice(
  db: RetailDatabase,
  productId: string,
  reserved: Map<string, number>,
  now: Date
): number {
  const batch = db.batches
    .filter(
      (b) =>
        b.productId === productId &&
        expiryClass(b, now) !== "expired" &&
        b.quantity - (reserved.get(b.id) || 0) > 0
    )
    .sort((a, b) => fefoCompare(a, b, now))[0];
  return batch ? batch.sellingPrice : 0;
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

export interface OrderView {
  id: string;
  status: CustomerOrder["status"];
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  totalAmount: number;
  totalItems: number;
  createdAt: string;
  expiresAt: string;
  completedAt?: string;
  cancelledAt?: string;
  expiredAt?: string;
  cancelReason?: string;
  paymentMethod?: string;
  collectionStatus: string;
  remainingMs: number;
  serverNow: string;
  timezone: string;
  shopName: string;
  items: {
    id: string;
    productId: string;
    name: string;
    brand: string;
    unit: string;
    imageUrl: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    allocations: {
      reservationId: string;
      batchId: string;
      batchNumber: string;
      expiryDate: string;
      quantity: number;
      status: OrderReservation["status"];
    }[];
  }[];
  blockers: string[];
  canConfirm: boolean;
  /** Only present for the owning customer (access token) on PENDING orders. */
  qrPayload?: string;
}

export function getOrderQrPayload(order: CustomerOrder): string {
  return JSON.stringify({
    type: "RETAIL_IQ_CUSTOMER_ORDER",
    orderId: order.id,
    token: deriveToken("qr", order.id),
  });
}

/** Describes why a pending order cannot currently be fulfilled (empty = OK). */
function integrityBlockers(db: RetailDatabase, order: CustomerOrder, now: Date): string[] {
  const blockers: string[] = [];
  const items = (db.orderItems || []).filter((i) => i.orderId === order.id);
  const active = (db.reservations || []).filter((r) => r.orderId === order.id && r.status === "ACTIVE");
  const perBatch = new Map<string, number>();
  for (const r of (db.reservations || [])) {
    if (r.status === "ACTIVE") perBatch.set(r.batchId, (perBatch.get(r.batchId) || 0) + r.reservedQuantity);
  }
  for (const item of items) {
    const sum = active.filter((r) => r.orderItemId === item.id).reduce((s, r) => s + r.reservedQuantity, 0);
    if (sum !== item.quantity) {
      blockers.push(`Reservation for "${item.productNameSnapshot}" does not match the ordered quantity.`);
    }
  }
  for (const r of active) {
    const batch = db.batches.find((b) => b.id === r.batchId);
    if (!batch) {
      blockers.push(`Batch ${r.batchNumberSnapshot} no longer exists.`);
      continue;
    }
    if (batch.quantity < (perBatch.get(batch.id) || 0)) {
      blockers.push(`Batch ${batch.batchNumber} has less physical stock (${batch.quantity}) than is reserved.`);
    }
    if (expiryClass(batch, now) === "expired") {
      blockers.push(`Batch ${batch.batchNumber} has expired (${batch.expiryDate}). Do not hand over; cancel the order.`);
    }
  }
  return [...new Set(blockers)];
}

export function buildOrderView(
  db: RetailDatabase,
  order: CustomerOrder,
  opts: { includeQr?: boolean; now?: Date } = {}
): OrderView {
  const now = opts.now ?? new Date();
  const items = (db.orderItems || []).filter((i) => i.orderId === order.id);
  const reservations = (db.reservations || []).filter((r) => r.orderId === order.id);
  const blockers = order.status === "PENDING" ? integrityBlockers(db, order, now) : [];

  const collectionStatus =
    order.status === "PENDING"
      ? "Awaiting pickup \u2014 payment due at the counter"
      : order.status === "COMPLETED"
      ? `Collected${order.paymentMethod ? ` \u2014 paid via ${order.paymentMethod}` : ""}`
      : order.status === "EXPIRED"
      ? "Not collected \u2014 reserved stock was released"
      : "Cancelled \u2014 reserved stock was released";

  return {
    id: order.id,
    status: order.status,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerEmail: order.customerEmail,
    totalAmount: order.totalAmount,
    totalItems: order.totalItems,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    completedAt: order.completedAt,
    cancelledAt: order.cancelledAt,
    expiredAt: order.expiredAt,
    cancelReason: order.cancelReason,
    paymentMethod: order.paymentMethod,
    collectionStatus,
    remainingMs:
      order.status === "PENDING"
        ? Math.max(0, new Date(order.expiresAt).getTime() - now.getTime())
        : 0,
    serverNow: now.toISOString(),
    timezone: db.shop.timezone || "Asia/Kolkata",
    shopName: db.shop.name,
    items: items.map((item) => {
      const product = db.products.find((p) => p.id === item.productId);
      return {
        id: item.id,
        productId: item.productId,
        name: item.productNameSnapshot,
        brand: item.brandSnapshot,
        unit: item.unitSnapshot,
        imageUrl: product?.imageUrl || "",
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        allocations: reservations
          .filter((r) => r.orderItemId === item.id)
          .map((r) => ({
            reservationId: r.id,
            batchId: r.batchId,
            batchNumber: r.batchNumberSnapshot,
            expiryDate: r.expiryDateSnapshot,
            quantity: r.reservedQuantity,
            status: r.status,
          })),
      };
    }),
    blockers,
    canConfirm: order.status === "PENDING" && blockers.length === 0,
    qrPayload:
      opts.includeQr && order.status === "PENDING" ? getOrderQrPayload(order) : undefined,
  };
}

export function findOrderForShop(db: RetailDatabase, orderId: string): CustomerOrder | undefined {
  return (db.orders || []).find((o) => o.id === orderId && o.shopId === db.shop.id);
}

/* ------------------------------------------------------------------ */
/* Verify QR (shopkeeper)                                              */
/* ------------------------------------------------------------------ */

/** Validates an order QR without changing anything except lazy expiry. */
export function verifyOrderQr(db: RetailDatabase, orderId: unknown, token: unknown, now = new Date()) {
  expireDueOrders(db, now);
  const order = typeof orderId === "string" ? findOrderForShop(db, orderId) : undefined;
  // Same response for "unknown order" and "wrong token" so IDs cannot be probed.
  if (!order || !hashMatches(token, order.qrTokenHash)) {
    throw new OrderError("INVALID_QR", "This order QR code is invalid.", 400);
  }
  assertPending(order);
  return order;
}

function assertPending(order: CustomerOrder) {
  if (order.status === "COMPLETED") {
    throw new OrderError("ALREADY_COLLECTED", "Order has already been collected.", 409);
  }
  if (order.status === "EXPIRED") {
    throw new OrderError("ORDER_EXPIRED", "Order expired. Reserved inventory has been released.", 410);
  }
  if (order.status === "CANCELLED") {
    throw new OrderError("ORDER_CANCELLED", "This order was cancelled and its QR code is no longer valid.", 410);
  }
}

/* ------------------------------------------------------------------ */
/* Confirm pickup                                                      */
/* ------------------------------------------------------------------ */

export function confirmPickup(
  db: RetailDatabase,
  orderId: unknown,
  token: unknown,
  paymentMethod: "Cash" | "UPI" | "Card" = "Cash",
  now = new Date()
): { order: CustomerOrder; sale: Sale; alreadyCompleted: boolean } {
  // Expiry is evaluated FIRST so an order past its deadline can never be sold.
  expireDueOrders(db, now);

  const order = typeof orderId === "string" ? findOrderForShop(db, orderId) : undefined;
  if (!order || !hashMatches(token, order.qrTokenHash)) {
    throw new OrderError("INVALID_QR", "This order QR code is invalid.", 400);
  }

  // Idempotent: a repeat confirmation returns the original sale, deducting nothing.
  if (order.status === "COMPLETED") {
    const sale = db.sales.find((s) => s.id === order.saleId);
    if (sale) return { order, sale, alreadyCompleted: true };
    throw new OrderError("ALREADY_COLLECTED", "Order has already been collected.", 409);
  }
  assertPending(order);

  const blockers = integrityBlockers(db, order, now);
  if (blockers.length > 0) {
    throw new OrderError(
      blockers.some((b) => b.includes("expired")) ? "BATCH_EXPIRED" : "ORDER_INCONSISTENT",
      blockers[0],
      409,
      blockers
    );
  }

  const items = (db.orderItems || []).filter((i) => i.orderId === order.id);
  const active = (db.reservations || []).filter((r) => r.orderId === order.id && r.status === "ACTIVE");
  const nowIso = now.toISOString();

  const saleItems: SaleItem[] = [];
  const movements: StockMovement[] = [];
  let totalDiscount = 0;

  for (const r of active) {
    const batch = db.batches.find((b) => b.id === r.batchId)!;
    const item = items.find((i) => i.id === r.orderItemId)!;
    const product = db.products.find((p) => p.id === r.productId);
    const discount = round2(Math.max(0, batch.mrp - item.unitPrice) * r.reservedQuantity);
    totalDiscount += discount;

    batch.quantity -= r.reservedQuantity; // validated >= reserved above

    saleItems.push({
      id: uid("si"),
      productId: r.productId,
      productName: product?.name || item.productNameSnapshot,
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      quantity: r.reservedQuantity,
      unitPrice: item.unitPrice,
      purchasePrice: batch.purchasePrice,
      discountAmount: discount,
      lineTotal: round2(item.unitPrice * r.reservedQuantity),
    });
    movements.push({
      id: uid("mov"),
      productId: r.productId,
      productName: product?.name || item.productNameSnapshot,
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      movementType: "OUT_SALE",
      quantityChange: -r.reservedQuantity,
      reason: `Customer order pickup - ${order.id}`,
      createdAt: nowIso,
    });
  }

  const sale: Sale = {
    id: uid("sale"),
    saleDate: nowIso,
    totalAmount: round2(saleItems.reduce((s, i) => s + i.lineTotal, 0)),
    totalDiscount: round2(totalDiscount),
    paymentMethod,
    source: "customer_order",
    orderId: order.id,
    items: saleItems,
  };

  db.sales.unshift(sale);
  db.movements.unshift(...movements);

  releaseReservations(db, order.id, "FULFILLED", nowIso);
  order.status = "COMPLETED";
  order.completedAt = nowIso;
  order.qrTokenConsumedAt = nowIso;
  order.saleId = sale.id;
  order.paymentMethod = paymentMethod;

  return { order, sale, alreadyCompleted: false };
}

/* ------------------------------------------------------------------ */
/* Cancel                                                              */
/* ------------------------------------------------------------------ */

export function cancelOrder(
  db: RetailDatabase,
  order: CustomerOrder,
  reason: string,
  now = new Date()
): CustomerOrder {
  expireDueOrders(db, now);
  if (order.status === "CANCELLED") return order; // idempotent
  if (order.status !== "PENDING") {
    throw new OrderError(
      "INVALID_TRANSITION",
      order.status === "COMPLETED"
        ? "This order has already been collected and cannot be cancelled."
        : "This order has already expired.",
      409
    );
  }
  const nowIso = now.toISOString();
  order.status = "CANCELLED";
  order.cancelledAt = nowIso;
  order.cancelReason = reason;
  order.qrTokenInvalidatedAt = nowIso;
  releaseReservations(db, order.id, "CANCELLED", nowIso);
  return order;
}

/* ------------------------------------------------------------------ */
/* Reporting                                                           */
/* ------------------------------------------------------------------ */

export function getOrderStats(db: RetailDatabase) {
  const orders = db.orders || [];
  const count = (s: CustomerOrder["status"]) => orders.filter((o) => o.status === s).length;
  const activeRes = (db.reservations || []).filter((r) => r.status === "ACTIVE");
  return {
    pending: count("PENDING"),
    completed: count("COMPLETED"),
    expired: count("EXPIRED"),
    cancelled: count("CANCELLED"),
    totalReservedUnits: activeRes.reduce((s, r) => s + r.reservedQuantity, 0),
    unitsAwaitingPickup: activeRes.reduce((s, r) => s + r.reservedQuantity, 0),
  };
}

export function hasActiveReservations(db: RetailDatabase, productId: string): boolean {
  return (db.reservations || []).some((r) => r.productId === productId && r.status === "ACTIVE");
}

export function reservedUnitsForBatch(db: RetailDatabase, batchId: string): number {
  return getReservedByBatch(db).get(batchId) || 0;
}
