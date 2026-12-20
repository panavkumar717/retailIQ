import { NextRequest, NextResponse } from "next/server";
import { callGeminiJson } from "@/lib/gemini";
import {
  computeSmartSuggestions,
  daysUntilExpiry,
  enrichProducts,
  validateMfdAndExpiry,
} from "@/lib/retail-logic";
import { readDatabaseWithExpiry, reservedUnitsForBatch } from "@/lib/orders";
import { readDatabase, writeDatabase } from "@/lib/store";
import { RetailDatabase } from "@/types/retail";

const ALLOWED_ROUTES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/inventory": "My Inventory",
  "/voice-entry": "Voice Stock Entry",
  "/qr-scanner": "QR Scanner",
  "/bills-sales": "Bills & Sales",
  "/expiry-alerts": "Expiry Alerts",
  "/smart-suggestions": "Smart Suggestions",
  "/promotions": "Promotions",
  "/reports": "Reports",
  "/settings": "Settings",
};

const PRODUCT_UPDATABLE_FIELDS = new Set([
  "name",
  "brand",
  "category",
  "unit",
  "lowStockThreshold",
]);

const BATCH_UPDATABLE_FIELDS = new Set([
  "quantity",
  "purchasePrice",
  "sellingPrice",
  "mrp",
  "manufacturingDate",
  "expiryDate",
]);

const SHOP_UPDATABLE_FIELDS = new Set([
  "name",
  "ownerName",
  "phone",
  "address",
  "whatsappNumber",
  "instagramHandle",
  "facebookPage",
]);

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  brand: "Brand",
  category: "Category",
  unit: "Unit",
  lowStockThreshold: "Low Stock Threshold",
  quantity: "Batch Quantity",
  purchasePrice: "Purchase Price (₹)",
  sellingPrice: "Selling Price (₹)",
  mrp: "MRP (₹)",
  manufacturingDate: "Manufacturing Date",
  expiryDate: "Expiry Date",
  ownerName: "Owner Name",
  phone: "Phone",
  address: "Address",
  whatsappNumber: "WhatsApp Number",
  instagramHandle: "Instagram Handle",
  facebookPage: "Facebook Page",
};

const FORBIDDEN_INTENT_REGEX =
  /\b(delete|remove|drop|wipe|erase|purge|truncate|destroy|reset\s+(?:the\s+)?(?:database|db|all|everything|store|inventory)|clear\s+(?:the\s+)?(?:database|db|all|inventory)|format|rm\s+-rf|run\s+on\s+(?:your|its)\s+own|autonomously|schedule\s+cron|background\s+job)\b/i;

type ActionType = "update_product" | "update_batch" | "update_shop_settings";

interface UpdateChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

interface PendingUpdateProposal {
  actionType: ActionType;
  targetId: string;
  targetLabel: string;
  fields: Record<string, string | number>;
  changes: UpdateChange[];
}

function buildContextSnapshot(db: RetailDatabase) {
  const activeProducts = db.products.filter((p) => !p.deletedAt && !p.isArchived);
  const enriched = enrichProducts(activeProducts, db.batches);

  const productsSummary = enriched.slice(0, 120).map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    unit: p.unit,
    lowStockThreshold: p.lowStockThreshold,
    status: p.status,
    totalQuantity: p.totalQuantity,
    earliestExpiry: p.earliestExpiry,
    batches: p.batches.map((b) => {
      const reserved = reservedUnitsForBatch(db, b.id);
      return {
        batchId: b.id,
        batchNumber: b.batchNumber,
        quantity: b.quantity,
        reservedQuantity: reserved,
        availableQuantity: Math.max(0, b.quantity - reserved),
        purchasePrice: b.purchasePrice,
        sellingPrice: b.sellingPrice,
        mrp: b.mrp,
        manufacturingDate: b.manufacturingDate || null,
        expiryDate: b.expiryDate || null,
        daysUntilExpiry: b.expiryDate ? daysUntilExpiry(b.expiryDate) : null,
      };
    }),
  }));

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todaySales = db.sales.filter((s) => s.saleDate.startsWith(todayPrefix));
  const todayRevenue = todaySales.reduce((sum, s) => sum + s.totalAmount, 0);
  const totalRevenue = db.sales.reduce((sum, s) => sum + s.totalAmount, 0);

  const orders = db.orders || [];
  const pendingOrders = orders.filter((o) => o.status === "PENDING");
  const suggestions = computeSmartSuggestions(db)
    .filter((s) => s.status === "pending")
    .slice(0, 15)
    .map((s) => ({
      productName: s.productName,
      batchNumber: s.batchNumber,
      daysRemaining: s.daysRemaining,
      availableQuantity: s.availableQuantity,
      suggestedDiscountPercent: s.suggestedDiscountPercent,
      suggestedSellingPrice: s.suggestedSellingPrice,
    }));

  return {
    today: todayPrefix,
    shop: {
      name: db.shop.name,
      ownerName: db.shop.ownerName,
      phone: db.shop.phone,
      address: db.shop.address,
      whatsappNumber: db.shop.whatsappNumber || "",
      instagramHandle: db.shop.instagramHandle || "",
      facebookPage: db.shop.facebookPage || "",
    },
    stats: {
      activeProductCount: activeProducts.length,
      totalBatches: db.batches.length,
      lowStockCount: enriched.filter((p) => p.status === "low_stock").length,
      outOfStockCount: enriched.filter((p) => p.status === "out_of_stock").length,
      expiringSoonCount: enriched.filter((p) => p.status === "expiring_soon").length,
      expiredCount: enriched.filter((p) => p.status === "expired").length,
      todaySalesCount: todaySales.length,
      todayRevenue,
      totalSalesCount: db.sales.length,
      totalRevenue,
      pendingOrdersCount: pendingOrders.length,
      totalOrdersCount: orders.length,
      campaignsCount: db.campaigns.length,
      combosCount: (db.combos || []).length,
    },
    products: productsSummary,
    recentSales: db.sales.slice(0, 10).map((s) => ({
      id: s.id,
      saleDate: s.saleDate,
      totalAmount: s.totalAmount,
      paymentMethod: s.paymentMethod,
      source: s.source,
      items: s.items.map((i) => `${i.productName} x${i.quantity}`),
    })),
    recentOrders: orders.slice(0, 10).map((o) => ({
      id: o.id,
      customerName: o.customerName,
      status: o.status,
      totalAmount: o.totalAmount,
      totalItems: o.totalItems,
      createdAt: o.createdAt,
      expiresAt: o.expiresAt,
    })),
    pendingDiscountSuggestions: suggestions,
    availableRoutes: ALLOWED_ROUTES,
  };
}

function validateAndBuildProposal(
  db: RetailDatabase,
  rawProposal: Record<string, unknown>
):
  | { ok: true; proposal: PendingUpdateProposal }
  | { ok: false; error: string } {
  const actionType = rawProposal.actionType;
  const targetId =
    typeof rawProposal.targetId === "string" ? rawProposal.targetId.trim() : "";
  const rawFields =
    rawProposal.fields && typeof rawProposal.fields === "object"
      ? (rawProposal.fields as Record<string, unknown>)
      : null;

  if (!rawFields || Object.keys(rawFields).length === 0) {
    return {
      ok: false,
      error: "No valid fields were specified for the update.",
    };
  }

  if (actionType === "update_product") {
    const product = db.products.find(
      (p) =>
        !p.deletedAt &&
        !p.isArchived &&
        (p.id === targetId ||
          p.name.trim().toLowerCase() === targetId.toLowerCase())
    );
    if (!product) {
      return {
        ok: false,
        error: `Could not locate an active product matching "${targetId}".`,
      };
    }

    const sanitizedFields: Record<string, string | number> = {};
    const changes: UpdateChange[] = [];

    for (const [key, val] of Object.entries(rawFields)) {
      if (!PRODUCT_UPDATABLE_FIELDS.has(key)) {
        return {
          ok: false,
          error: `Field "${key}" cannot be modified by the assistant.`,
        };
      }
      if (key === "lowStockThreshold") {
        const n = Number(val);
        if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
          return {
            ok: false,
            error: "Low stock threshold must be a whole number >= 0.",
          };
        }
        sanitizedFields[key] = n;
        changes.push({
          field: key,
          label: FIELD_LABELS[key] || key,
          from: String(product.lowStockThreshold),
          to: String(n),
        });
      } else {
        const strVal = typeof val === "string" ? val.trim() : "";
        if ((key === "name" || key === "category") && !strVal) {
          return {
            ok: false,
            error: `${FIELD_LABELS[key] || key} cannot be empty.`,
          };
        }
        const currentVal = String(
          (product as unknown as Record<string, unknown>)[key] ?? ""
        );
        sanitizedFields[key] = strVal;
        changes.push({
          field: key,
          label: FIELD_LABELS[key] || key,
          from: currentVal || "(empty)",
          to: strVal || "(empty)",
        });
      }
    }

    return {
      ok: true,
      proposal: {
        actionType: "update_product",
        targetId: product.id,
        targetLabel: `${product.name}${product.brand ? ` (${product.brand})` : ""}`,
        fields: sanitizedFields,
        changes,
      },
    };
  }

  if (actionType === "update_batch") {
    let batch = db.batches.find(
      (b) =>
        b.id === targetId ||
        b.batchNumber.toLowerCase() === targetId.toLowerCase()
    );

    if (!batch) {
      // Allow resolving by productId if that product has a single batch
      const product = db.products.find(
        (p) =>
          !p.deletedAt &&
          !p.isArchived &&
          (p.id === targetId ||
            p.name.trim().toLowerCase() === targetId.toLowerCase())
      );
      if (product) {
        const prodBatches = db.batches.filter((b) => b.productId === product.id);
        if (prodBatches.length === 1) {
          batch = prodBatches[0];
        } else if (prodBatches.length > 1) {
          const list = prodBatches
            .map(
              (b) =>
                `${b.batchNumber} (qty: ${b.quantity}, exp: ${b.expiryDate || "none"})`
            )
            .join(", ");
          return {
            ok: false,
            error: `"${product.name}" has multiple batches: ${list}. Please specify which batch number you want to update.`,
          };
        }
      }
    }

    if (!batch) {
      return {
        ok: false,
        error: `Could not locate batch matching "${targetId}".`,
      };
    }

    const product = db.products.find((p) => p.id === batch.productId);
    const sanitizedFields: Record<string, string | number> = {};
    const changes: UpdateChange[] = [];

    let nextSell = batch.sellingPrice;
    let nextMrp = batch.mrp;
    let nextMfd = batch.manufacturingDate;
    let nextExp = batch.expiryDate;

    for (const [key, val] of Object.entries(rawFields)) {
      if (!BATCH_UPDATABLE_FIELDS.has(key)) {
        return {
          ok: false,
          error: `Field "${key}" cannot be modified by the assistant.`,
        };
      }

      if (key === "quantity") {
        const qty = Number(val);
        if (!Number.isFinite(qty) || qty < 0 || !Number.isInteger(qty)) {
          return {
            ok: false,
            error: "Batch quantity must be a whole number >= 0.",
          };
        }
        const reserved = reservedUnitsForBatch(db, batch.id);
        if (qty < reserved) {
          return {
            ok: false,
            error: `${reserved} unit(s) of batch ${batch.batchNumber} are reserved for pending customer orders. Quantity cannot be lower than ${reserved}.`,
          };
        }
        sanitizedFields[key] = qty;
        changes.push({
          field: key,
          label: FIELD_LABELS[key],
          from: String(batch.quantity),
          to: String(qty),
        });
      } else if (
        key === "purchasePrice" ||
        key === "sellingPrice" ||
        key === "mrp"
      ) {
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) {
          return {
            ok: false,
            error: `${FIELD_LABELS[key]} must be a number >= 0.`,
          };
        }
        const rounded = Number(num.toFixed(2));
        if (key === "sellingPrice") nextSell = rounded;
        if (key === "mrp") nextMrp = rounded;
        const currentVal = Number(
          (batch as unknown as Record<string, unknown>)[key] ?? 0
        );
        sanitizedFields[key] = rounded;
        changes.push({
          field: key,
          label: FIELD_LABELS[key],
          from: `₹${currentVal}`,
          to: `₹${rounded}`,
        });
      } else if (key === "manufacturingDate" || key === "expiryDate") {
        const strDate = typeof val === "string" ? val.trim() : "";
        if (key === "manufacturingDate") nextMfd = strDate;
        if (key === "expiryDate") nextExp = strDate;
        const currentVal = String(
          (batch as unknown as Record<string, unknown>)[key] ?? ""
        );
        sanitizedFields[key] = strDate;
        changes.push({
          field: key,
          label: FIELD_LABELS[key],
          from: currentVal || "(none)",
          to: strDate || "(none)",
        });
      }
    }

    if (nextMrp > 0 && nextSell > nextMrp) {
      return {
        ok: false,
        error: `Selling price (₹${nextSell}) cannot be greater than MRP (₹${nextMrp}).`,
      };
    }

    const dateErr = validateMfdAndExpiry(nextMfd, nextExp);
    if (dateErr) {
      return { ok: false, error: dateErr };
    }

    return {
      ok: true,
      proposal: {
        actionType: "update_batch",
        targetId: batch.id,
        targetLabel: `${product?.name || "Product"} — Batch ${batch.batchNumber}`,
        fields: sanitizedFields,
        changes,
      },
    };
  }

  if (actionType === "update_shop_settings") {
    const sanitizedFields: Record<string, string | number> = {};
    const changes: UpdateChange[] = [];

    for (const [key, val] of Object.entries(rawFields)) {
      if (!SHOP_UPDATABLE_FIELDS.has(key)) {
        return {
          ok: false,
          error: `Setting "${key}" cannot be modified by the assistant.`,
        };
      }
      const strVal = typeof val === "string" ? val.trim() : "";
      if (key === "name" && !strVal) {
        return { ok: false, error: "Shop name cannot be empty." };
      }
      const currentVal = String(
        (db.shop as unknown as Record<string, unknown>)[key] ?? ""
      );
      sanitizedFields[key] = strVal;
      changes.push({
        field: key,
        label: FIELD_LABELS[key] || key,
        from: currentVal || "(empty)",
        to: strVal || "(empty)",
      });
    }

    return {
      ok: true,
      proposal: {
        actionType: "update_shop_settings",
        targetId: "shop",
        targetLabel: `Shop Settings (${db.shop.name})`,
        fields: sanitizedFields,
        changes,
      },
    };
  }

  return {
    ok: false,
    error: "Assistant only supports single-record updates on products, batches, or shop settings.",
  };
}

function applyConfirmedUpdate(
  proposal: PendingUpdateProposal
): { ok: true; summary: string } | { ok: false; error: string } {
  const db = readDatabase();
  const validated = validateAndBuildProposal(db, {
    actionType: proposal.actionType,
    targetId: proposal.targetId,
    fields: proposal.fields,
  });

  if (!validated.ok) {
    return validated;
  }

  const clean = validated.proposal;
  const now = new Date().toISOString();

  if (clean.actionType === "update_product") {
    const product = db.products.find((p) => p.id === clean.targetId);
    if (!product) {
      return { ok: false, error: "Product no longer exists." };
    }
    for (const [key, val] of Object.entries(clean.fields)) {
      if (key === "lowStockThreshold") {
        product.lowStockThreshold = Number(val);
      } else if (key === "name") {
        product.name = String(val);
      } else if (key === "brand") {
        product.brand = String(val);
      } else if (key === "category") {
        product.category = String(val);
      } else if (key === "unit") {
        product.unit = String(val);
      }
    }
    product.updatedAt = now;
    writeDatabase(db);
    return {
      ok: true,
      summary: `Updated ${clean.targetLabel}: ${clean.changes
        .map((c) => `${c.label} (${c.from} → ${c.to})`)
        .join(", ")}.`,
    };
  }

  if (clean.actionType === "update_batch") {
    const batch = db.batches.find((b) => b.id === clean.targetId);
    if (!batch) {
      return { ok: false, error: "Batch no longer exists." };
    }
    const product = db.products.find((p) => p.id === batch.productId);
    const oldQty = batch.quantity;

    for (const [key, val] of Object.entries(clean.fields)) {
      if (key === "quantity") batch.quantity = Number(val);
      if (key === "purchasePrice") batch.purchasePrice = Number(val);
      if (key === "sellingPrice") batch.sellingPrice = Number(val);
      if (key === "mrp") batch.mrp = Number(val);
      if (key === "manufacturingDate") batch.manufacturingDate = String(val);
      if (key === "expiryDate") batch.expiryDate = String(val);
    }

    batch.discountPercent =
      batch.mrp > 0 && batch.sellingPrice < batch.mrp
        ? Number(
            (((batch.mrp - batch.sellingPrice) / batch.mrp) * 100).toFixed(2)
          )
        : 0;

    if (batch.quantity !== oldQty && product) {
      db.movements.unshift({
        id: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        productName: product.name,
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        movementType: "ADJUSTMENT",
        quantityChange: batch.quantity - oldQty,
        reason: `Assistant confirmed adjustment (${batch.batchNumber})`,
        createdAt: now,
      });
    }

    writeDatabase(db);
    return {
      ok: true,
      summary: `Updated ${clean.targetLabel}: ${clean.changes
        .map((c) => `${c.label} (${c.from} → ${c.to})`)
        .join(", ")}.`,
    };
  }

  if (clean.actionType === "update_shop_settings") {
    for (const [key, val] of Object.entries(clean.fields)) {
      if (key === "name") db.shop.name = String(val);
      if (key === "ownerName") db.shop.ownerName = String(val);
      if (key === "phone") db.shop.phone = String(val);
      if (key === "address") db.shop.address = String(val);
      if (key === "whatsappNumber") db.shop.whatsappNumber = String(val);
      if (key === "instagramHandle") db.shop.instagramHandle = String(val);
      if (key === "facebookPage") db.shop.facebookPage = String(val);
    }
    writeDatabase(db);
    return {
      ok: true,
      summary: `Updated shop settings: ${clean.changes
        .map((c) => `${c.label} (${c.from} → ${c.to})`)
        .join(", ")}.`,
    };
  }

  return { ok: false, error: "Unsupported update action." };
}

function localFallbackLookup(db: RetailDatabase, query: string) {
  const q = query.trim().toLowerCase();
  const activeProducts = db.products.filter((p) => !p.deletedAt && !p.isArchived);
  const enriched = enrichProducts(activeProducts, db.batches);

  if (/\b(expir|expiry|expired)\b/.test(q)) {
    const matches = enriched.filter(
      (p) => p.status === "expiring_soon" || p.status === "expired"
    );
    return {
      mode: "answer",
      reply:
        matches.length > 0
          ? `Found ${matches.length} product(s) that are expired or expiring soon.`
          : "No products are currently expired or expiring soon.",
      links: [{ label: "Open Expiry Alerts", href: "/expiry-alerts" }],
      matchedItems: matches.slice(0, 8).map((p) => ({
        name: p.name,
        quantity: p.totalQuantity,
        unit: p.unit,
        expiryDate: p.earliestExpiry || undefined,
        status: p.status,
      })),
    };
  }

  if (/\b(low\s*stock|out\s*of\s*stock|shortage)\b/.test(q)) {
    const matches = enriched.filter(
      (p) => p.status === "low_stock" || p.status === "out_of_stock"
    );
    return {
      mode: "answer",
      reply:
        matches.length > 0
          ? `Found ${matches.length} low-stock or out-of-stock item(s).`
          : "All active products are currently above their low-stock thresholds.",
      links: [{ label: "Open My Inventory", href: "/inventory" }],
      matchedItems: matches.slice(0, 8).map((p) => ({
        name: p.name,
        quantity: p.totalQuantity,
        unit: p.unit,
        status: p.status,
      })),
    };
  }

  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const matches = enriched.filter((p) => {
    const hay = `${p.name} ${p.brand} ${p.category} ${p.barcode || ""} ${p.batches
      .map((b) => b.batchNumber)
      .join(" ")}`.toLowerCase();
    return tokens.some((tok) => hay.includes(tok));
  });

  return {
    mode: "answer",
    reply:
      matches.length > 0
        ? `Found ${matches.length} matching inventory item(s) for "${query.trim()}".`
        : `No matching inventory items were found for "${query.trim()}".`,
    links: [{ label: "Open My Inventory", href: "/inventory" }],
    matchedItems: matches.slice(0, 8).map((p) => ({
      name: p.name,
      batchNumber: p.batches[0]?.batchNumber,
      quantity: p.totalQuantity,
      unit: p.unit,
      sellingPrice: p.batches[0]?.sellingPrice,
      expiryDate: p.earliestExpiry || undefined,
      status: p.status,
    })),
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      message?: string;
      history?: Array<{ role: "user" | "assistant"; text: string }>;
      confirmUpdate?: PendingUpdateProposal;
    };

    // Explicit user-confirmed single-record update path ONLY
    if (body.confirmUpdate) {
      const applied = applyConfirmedUpdate(body.confirmUpdate);
      if (!applied.ok) {
        return NextResponse.json(
          { mode: "error", reply: applied.error },
          { status: 400 }
        );
      }
      return NextResponse.json({
        mode: "updated",
        reply: applied.summary,
        links: [{ label: "Open My Inventory", href: "/inventory" }],
      });
    }

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 }
      );
    }

    // Hard server-side guardrail against destructive or autonomous requests
    if (FORBIDDEN_INTENT_REGEX.test(message)) {
      return NextResponse.json({
        mode: "refused",
        reply:
          "I cannot delete records, clear/reset the database, or run autonomous/background tasks. I can only help you locate/retrieve store data and prepare single-record updates that you explicitly confirm.",
        links: [],
        matchedItems: [],
      });
    }

    const db = readDatabaseWithExpiry();
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(localFallbackLookup(db, message));
    }

    const snapshot = buildContextSnapshot(db);
    const recentHistory = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((h) => `${h.role === "user" ? "Shopkeeper" : "Assistant"}: ${h.text}`)
          .join("\n")
      : "";

    const prompt = `You are Retail IQ Assistant, a strictly scoped inventory & store helper for a shopkeeper.

STRICT SECURITY & SCOPE RULES:
1. You ONLY provide information, locate/retrieve store records, and propose SINGLE-RECORD updates on whitelisted fields.
2. You MUST NEVER delete anything, reset/wipe/clear the database, archive products, cancel/create orders, perform bulk multi-record mutations, or claim to run tasks autonomously in the background. If asked to do any of those, set "intent": "refuse" and politely explain your scope.
3. Only state facts, numbers, batch numbers, dates, and prices that exist in the LIVE STORE DATA below. Never invent records.
4. For updates, you do NOT apply changes yourself — return "intent": "propose_update" with a single "updateProposal" so the shopkeeper can review and click Confirm.
   Allowed updateProposal actionTypes & fields:
   - "update_product": targetId = product id (from data), fields subset of ["name", "brand", "category", "unit", "lowStockThreshold"]
   - "update_batch": targetId = batchId (from data), fields subset of ["quantity", "purchasePrice", "sellingPrice", "mrp", "manufacturingDate", "expiryDate"]
   - "update_shop_settings": targetId = "shop", fields subset of ["name", "ownerName", "phone", "address", "whatsappNumber", "instagramHandle", "facebookPage"]
   If a product has multiple batches and the user asks to update batch quantity/price/expiry without specifying which batch, set "intent": "answer" and list the batch numbers so they can pick one.
5. For "links", only include relevant routes from availableRoutes keys (e.g. "/inventory", "/expiry-alerts", "/bills-sales", "/smart-suggestions", "/voice-entry", "/qr-scanner", "/promotions", "/reports", "/settings").

LIVE STORE DATA (JSON):
${JSON.stringify(snapshot)}

${recentHistory ? `RECENT CHAT:\n${recentHistory}\n` : ""}
SHOPKEEPER MESSAGE: "${message}"

Return ONLY valid JSON matching this schema:
{
  "intent": "answer" | "propose_update" | "refuse",
  "reply": string,
  "links": [{ "label": string, "href": string }],
  "matchedItems": [
    {
      "name": string,
      "batchNumber": string | null,
      "quantity": number | null,
      "unit": string | null,
      "sellingPrice": number | null,
      "expiryDate": string | null,
      "status": string | null
    }
  ],
  "updateProposal": {
    "actionType": "update_product" | "update_batch" | "update_shop_settings",
    "targetId": string,
    "fields": object
  } | null
}`;

    const aiRes = await callGeminiJson(apiKey, [{ text: prompt }], 0.1);
    if (!aiRes.ok) {
      return NextResponse.json(localFallbackLookup(db, message));
    }

    const ai = (aiRes.data || {}) as Record<string, unknown>;
    const intent =
      ai.intent === "propose_update" || ai.intent === "refuse"
        ? ai.intent
        : "answer";

    const reply =
      typeof ai.reply === "string" && ai.reply.trim()
        ? ai.reply.trim()
        : "Here is what I found in your Retail IQ store data.";

    const links = Array.isArray(ai.links)
      ? ai.links
          .filter(
            (l): l is { label: string; href: string } =>
              Boolean(l) &&
              typeof l === "object" &&
              typeof (l as { href?: unknown }).href === "string" &&
              Boolean(ALLOWED_ROUTES[(l as { href: string }).href])
          )
          .slice(0, 4)
      : [];

    const matchedItems = Array.isArray(ai.matchedItems)
      ? ai.matchedItems.slice(0, 10)
      : [];

    if (intent === "refuse") {
      return NextResponse.json({
        mode: "refused",
        reply,
        links: [],
        matchedItems: [],
      });
    }

    if (
      intent === "propose_update" &&
      ai.updateProposal &&
      typeof ai.updateProposal === "object"
    ) {
      const validated = validateAndBuildProposal(
        db,
        ai.updateProposal as Record<string, unknown>
      );
      if (!validated.ok) {
        return NextResponse.json({
          mode: "answer",
          reply: validated.error,
          links,
          matchedItems,
        });
      }

      return NextResponse.json({
        mode: "confirm_update",
        reply: `Please review and confirm this update for ${validated.proposal.targetLabel}:`,
        links,
        matchedItems,
        pendingUpdate: validated.proposal,
      });
    }

    return NextResponse.json({
      mode: "answer",
      reply,
      links,
      matchedItems,
    });
  } catch (error) {
    console.error("POST /api/assistant error:", error);
    return NextResponse.json(
      { error: "Assistant failed to process your request." },
      { status: 500 }
    );
  }
}
