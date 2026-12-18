import { NextRequest, NextResponse } from "next/server";
import { readDatabase, writeDatabase } from "@/lib/store";
import { buildOrderView, expireDueOrders, findOrderForShop, OrderError, verifyOrderQr } from "@/lib/orders";
import { isShopkeeper } from "@/lib/shop-auth";

export async function POST(request: NextRequest) {
  try {
    const { code } = await request.json();
    if (!code || typeof code !== "string") {
      return NextResponse.json({ error: "QR or barcode value is required" }, { status: 400 });
    }

    const trimmed = code.trim();
    const db = readDatabase();

    // 0. Customer order QR: validated on the server (token, shop, status, expiry, reservations).
    try {
      const maybeOrder = JSON.parse(trimmed);
      if (maybeOrder && maybeOrder.type === "RETAIL_IQ_CUSTOMER_ORDER") {
        if (expireDueOrders(db) > 0) writeDatabase(db);
        if (!(await isShopkeeper(db))) {
          return NextResponse.json({
            matched: false,
            matchType: "customer_order",
            code: "UNAUTHORIZED",
            error: "Please sign in as the shopkeeper to verify customer orders.",
          });
        }
        try {
          const order = verifyOrderQr(db, maybeOrder.orderId, maybeOrder.token);
          return NextResponse.json({
            matched: true,
            matchType: "customer_order",
            message: "Customer order verified.",
            token: maybeOrder.token,
            order: buildOrderView(db, findOrderForShop(db, order.id)!),
          });
        } catch (e) {
          if (e instanceof OrderError) {
            return NextResponse.json({
              matched: false,
              matchType: "customer_order",
              code: e.code,
              error: e.message,
            });
          }
          throw e;
        }
      }
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
    }

    // 1. Try parsing as Retail IQ JSON QR payload
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && parsed.batchId) {
        const batch = db.batches.find((b) => b.id === parsed.batchId);
        if (batch) {
          return NextResponse.json({
            matched: false,
            alreadyScanned: true,
            matchType: "retail_iq_batch",
            error: `Batch "${batch.batchNumber}" has already been scanned and added to inventory.`,
          });
        }

        const product = db.products.find((p) => p.id === parsed.productId);
        if (product) {
          return NextResponse.json({
            matched: true,
            matchType: "retail_iq_batch",
            product,
            batch: null,
          });
        }
      }
    } catch {
      // Not JSON — continue to barcode / code lookup
    }

    // 2. Try matching barcode or batchNumber
    const productByBarcode = db.products.find(
      (p) => !p.isArchived && p.barcode && p.barcode === trimmed
    );
    if (productByBarcode) {
      const latestBatch = db.batches.find((b) => b.productId === productByBarcode.id) || null;
      return NextResponse.json({
        matched: true,
        matchType: "barcode",
        product: productByBarcode,
        batch: latestBatch,
      });
    }

    const batchByNumber = db.batches.find(
      (b) => b.batchNumber.toLowerCase() === trimmed.toLowerCase()
    );
    if (batchByNumber) {
      return NextResponse.json({
        matched: false,
        alreadyScanned: true,
        matchType: "batch_number",
        error: `Batch "${batchByNumber.batchNumber}" has already been scanned and added to inventory.`,
      });
    }

    return NextResponse.json({
      matched: false,
      rawCode: trimmed,
      message: "No existing product matched this code. Enter the product details below to add it.",
    });
  } catch (error) {
    console.error("POST /api/qr/lookup error:", error);
    return NextResponse.json(
      { error: "Failed to lookup scanned code" },
      { status: 500 }
    );
  }
}
