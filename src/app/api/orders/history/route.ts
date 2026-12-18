import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildOrderView, checkAccessToken, expireDueOrders, findOrderForShop } from "@/lib/orders";
import { orderErrorResponse } from "@/lib/shop-auth";
import { readDatabase, writeDatabase } from "@/lib/store";

const schema = z.object({
  orders: z
    .array(z.object({ id: z.string().min(1).max(40), token: z.string().min(10).max(200) }))
    .max(50),
});

/**
 * Customer order history. The browser sends the (id, access token) pairs it
 * saved when each order was placed; only orders whose token verifies are
 * returned, so one customer can never read another's orders.
 */
export async function POST(request: NextRequest) {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const db = readDatabase();
    if (expireDueOrders(db) > 0) writeDatabase(db);
    const now = new Date();

    const orders = parsed.data.orders
      .map(({ id, token }) => {
        const order = findOrderForShop(db, id);
        return order && checkAccessToken(order, token)
          ? buildOrderView(db, order, { includeQr: true, now })
          : null;
      })
      .filter((o): o is NonNullable<typeof o> => o !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({ orders });
  } catch (error) {
    return orderErrorResponse(error, "Failed to load order history");
  }
}
