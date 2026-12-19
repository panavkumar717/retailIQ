import { NextRequest, NextResponse } from "next/server";
import { readDatabase, writeDatabase } from "@/lib/store";
import { daysUntilExpiry } from "@/lib/retail-logic";
import { ComboOffer, ComboOfferItem } from "@/types/retail";

export async function GET() {
  const db = readDatabase();
  return NextResponse.json({ combos: db.combos || [] });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, items, comboPrice, note, confirmBelowCost } = body as {
      name: string;
      items: Array<{ productId: string; quantity: number }>;
      comboPrice: number;
      note?: string;
      confirmBelowCost?: boolean;
    };

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: "Combo offer name is required." },
        { status: 400 }
      );
    }
    if (!Array.isArray(items) || items.length < 2) {
      return NextResponse.json(
        { error: "Select at least 2 products for a combo offer." },
        { status: 400 }
      );
    }
    if (typeof comboPrice !== "number" || Number.isNaN(comboPrice) || comboPrice < 0) {
      return NextResponse.json(
        { error: "Enter a valid combo price." },
        { status: 400 }
      );
    }

    const db = readDatabase();
    const resolvedItems: ComboOfferItem[] = [];
    let regularTotal = 0;
    let costTotal = 0;

    for (const line of items) {
      const prod = db.products.find((p) => p.id === line.productId && !p.isArchived);
      if (!prod) continue;
      const qty = Math.max(1, Math.floor(Number(line.quantity) || 1));
      const candidateBatches = db.batches
        .filter((b) => b.productId === prod.id && b.quantity > 0 && daysUntilExpiry(b.expiryDate) >= 0)
        .sort((a, b) => daysUntilExpiry(a.expiryDate) - daysUntilExpiry(b.expiryDate));
      const batch =
        candidateBatches[0] ||
        db.batches.find((b) => b.productId === prod.id && b.quantity > 0) ||
        db.batches.find((b) => b.productId === prod.id);
      const unitPrice = batch ? batch.sellingPrice : 0;
      const purchasePrice = batch ? batch.purchasePrice : 0;
      regularTotal += unitPrice * qty;
      costTotal += purchasePrice * qty;
      resolvedItems.push({
        productId: prod.id,
        productName: prod.name,
        quantity: qty,
        unitPrice,
      });
    }

    if (resolvedItems.length < 2) {
      return NextResponse.json(
        { error: "Please select at least 2 valid products." },
        { status: 400 }
      );
    }

    regularTotal = Number(regularTotal.toFixed(2));
    costTotal = Number(costTotal.toFixed(2));
    const finalComboPrice = Number(comboPrice.toFixed(2));
    if (regularTotal > 0 && finalComboPrice > regularTotal) {
      return NextResponse.json(
        { error: "Combo offer price cannot exceed the regular total." },
        { status: 400 }
      );
    }
    if (costTotal > 0 && finalComboPrice < costTotal && !confirmBelowCost) {
      return NextResponse.json(
        {
          requiresConfirmation: true,
          warning: `Warning: Combo price (₹${finalComboPrice}) is below combined purchase cost (₹${costTotal}). Confirm to save anyway.`,
          costTotal,
          finalComboPrice,
        },
        { status: 200 }
      );
    }
    const savings = Number(Math.max(0, regularTotal - finalComboPrice).toFixed(2));

    const combo: ComboOffer = {
      id: `combo_${Date.now()}`,
      name: name.trim(),
      items: resolvedItems,
      regularTotal,
      comboPrice: finalComboPrice,
      savings,
      note: note?.trim() || undefined,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.combos)) {
      db.combos = [];
    }
    db.combos.unshift(combo);
    writeDatabase(db);

    return NextResponse.json({ combo }, { status: 201 });
  } catch (error) {
    console.error("POST /api/combos error:", error);
    return NextResponse.json(
      { error: "Failed to save combo offer" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Combo ID is required" }, { status: 400 });
  }
  const db = readDatabase();
  db.combos = (db.combos || []).filter((c) => c.id !== id);
  writeDatabase(db);
  return NextResponse.json({ deleted: true });
}
