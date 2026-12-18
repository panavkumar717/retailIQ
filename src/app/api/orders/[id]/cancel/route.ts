import { NextRequest, NextResponse } from "next/server";
import { buildOrderView, cancelOrder, checkAccessToken, findOrderForShop, OrderError } from "@/lib/orders";
import { isShopkeeper, orderErrorResponse } from "@/lib/shop-auth";
import { readDatabase, writeDatabase } from "@/lib/store";

/** Cancel a PENDING order: by the customer (access token) or the shopkeeper. */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as { token?: string };
    const db = readDatabase();
    const order = findOrderForShop(db, id);

    const byCustomer = order ? checkAccessToken(order, body.token) : false;
    const byShop = !byCustomer && (await isShopkeeper(db));
    if (!order || (!byCustomer && !byShop)) {
      throw new OrderError("ORDER_NOT_FOUND", "Order not found.", 404);
    }

    try {
      cancelOrder(db, order, byShop ? "Cancelled by shopkeeper" : "Cancelled by customer");
    } finally {
      writeDatabase(db); // persists the cancellation or any lazy expiry
    }
    return NextResponse.json({
      cancelled: true,
      message: "Order cancelled. Reserved inventory has been released.",
      order: buildOrderView(db, order, { includeQr: byCustomer }),
    });
  } catch (error) {
    return orderErrorResponse(error, "Failed to cancel order");
  }
}
