import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildOrderView, createOrder, expireDueOrders } from "@/lib/orders";
import { orderErrorResponse, requireShopkeeper } from "@/lib/shop-auth";
import { readDatabase, writeDatabase } from "@/lib/store";

const lineSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("item"),
    productId: z.string().min(1),
    quantity: z.number().int().min(1, "Quantity must be at least 1").max(500),
  }),
  z.object({
    type: z.literal("combo"),
    comboId: z.string().min(1),
    quantity: z.number().int().min(1, "Quantity must be at least 1").max(50),
  }),
  z.object({
    type: z.literal("campaign"),
    campaignId: z.string().min(1),
    productId: z.string().min(1),
    quantity: z.number().int().min(1, "Quantity must be at least 1").max(500),
  }),
]);

const createOrderSchema = z.object({
  customerName: z.string().trim().min(2, "Please enter your name").max(80),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[+]?[0-9 \-]{7,16}$/, "Enter a valid mobile number"),
  customerEmail: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  lines: z.array(lineSchema).min(1, "Add at least one product").max(40),
});

/** Customer: place an order (public). Prices, batches and totals are decided on the server. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order" },
        { status: 400 }
      );
    }

    const db = readDatabase();
    const now = new Date();
    const expired = expireDueOrders(db, now);
    let result;
    try {
      result = createOrder(db, parsed.data, now);
    } catch (e) {
      if (expired > 0) writeDatabase(db); // persist lazy expiry even when the order fails
      throw e;
    }
    writeDatabase(db);

    return NextResponse.json(
      {
        order: buildOrderView(db, result.order, { includeQr: true, now }),
        accessToken: result.accessToken,
        message: "Order successfully placed.",
      },
      { status: 201 }
    );
  } catch (error) {
    return orderErrorResponse(error, "Failed to place order");
  }
}

/** Shopkeeper: list orders (optionally ?status=PENDING|COMPLETED|EXPIRED|CANCELLED). */
export async function GET(request: NextRequest) {
  try {
    const db = readDatabase();
    if (expireDueOrders(db) > 0) writeDatabase(db);
    await requireShopkeeper(db);

    const status = new URL(request.url).searchParams.get("status")?.toUpperCase();
    const now = new Date();
    const orders = (db.orders || [])
      .filter((o) => !status || status === "ALL" || o.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) => buildOrderView(db, o, { now }));

    return NextResponse.json({ orders });
  } catch (error) {
    return orderErrorResponse(error, "Failed to load orders");
  }
}
