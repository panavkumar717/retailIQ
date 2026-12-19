import { NextResponse } from "next/server";
import { daysUntilExpiry, enrichProducts, getReservedByBatch, isCampaignActiveToday } from "@/lib/retail-logic";
import { readDatabaseWithExpiry } from "@/lib/orders";

export async function GET() {
  try {
    // Lazy expiry: overdue pending orders release their reservations before we compute availability.
    const db = readDatabaseWithExpiry();
    const reserved = getReservedByBatch(db);
    const freeQty = (b: { id: string; quantity: number }) =>
      Math.max(0, b.quantity - (reserved.get(b.id) || 0));
    const activeProducts = db.products.filter((p) => !p.isArchived && !p.deletedAt);
    const enriched = enrichProducts(activeProducts, db.batches);

    const catalogItems = enriched
      .map((prod) => {
        // Available = physical - reserved, excluding expired batches.
        const sellableBatches = prod.batches.filter(
          (b) => freeQty(b) > 0 && daysUntilExpiry(b.expiryDate) >= 0
        );
        if (sellableBatches.length === 0) return null;

        const activeBatch = sellableBatches[0];
        const totalAvailable = sellableBatches.reduce((s, b) => s + freeQty(b), 0);
        const mrp = activeBatch.mrp > 0 ? activeBatch.mrp : activeBatch.sellingPrice;
        const sellingPrice = activeBatch.sellingPrice;
        const discountPercent =
          mrp > 0 && sellingPrice < mrp
            ? Number((((mrp - sellingPrice) / mrp) * 100).toFixed(0))
            : Math.round(activeBatch.discountPercent || 0);

        return {
          id: prod.id,
          name: prod.name,
          brand: prod.brand,
          category: prod.category,
          unit: prod.unit,
          imageUrl: prod.imageUrl || "",
          availableQuantity: totalAvailable,
          sellingPrice,
          mrp,
          discountPercent,
          inStock: totalAvailable > 0,
        };
      })
      .filter(Boolean);

    const availableByProduct = new Map(
      catalogItems.map((i) => [i!.id, i!.availableQuantity] as const)
    );
    const combos = (db.combos || [])
      .filter((c) => c.isActive)
      .map((c) => ({
        ...c,
        // How many complete sets can currently be reserved.
        availableSets: Math.min(
          ...c.items.map((it) =>
            Math.floor((availableByProduct.get(it.productId) || 0) / Math.max(1, it.quantity))
          )
        ),
      }));

    const discountedItems = catalogItems.filter(
      (item) => item && item.discountPercent > 0
    );

    return NextResponse.json({
      shop: {
        name: db.shop.name,
        businessType: db.shop.businessType,
        phone: db.shop.phone,
        address: db.shop.address,
        whatsappNumber: db.shop.whatsappNumber || db.shop.phone,
        instagramHandle: db.shop.instagramHandle || "",
        facebookPage: db.shop.facebookPage || "",
        timezone: db.shop.timezone || "Asia/Kolkata",
      },
      combos,
      campaigns: db.campaigns.filter((c) => isCampaignActiveToday(c, db.shop.timezone || "Asia/Kolkata")),
      discountedItems,
      items: catalogItems,
    });
  } catch (error) {
    console.error("GET /api/storefront error:", error);
    return NextResponse.json(
      { error: "Failed to load customer storefront" },
      { status: 500 }
    );
  }
}
