import { NextRequest, NextResponse } from "next/server";
import { expireDueOrders, getOrderStats } from "@/lib/orders";
import { orderErrorResponse, requireShopkeeper } from "@/lib/shop-auth";
import { readDatabase, writeDatabase } from "@/lib/store";

/** Shopkeeper: active reservations (optionally ?productId=) plus reserved-stock summary. */
export async function GET(request: NextRequest) {
  try {
    const db = readDatabase();
    if (expireDueOrders(db) > 0) writeDatabase(db);
    await requireShopkeeper(db);

    const productId = new URL(request.url).searchParams.get("productId");
    const now = Date.now();

    const reservations = (db.reservations || [])
      .filter((r) => r.status === "ACTIVE" && (!productId || r.productId === productId))
      .map((r) => {
        const order = (db.orders || []).find((o) => o.id === r.orderId);
        const product = db.products.find((p) => p.id === r.productId);
        const batch = db.batches.find((b) => b.id === r.batchId);
        return {
          id: r.id,
          orderId: r.orderId,
          customerName: order?.customerName || "",
          customerPhone: order?.customerPhone || "",
          productId: r.productId,
          productName: product?.name || "",
          reservedQuantity: r.reservedQuantity,
          batchId: r.batchId,
          batchNumber: batch?.batchNumber || r.batchNumberSnapshot,
          expiryDate: r.expiryDateSnapshot,
          createdAt: r.createdAt,
          expiresAt: order?.expiresAt || "",
          remainingMs: order ? Math.max(0, new Date(order.expiresAt).getTime() - now) : 0,
          status: r.status,
        };
      })
      .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));

    return NextResponse.json({
      reservations,
      stats: getOrderStats(db),
      timezone: db.shop.timezone || "Asia/Kolkata",
      serverNow: new Date(now).toISOString(),
    });
  } catch (error) {
    return orderErrorResponse(error, "Failed to load reservations");
  }
}
