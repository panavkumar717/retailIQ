import { NextRequest, NextResponse } from "next/server";
import { attachReservationInfo, enrichProducts } from "@/lib/retail-logic";
import { hasActiveReservations } from "@/lib/orders";
import { readDatabase, writeDatabase } from "@/lib/store";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = readDatabase();
  const product = db.products.find((p) => p.id === id);
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  const [enriched] = attachReservationInfo(enrichProducts([product], db.batches), db);
  return NextResponse.json({ product: enriched });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const db = readDatabase();
    const product = db.products.find((p) => p.id === id);

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (typeof body.name === "string" && body.name.trim()) {
      product.name = body.name.trim();
    }
    if (typeof body.brand === "string") {
      product.brand = body.brand.trim();
    }
    if (typeof body.category === "string" && body.category.trim()) {
      product.category = body.category.trim();
    }
    if (typeof body.unit === "string" && body.unit.trim()) {
      product.unit = body.unit.trim();
    }
    if (typeof body.lowStockThreshold === "number") {
      product.lowStockThreshold = Math.max(0, body.lowStockThreshold);
    }
    if (typeof body.barcode === "string") {
      product.barcode = body.barcode.trim();
    }
    if (typeof body.imageUrl === "string") {
      product.imageUrl = body.imageUrl;
    }
    if (typeof body.isArchived === "boolean") {
      product.isArchived = body.isArchived;
    }
    if (body.restoreDeleted === true) {
      delete product.deletedAt;
    }

    product.updatedAt = new Date().toISOString();
    writeDatabase(db);

    const [enriched] = attachReservationInfo(enrichProducts([product], db.batches), db);
    return NextResponse.json({ product: enriched });
  } catch (error) {
    console.error("PATCH /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update product" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true";
    const db = readDatabase();
    const product = db.products.find((p) => p.id === id);

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Deleting a product would orphan reserved customer orders.
    if (hasActiveReservations(db, id)) {
      return NextResponse.json(
        {
          error:
            "This product has stock reserved for pending customer orders. Cancel or complete those orders before deleting it.",
          code: "HAS_ACTIVE_RESERVATIONS",
        },
        { status: 409 }
      );
    }

    if (permanent) {
      db.products = db.products.filter((p) => p.id !== id);
      db.batches = db.batches.filter((b) => b.productId !== id);
    } else {
      product.deletedAt = new Date().toISOString();
    }
    writeDatabase(db);

    return NextResponse.json({ deleted: true, permanent });
  } catch (error) {
    console.error("DELETE /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete product" },
      { status: 500 }
    );
  }
}
