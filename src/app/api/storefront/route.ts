import { NextResponse } from "next/server";
import { daysUntilExpiry, enrichProducts } from "@/lib/retail-logic";
import { readDatabase } from "@/lib/store";

export async function GET() {
  try {
    const db = readDatabase();
    const activeProducts = db.products.filter((p) => !p.isArchived && !p.deletedAt);
    const enriched = enrichProducts(activeProducts, db.batches);

    const catalogItems = enriched
      .map((prod) => {
        const sellableBatches = prod.batches.filter(
          (b) => b.quantity > 0 && daysUntilExpiry(b.expiryDate) >= 0
        );
        if (sellableBatches.length === 0) return null;

        const activeBatch = sellableBatches[0];
        const totalAvailable = sellableBatches.reduce((s, b) => s + b.quantity, 0);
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
      },
      combos: (db.combos || []).filter((c) => c.isActive),
      campaigns: db.campaigns.filter((c) => c.status !== "draft"),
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
