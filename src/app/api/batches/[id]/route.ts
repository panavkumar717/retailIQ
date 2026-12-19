import { NextRequest, NextResponse } from "next/server";
import { readDatabase, writeDatabase } from "@/lib/store";
import { reservedUnitsForBatch } from "@/lib/orders";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const db = readDatabase();
    const batch = db.batches.find((b) => b.id === id);

    if (!batch) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    const product = db.products.find((p) => p.id === batch.productId);
    const oldQty = batch.quantity;

    // Physical stock can never be set below what pending customer orders have reserved.
    if (typeof body.quantity === "number" && body.quantity >= 0) {
      const reservedUnits = reservedUnitsForBatch(db, batch.id);
      if (Math.floor(body.quantity) < reservedUnits) {
        return NextResponse.json(
          {
            error: `${reservedUnits} unit(s) of this batch are reserved for pending customer orders. Quantity cannot be lower than ${reservedUnits}.`,
            code: "BELOW_RESERVED",
          },
          { status: 409 }
        );
      }
    }

    const nextSell =
      typeof body.sellingPrice === "number" && body.sellingPrice >= 0
        ? body.sellingPrice
        : batch.sellingPrice;
    const nextMrp =
      typeof body.mrp === "number" && body.mrp >= 0 ? body.mrp : batch.mrp;
    if (nextMrp > 0 && nextSell > nextMrp) {
      return NextResponse.json(
        { error: "Selling price cannot be greater than MRP" },
        { status: 400 }
      );
    }

    if (typeof body.quantity === "number" && body.quantity >= 0) {
      batch.quantity = Math.floor(body.quantity);
    }
    if (typeof body.purchasePrice === "number" && body.purchasePrice >= 0) {
      batch.purchasePrice = body.purchasePrice;
    }
    if (typeof body.sellingPrice === "number" && body.sellingPrice >= 0) {
      batch.sellingPrice = body.sellingPrice;
    }
    if (typeof body.mrp === "number" && body.mrp >= 0) {
      batch.mrp = body.mrp;
    }
    if (typeof body.discountPercent === "number" && body.discountPercent >= 0) {
      batch.discountPercent = body.discountPercent;
    }
    if (typeof body.expiryDate === "string") {
      batch.expiryDate = body.expiryDate;
    }
    if (typeof body.batchNumber === "string" && body.batchNumber.trim()) {
      batch.batchNumber = body.batchNumber.trim();
    }

    if (batch.quantity !== oldQty && product) {
      db.movements.unshift({
        id: `mov_${Date.now()}`,
        productId: product.id,
        productName: product.name,
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        movementType: "ADJUSTMENT",
        quantityChange: batch.quantity - oldQty,
        reason: body.reason || `Manual batch adjustment (${batch.batchNumber})`,
        createdAt: new Date().toISOString(),
      });
    }

    writeDatabase(db);
    return NextResponse.json({ batch });
  } catch (error) {
    console.error("PATCH /api/batches/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update batch" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = readDatabase();
    const batch = db.batches.find((b) => b.id === id);

    if (!batch) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    const reservedUnits = reservedUnitsForBatch(db, batch.id);
    if (reservedUnits > 0) {
      return NextResponse.json(
        {
          error: `${reservedUnits} unit(s) of this batch are reserved for pending customer orders and cannot be deleted.`,
          code: "BATCH_RESERVED",
        },
        { status: 409 }
      );
    }

    const product = db.products.find((p) => p.id === batch.productId);
    const nowIso = new Date().toISOString();

    if (batch.quantity > 0) {
      if (!Array.isArray(db.writeOffs)) db.writeOffs = [];
      db.writeOffs.unshift({
        id: `wo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        productId: batch.productId,
        productName: product?.name || "Unknown Product",
        category: product?.category || "Other",
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        quantity: batch.quantity,
        purchasePrice: batch.purchasePrice,
        totalLoss: Number((batch.purchasePrice * batch.quantity).toFixed(2)),
        expiryDate: batch.expiryDate || undefined,
        reason: `Deleted expired batch (${batch.batchNumber})`,
        writtenOffAt: nowIso,
      });

      if (product) {
        db.movements.unshift({
          id: `mov_${Date.now()}`,
          productId: product.id,
          productName: product.name,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          movementType: "ADJUSTMENT",
          quantityChange: -batch.quantity,
          reason: `Deleted expired batch (${batch.batchNumber})`,
          createdAt: nowIso,
        });
      }
    }

    db.batches = db.batches.filter((b) => b.id !== id);

    writeDatabase(db);
    return NextResponse.json({ deleted: true, batchId: id });
  } catch (error) {
    console.error("DELETE /api/batches/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete batch" },
      { status: 500 }
    );
  }
}
