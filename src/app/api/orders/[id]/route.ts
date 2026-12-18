import { NextRequest, NextResponse } from "next/server";
import {
  buildOrderView,
  checkAccessToken,
  expireDueOrders,
  findOrderForShop,
  OrderError,
} from "@/lib/orders";
import { isShopkeeper, orderErrorResponse } from "@/lib/shop-auth";
import { readDatabase, writeDatabase } from "@/lib/store";

/**
 * Order details. Allowed for (a) the customer presenting the order's secret
 * access token (header `x-order-access` or `?t=`), or (b) a signed-in shopkeeper.
 * Knowing only an order ID reveals nothing.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = readDatabase();
    if (expireDueOrders(db) > 0) writeDatabase(db);

    const order = findOrderForShop(db, id);
    const token =
      request.headers.get("x-order-access") ||
      new URL(request.url).searchParams.get("t");
    const isCustomer = order ? checkAccessToken(order, token) : false;
    const shop = !isCustomer && (await isShopkeeper(db));

    // Identical response for "missing" and "not yours".
    if (!order || (!isCustomer && !shop)) {
      throw new OrderError("ORDER_NOT_FOUND", "Order not found.", 404);
    }
    return NextResponse.json({
      order: buildOrderView(db, order, { includeQr: isCustomer }),
    });
  } catch (error) {
    return orderErrorResponse(error, "Failed to load order");
  }
}
