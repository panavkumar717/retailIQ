import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildOrderView, confirmPickup, expireDueOrders } from "@/lib/orders";
import { orderErrorResponse, requireShopkeeper } from "@/lib/shop-auth";
import { readDatabase, writeDatabase } from "@/lib/store";

const schema = z.object({
  token: z.string().min(1).max(200),
  paymentMethod: z.enum(["Cash", "UPI", "Card"]).optional().default("Cash"),
});

/**
 * Shopkeeper: confirm the customer collected the order. One synchronous
 * read-validate-mutate-write, so concurrent/double confirmations are
 * serialized and the stock is deducted exactly once.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Order token is required.", code: "INVALID_QR" }, { status: 400 });
    }
    const db = readDatabase();
    await requireShopkeeper(db);

    // Expiry is applied (and persisted) BEFORE pickup, so an overdue order
    // always expires instead of being sold: expiry wins the race.
    if (expireDueOrders(db) > 0) writeDatabase(db);

    const result = confirmPickup(db, id, parsed.data.token, parsed.data.paymentMethod);
    if (!result.alreadyCompleted) writeDatabase(db);

    return NextResponse.json({
      confirmed: true,
      alreadyCompleted: result.alreadyCompleted,
      message: result.alreadyCompleted
        ? "Order has already been collected."
        : "Customer pickup confirmed. Inventory updated.",
      order: buildOrderView(db, result.order),
      saleId: result.sale.id,
    });
  } catch (error) {
    return orderErrorResponse(error, "Failed to confirm pickup");
  }
}
