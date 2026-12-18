import { NextRequest, NextResponse } from "next/server";
import { computeSmartSuggestions } from "@/lib/retail-logic";
import { readDatabase, writeDatabase } from "@/lib/store";

export async function GET() {
  try {
    const db = readDatabase();
    const suggestions = computeSmartSuggestions(db);
    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("GET /api/suggestions error:", error);
    return NextResponse.json(
      { error: "Failed to compute smart suggestions" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { batchId, discountPercent, newSellingPrice, confirmBelowCost } =
      (await request.json()) as {
        batchId: string;
        discountPercent?: number;
        newSellingPrice?: number;
        confirmBelowCost?: boolean;
      };

    if (!batchId) {
      return NextResponse.json(
        { error: "Batch ID is required" },
        { status: 400 }
      );
    }

    const db = readDatabase();
    const batch = db.batches.find((b) => b.id === batchId);
    if (!batch) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    const basePrice = batch.mrp > 0 ? batch.mrp : batch.sellingPrice;
    let finalPrice = batch.sellingPrice;
    let finalDiscount = 0;

    const parsedSell =
      newSellingPrice !== undefined && newSellingPrice !== null
        ? Number(newSellingPrice)
        : NaN;
    const parsedDiscount =
      discountPercent !== undefined && discountPercent !== null
        ? Number(discountPercent)
        : NaN;

    if (Number.isFinite(parsedSell) && parsedSell >= 0) {
      finalPrice = Number(parsedSell.toFixed(2));
      finalDiscount =
        basePrice > 0
          ? Number(Math.max(0, ((basePrice - finalPrice) / basePrice) * 100).toFixed(2))
          : 0;
    } else if (Number.isFinite(parsedDiscount) && parsedDiscount >= 0 && parsedDiscount <= 100) {
      finalDiscount = Number(parsedDiscount.toFixed(2));
      finalPrice = Number((basePrice * (1 - finalDiscount / 100)).toFixed(2));
    } else {
      return NextResponse.json(
        { error: "Provide a valid discount percentage (0–100%) or selling price." },
        { status: 400 }
      );
    }

    if (batch.mrp > 0 && finalPrice > batch.mrp) {
      return NextResponse.json(
        { error: "Selling price cannot be greater than MRP" },
        { status: 400 }
      );
    }

    if (finalPrice < batch.purchasePrice && !confirmBelowCost) {
      return NextResponse.json(
        {
          requiresConfirmation: true,
          warning: `Warning: New selling price (₹${finalPrice}) is below your purchase price (₹${batch.purchasePrice}). Confirm to apply anyway.`,
          finalPrice,
          finalDiscount,
        },
        { status: 200 }
      );
    }

    batch.sellingPrice = finalPrice;
    batch.discountPercent = finalDiscount;
    writeDatabase(db);

    return NextResponse.json({ applied: true, batch });
  } catch (error) {
    console.error("POST /api/suggestions error:", error);
    return NextResponse.json(
      { error: "Failed to apply discount" },
      { status: 500 }
    );
  }
}
