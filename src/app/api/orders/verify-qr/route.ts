import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildOrderView, findOrderForShop, verifyOrderQr } from "@/lib/orders";
import { orderErrorResponse, requireShopkeeper } from "@/lib/shop-auth";
import { readDatabase, writeDatabase } from "@/lib/store";
import { expireDueOrders } from "@/lib/orders";

const schema = z.object({ orderId: z.string().min(1).max(40), token: z.string().min(1).max(200) });

/** Shopkeeper: validate a scanned customer-order QR. Read-only (apart from lazy expiry). */
export async function POST(request: NextRequest) {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "This order QR code is invalid.", code: "INVALID_QR" }, { status: 400 });
    }
    const db = readDatabase();
    const expired = expireDueOrders(db);
    if (expired > 0) writeDatabase(db);
    await requireShopkeeper(db);

    const order = verifyOrderQr(db, parsed.data.orderId, parsed.data.token);
    return NextResponse.json({
      verified: true,
      message: "Customer order verified.",
      order: buildOrderView(db, findOrderForShop(db, order.id)!),
    });
  } catch (error) {
    return orderErrorResponse(error, "Failed to verify order QR");
  }
}
