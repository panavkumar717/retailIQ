"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  Package,
  Archive,
  Edit3,
  QrCode,
  X,
  Download,
  Trash2,
  RotateCcw,
  ImagePlus,
  ClipboardList,
  Layers,
  Clock,
  AlertTriangle,
  Boxes,
} from "lucide-react";
import QRCode from "qrcode";
import { ProductWithBatches, InventoryBatch } from "@/types/retail";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";
import { InventoryOrdersSection } from "@/components/InventoryOrdersSection";
import { ActionMenu, ActionMenuItem } from "@/components/ui/ActionMenu";
import { ReservationDetailsModal } from "@/components/ReservationDetailsModal";
import { AddProductModal } from "@/components/AddProductModal";

const CATEGORIES = [
  "Biscuits & Snacks",
  "Dairy & Bakery",
  "Staples",
  "Beverages",
  "Personal Care",
  "Household",
  "Medicines",
  "Other",
];

type StockView = "active" | "all" | "expired" | "archived" | "reserved" | "low_available";

const STOCK_VIEWS: { id: StockView; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "all", label: "All" },
  { id: "low_available", label: "Low Stock" },
  { id: "reserved", label: "Reserved" },
  { id: "expired", label: "Expired" },
  { id: "archived", label: "Archived" },
];

const EXPIRY_FILTERS = [
  { id: "all", label: "All Expiry" },
  { id: "expiring_7", label: "≤ 7 Days" },
  { id: "expiring_30", label: "≤ 30 Days" },
  { id: "expired", label: "Has Expired" },
  { id: "low_stock", label: "Low / Out" },
];

function daysLeft(dateStr: string) {
  if (!dateStr) return 9999;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const e = new Date(dateStr);
  e.setHours(0, 0, 0, 0);
  return Math.ceil((e.getTime() - t.getTime()) / (1000 * 60 * 60 * 24));
}

function formatINR(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export default function InventoryPage() {
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [expiryFilter, setExpiryFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const [stockView, setStockView] = useState<StockView>("active");
  const [tab, setTab] = useState<"products" | "orders">("products");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reservationProduct, setReservationProduct] = useState<ProductWithBatches | null>(null);
  const [actionError, setActionError] = useState("");

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductWithBatches | null>(null);
  const [editingBatch, setEditingBatch] = useState<InventoryBatch | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<ProductWithBatches | null>(null);
  const [qrPreview, setQrPreview] = useState<{
    batch: InventoryBatch;
    productName: string;
    dataUrl: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const query = showDeleted
        ? "/api/products?deleted=true"
        : `/api/products?archived=${showArchived || stockView !== "active"}`;
      const res = await fetch(query);
      const json = await res.json();
      setProducts(json.products || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [showArchived, showDeleted, stockView]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const filtered = useMemo(() => {
    const viewAdjusted = products
      .map((p): ProductWithBatches | null => {
        if (!showDeleted && stockView === "active") {
          if (p.isArchived) return null;
          const activeBatches = p.batches.filter((b) => daysLeft(b.expiryDate) >= 0);
          if (p.batches.length > 0 && activeBatches.length === 0) return null;
          const totalQuantity = activeBatches.reduce((sum, b) => sum + b.quantity, 0);
          const reservedQuantity = activeBatches.reduce(
            (sum, b) => sum + (b.reservedQuantity || 0),
            0
          );
          const availableQuantity = activeBatches.reduce(
            (sum, b) =>
              sum + (b.availableQuantity ?? Math.max(0, b.quantity - (b.reservedQuantity || 0))),
            0
          );
          const earliestExpiry =
            activeBatches
              .filter((b) => b.quantity > 0 && b.expiryDate)
              .map((b) => b.expiryDate)
              .sort()[0] || "";
          const status: ProductWithBatches["status"] =
            availableQuantity <= 0
              ? "out_of_stock"
              : activeBatches.some(
                  (b) => b.quantity > 0 && daysLeft(b.expiryDate) >= 0 && daysLeft(b.expiryDate) <= 7
                )
              ? "expiring_soon"
              : availableQuantity <= p.lowStockThreshold
              ? "low_stock"
              : "in_stock";
          return {
            ...p,
            batches: activeBatches,
            totalQuantity,
            reservedQuantity,
            availableQuantity,
            earliestExpiry,
            status,
          };
        }

        if (!showDeleted && stockView === "expired") {
          const expiredBatches = p.batches.filter(
            (b) => b.quantity > 0 && daysLeft(b.expiryDate) < 0
          );
          if (expiredBatches.length === 0) return null;
          const totalQuantity = expiredBatches.reduce((sum, b) => sum + b.quantity, 0);
          const reservedQuantity = expiredBatches.reduce(
            (sum, b) => sum + (b.reservedQuantity || 0),
            0
          );
          const availableQuantity = expiredBatches.reduce(
            (sum, b) =>
              sum + (b.availableQuantity ?? Math.max(0, b.quantity - (b.reservedQuantity || 0))),
            0
          );
          const earliestExpiry =
            expiredBatches
              .filter((b) => b.expiryDate)
              .map((b) => b.expiryDate)
              .sort()[0] || "";
          return {
            ...p,
            batches: expiredBatches,
            totalQuantity,
            reservedQuantity,
            availableQuantity,
            earliestExpiry,
            status: "expired",
          };
        }

        return p;
      })
      .filter((p): p is ProductWithBatches => p !== null);

    return viewAdjusted.filter((p) => {
      if (!showDeleted) {
        const available = p.availableQuantity ?? p.totalQuantity;
        if (stockView === "archived" && !p.isArchived) return false;
        if (stockView === "reserved" && (p.reservedQuantity || 0) <= 0) return false;
        if (stockView === "low_available") {
          if (p.isArchived || available > p.lowStockThreshold) return false;
        }
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.barcode || "").toLowerCase().includes(q);
        if (!match) return false;
      }

      if (categoryFilter !== "All" && p.category !== categoryFilter) {
        return false;
      }

      if (expiryFilter === "expiring_7") {
        return p.batches.some(
          (b) => b.quantity > 0 && daysLeft(b.expiryDate) >= 0 && daysLeft(b.expiryDate) <= 7
        );
      }
      if (expiryFilter === "expiring_30") {
        return p.batches.some(
          (b) => b.quantity > 0 && daysLeft(b.expiryDate) >= 0 && daysLeft(b.expiryDate) <= 30
        );
      }
      if (expiryFilter === "expired") {
        return p.batches.some((b) => b.quantity > 0 && daysLeft(b.expiryDate) < 0);
      }
      if (expiryFilter === "low_stock") {
        return p.status === "low_stock" || p.status === "out_of_stock";
      }

      return true;
    });
  }, [products, search, categoryFilter, expiryFilter, stockView, showDeleted]);

  // Keep selected product synced with filtered list (hidden until user clicks an item)
  const selectedProduct = useMemo(() => {
    if (!selectedId || filtered.length === 0) return null;
    return filtered.find((p) => p.id === selectedId) || null;
  }, [filtered, selectedId]);

  // Summary KPIs for the header strip
  const summaryStats = useMemo(() => {
    const totalAvailable = filtered.reduce(
      (sum, p) => sum + (p.availableQuantity ?? p.totalQuantity),
      0
    );
    const lowOrOut = filtered.filter(
      (p) => p.status === "low_stock" || p.status === "out_of_stock"
    ).length;
    const expiringSoon = filtered.filter((p) => p.status === "expiring_soon").length;
    const totalValue = filtered.reduce(
      (sum, p) =>
        sum +
        p.batches.reduce(
          (bSum, b) => bSum + b.sellingPrice * (b.availableQuantity ?? b.quantity),
          0
        ),
      0
    );
    return {
      count: filtered.length,
      totalAvailable,
      lowOrOut,
      expiringSoon,
      totalValue,
    };
  }, [filtered]);

  const handleDeleteBatch = async (batch: InventoryBatch) => {
    setActionError("");
    const res = await fetch(`/api/batches/${batch.id}`, { method: "DELETE" });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setActionError(json.error || "Could not delete batch.");
      return;
    }
    await loadProducts();
  };

  const openEditModal = (product: ProductWithBatches, batchId?: string) => {
    setEditingProduct({ ...product });
    const chosen =
      (batchId
        ? product.batches.find((b) => b.id === batchId)
        : product.batches[0]) || null;
    setEditingBatch(chosen ? { ...chosen } : null);
  };

  const resizeImageFile = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 320;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(String(reader.result || ""));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = reject;
        img.src = String(reader.result || "");
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSaving(true);
    try {
      await fetch(`/api/products/${editingProduct.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editingProduct.name,
          brand: editingProduct.brand,
          category: editingProduct.category,
          unit: editingProduct.unit,
          lowStockThreshold: Number(editingProduct.lowStockThreshold),
          imageUrl: editingProduct.imageUrl || "",
          barcode: editingProduct.barcode,
        }),
      });

      if (editingBatch) {
        const mrpVal = Number(editingBatch.mrp);
        const sellVal = Number(editingBatch.sellingPrice);
        if (mrpVal > 0 && sellVal > mrpVal) {
          setActionError("Selling price cannot be greater than MRP.");
          setSaving(false);
          return;
        }
        const discountPercent =
          mrpVal > 0 && sellVal < mrpVal
            ? Number((((mrpVal - sellVal) / mrpVal) * 100).toFixed(2))
            : 0;

        const batchRes = await fetch(`/api/batches/${editingBatch.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            purchasePrice: Number(editingBatch.purchasePrice),
            sellingPrice: sellVal,
            mrp: mrpVal,
            discountPercent,
            quantity: Number(editingBatch.quantity),
            expiryDate: editingBatch.expiryDate,
            reason: `Edited batch ${editingBatch.batchNumber} from Inventory`,
          }),
        });
        if (!batchRes.ok) {
          const json = await batchRes.json().catch(() => ({}));
          setActionError(json.error || "Could not update the batch.");
        }
      }

      setEditingProduct(null);
      setEditingBatch(null);
      await loadProducts();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (product: ProductWithBatches) => {
    await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: !product.isArchived }),
    });
    await loadProducts();
  };

  const handleDeleteProduct = async () => {
    if (!deletingProduct) return;
    setSaving(true);
    try {
      const url = showDeleted
        ? `/api/products/${deletingProduct.id}?permanent=true`
        : `/api/products/${deletingProduct.id}`;
      const res = await fetch(url, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setActionError(json.error || "Could not delete this product.");
      }
      setDeletingProduct(null);
      await loadProducts();
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDeleted = async (product: ProductWithBatches) => {
    await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restoreDeleted: true }),
    });
    await loadProducts();
  };

  const openBatchQr = async (batch: InventoryBatch, productName: string) => {
    const payload =
      batch.qrCodePayload ||
      JSON.stringify({
        type: "RETAIL_IQ_BATCH",
        batchId: batch.id,
        productId: batch.productId,
        batchNumber: batch.batchNumber,
      });
    const dataUrl = await QRCode.toDataURL(payload, {
      width: 280,
      margin: 2,
      color: { dark: "#162420", light: "#FFFFFF" },
    });
    setQrPreview({ batch, productName, dataUrl });
  };

  const productMenuItems = (prod: ProductWithBatches): ActionMenuItem[] => [
    {
      label: "Edit product & price",
      icon: Edit3,
      onClick: () => openEditModal(prod),
      hidden: showDeleted,
    },
    {
      label: "Inspect batches & QR",
      icon: Layers,
      hint: String(prod.batches.length),
      onClick: () => setSelectedId(prod.id),
    },
    {
      label: "Reservation details",
      icon: ClipboardList,
      hint: prod.activeReservations ? String(prod.activeReservations) : undefined,
      onClick: () => setReservationProduct(prod),
      hidden: !prod.activeReservations,
    },
    {
      label: showDeleted ? "Restore product" : prod.isArchived ? "Unarchive" : "Archive",
      icon: showDeleted ? RotateCcw : Archive,
      onClick: () => (showDeleted ? handleRestoreDeleted(prod) : handleToggleArchive(prod)),
      separator: true,
    },
    {
      label: showDeleted ? "Delete permanently" : "Delete",
      icon: Trash2,
      danger: true,
      onClick: () => setDeletingProduct(prod),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header + Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary tracking-tight">
            My Inventory
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Tap any product card to inspect batch stock, pricing, QR labels, and expiry status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowDeleted(false);
              setShowArchived(!showArchived);
              setStockView(!showArchived ? "archived" : "active");
            }}
            className={`retail-btn-secondary py-2 px-3.5 text-xs ${
              showArchived && !showDeleted
                ? "bg-accent-sage-soft/60 border-accent-olive text-accent-olive"
                : ""
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{showArchived && !showDeleted ? "View Active" : "Archived"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowArchived(false);
              setStockView("active");
              setShowDeleted(!showDeleted);
            }}
            className={`retail-btn-secondary py-2 px-3.5 text-xs ${
              showDeleted
                ? "bg-status-danger-bg border-status-danger/40 text-status-danger"
                : ""
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{showDeleted ? "View Active" : "Deleted"}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="retail-btn-primary py-2 px-4 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Spacious Inventory Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-accent-sage-soft text-accent-olive flex items-center justify-center shrink-0">
            <Boxes className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Stock Value
            </p>
            <p className="text-base sm:text-lg font-semibold text-ink-primary leading-tight tabular-nums truncate">
              {formatINR(summaryStats.totalValue)}
            </p>
          </div>
        </div>

        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-bg-secondary text-ink-primary flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Products
            </p>
            <p className="text-base sm:text-lg font-semibold text-ink-primary leading-tight tabular-nums">
              {summaryStats.count}
            </p>
          </div>
        </div>

        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-status-success-bg text-status-success flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Available Units
            </p>
            <p className="text-base sm:text-lg font-semibold text-ink-primary leading-tight tabular-nums">
              {summaryStats.totalAvailable}
            </p>
          </div>
        </div>

        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              summaryStats.lowOrOut > 0
                ? "bg-status-warning-bg text-status-warning"
                : "bg-bg-secondary text-ink-secondary"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Low / Out
            </p>
            <p
              className={`text-base sm:text-lg font-semibold leading-tight tabular-nums ${
                summaryStats.lowOrOut > 0 ? "text-status-warning" : "text-ink-primary"
              }`}
            >
              {summaryStats.lowOrOut}
            </p>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-status-danger-bg border border-status-danger/25 text-xs text-status-danger flex items-start justify-between gap-2 animate-fade-in-up">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
          <button type="button" onClick={() => setActionError("")} aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs: Products & Stock vs. Customer Orders */}
      <div className="flex gap-2 border-b border-border-warm">
        {(
          [
            ["products", "Products & Stock"],
            ["orders", "Customer Orders"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors duration-150 ${
              tab === key
                ? "border-accent-olive text-accent-olive font-semibold"
                : "border-transparent text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "orders" && <InventoryOrdersSection onStockChanged={loadProducts} />}

      {tab === "products" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Product Picker Grid (matching Bills & Sales) */}
          <div
            className={`${
              selectedProduct ? "lg:col-span-7 xl:col-span-8" : "lg:col-span-12"
            } retail-card p-4 sm:p-5 space-y-4 transition-all duration-200`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                <Package className="w-4 h-4 text-accent-olive" />
                <span>
                  {showDeleted ? "Recently Deleted" : "Inventory Catalog"}
                </span>
                <span className="text-xs font-normal text-ink-secondary">
                  ({filtered.length} items)
                </span>
              </h2>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-ink-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search item, brand, barcode..."
                  className="retail-input pl-9 py-2 text-xs w-full"
                />
              </div>
            </div>

            {/* Stock View & Expiry Filter Pills */}
            {!showDeleted && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="flex flex-wrap gap-1.5">
                  {STOCK_VIEWS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setShowDeleted(false);
                        setShowArchived(v.id === "archived");
                        setStockView(v.id);
                      }}
                      className={`retail-pill ${
                        stockView === v.id ? "retail-pill-active" : "retail-pill-idle"
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>

                <select
                  value={expiryFilter}
                  onChange={(e) => setExpiryFilter(e.target.value)}
                  aria-label="Filter by expiry or stock"
                  className="retail-input py-1.5 px-3 text-xs w-full sm:w-auto sm:min-w-[140px]"
                >
                  {EXPIRY_FILTERS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Category Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {["All", ...CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`retail-pill ${
                    categoryFilter === cat ? "retail-pill-active" : "retail-pill-idle"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Product Card Grid */}
            {loading ? (
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                  selectedProduct ? "xl:grid-cols-3" : "lg:grid-cols-3 xl:grid-cols-4"
                }`}
              >
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 rounded-xl bg-bg-secondary/60 animate-pulse"
                  />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No products match your filters"
                description="Try clearing your search or add a new product batch to your store inventory."
                action={
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    className="retail-btn-primary"
                  >
                    <Plus className="w-4 h-4" /> Add Product
                  </button>
                }
              />
            ) : (
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                  selectedProduct ? "xl:grid-cols-3" : "lg:grid-cols-3 xl:grid-cols-4"
                }`}
              >
                {filtered.map((prod) => {
                  const firstBatch = prod.batches[0];
                  const available = prod.availableQuantity ?? prod.totalQuantity;
                  const reserved = prod.reservedQuantity || 0;
                  const isSelected = selectedProduct?.id === prod.id;
                  const earliestDays = prod.earliestExpiry
                    ? daysLeft(prod.earliestExpiry)
                    : 9999;
                  const hasDiscount =
                    firstBatch &&
                    firstBatch.mrp > firstBatch.sellingPrice &&
                    firstBatch.discountPercent > 0;

                  return (
                    <div
                      key={prod.id}
                      onClick={() =>
                        setSelectedId((prev) => (prev === prod.id ? null : prod.id))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId((prev) => (prev === prod.id ? null : prod.id));
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer text-left ${
                        isSelected
                          ? "border-accent-olive bg-accent-sage-soft/20 shadow-sm"
                          : "border-border-warm bg-bg-main/50 hover:border-accent-sage hover:bg-white hover:shadow-card"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <ProductThumbnail
                          name={prod.name}
                          category={prod.category}
                          imageUrl={prod.imageUrl}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <p className="text-sm font-semibold text-ink-primary truncate">
                              {prod.name}
                            </p>
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0 -mr-1 -mt-1"
                            >
                              <ActionMenu
                                label={`Actions for ${prod.name}`}
                                items={productMenuItems(prod)}
                              />
                            </div>
                          </div>
                          <p className="text-[11px] text-ink-secondary truncate">
                            {prod.brand ? `${prod.brand} · ` : ""}
                            {prod.category}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            {firstBatch ? (
                              <>
                                <span className="text-sm font-bold text-ink-primary tabular-nums">
                                  {formatINR(firstBatch.sellingPrice)}
                                </span>
                                {hasDiscount && (
                                  <>
                                    <span className="text-[11px] text-ink-secondary line-through tabular-nums">
                                      {formatINR(firstBatch.mrp)}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-accent-sage-soft text-accent-olive text-[10px] font-semibold">
                                      -{firstBatch.discountPercent}%
                                    </span>
                                  </>
                                )}
                              </>
                            ) : (
                              <span className="text-xs text-ink-muted">No active batch</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-warm/80">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-semibold text-ink-primary tabular-nums">
                            {available} {prod.unit}
                          </span>
                          {reserved > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-status-warning-bg text-status-warning text-[10px] font-medium">
                              {reserved} res
                            </span>
                          )}
                          {earliestDays <= 7 && earliestDays >= 0 && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-status-warning-bg text-status-warning text-[10px] font-medium">
                              <Clock className="w-2.5 h-2.5" />
                              {earliestDays}d
                            </span>
                          )}
                        </div>

                        <StatusBadge status={prod.status} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Side: Sticky Product & Batch Inspector (appears when an item is clicked) */}
          {selectedProduct && (
            <div className="lg:col-span-5 xl:col-span-4 space-y-4 lg:sticky lg:top-4 animate-fade-in-up">
              <div className="retail-card p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-border-warm pb-3">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-accent-olive" />
                    <h2 className="text-base font-semibold text-ink-primary">
                      Batch &amp; Stock Inspector
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-accent-sage-soft text-accent-olive text-xs font-semibold">
                      {selectedProduct.batches.length} batch
                      {selectedProduct.batches.length === 1 ? "" : "es"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label="Close Batch & Stock Inspector"
                      className="p-1 rounded-lg text-ink-secondary hover:bg-bg-secondary hover:text-ink-primary transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div key={selectedProduct.id} className="space-y-4 animate-fade-in-up">
                  {/* Product Header */}
                  <div className="flex items-start gap-3">
                    <ProductThumbnail
                      name={selectedProduct.name}
                      category={selectedProduct.category}
                      imageUrl={selectedProduct.imageUrl}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold text-ink-primary truncate">
                          {selectedProduct.name}
                        </h3>
                        {selectedProduct.isArchived && (
                          <span className="px-1.5 py-0.5 rounded bg-bg-secondary border border-border-warm text-[10px] font-medium text-ink-secondary">
                            Archived
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-secondary truncate mt-0.5">
                        {selectedProduct.brand || "Generic"} · {selectedProduct.category}
                      </p>
                      <div className="mt-1.5">
                        <StatusBadge status={selectedProduct.status} />
                      </div>
                    </div>
                  </div>

                  {/* Stock Breakdown */}
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-bg-main border border-border-warm text-xs">
                    <div>
                      <p className="text-[11px] text-ink-secondary">Available</p>
                      <p className="font-semibold text-ink-primary tabular-nums">
                        {selectedProduct.availableQuantity ?? selectedProduct.totalQuantity}{" "}
                        {selectedProduct.unit}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-ink-secondary">In Store</p>
                      <p className="font-semibold text-ink-primary tabular-nums">
                        {selectedProduct.totalQuantity} {selectedProduct.unit}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-ink-secondary">Reserved</p>
                      {(selectedProduct.reservedQuantity || 0) > 0 ? (
                        <button
                          type="button"
                          onClick={() => setReservationProduct(selectedProduct)}
                          disabled={!selectedProduct.activeReservations}
                          className="font-semibold text-status-warning hover:underline tabular-nums text-left"
                        >
                          {selectedProduct.reservedQuantity} {selectedProduct.unit}
                        </button>
                      ) : (
                        <p className="font-semibold text-ink-primary tabular-nums">0</p>
                      )}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap gap-2">
                    {!showDeleted && (
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedProduct)}
                        className="retail-btn-primary py-2 px-3 text-xs flex-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Product &amp; Price</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        showDeleted
                          ? handleRestoreDeleted(selectedProduct)
                          : handleToggleArchive(selectedProduct)
                      }
                      className="retail-btn-secondary py-2 px-3 text-xs"
                    >
                      {showDeleted ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </>
                      ) : (
                        <>
                          <Archive className="w-3.5 h-3.5" />
                          <span>{selectedProduct.isArchived ? "Unarchive" : "Archive"}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingProduct(selectedProduct)}
                      className="retail-btn-danger py-2 px-3 text-xs"
                      title={showDeleted ? "Delete permanently" : "Delete product"}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Batches List */}
                  <div className="space-y-2 pt-2 border-t border-border-warm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                      Batches ({selectedProduct.batches.length})
                    </p>
                    {selectedProduct.batches.length === 0 ? (
                      <p className="text-xs text-ink-secondary py-3 text-center bg-bg-main rounded-lg border border-dashed border-border-warm">
                        No batches recorded for this view.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {selectedProduct.batches.map((b) => {
                          const d = daysLeft(b.expiryDate);
                          return (
                            <div
                              key={b.id}
                              className="p-3 rounded-lg bg-bg-main border border-border-warm space-y-2 transition-colors hover:border-border-strong"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-xs font-semibold text-ink-primary">
                                    Batch {b.batchNumber}
                                  </p>
                                  <p className="text-[11px] text-ink-secondary tabular-nums">
                                    {b.quantity} {selectedProduct.unit}
                                    {(b.reservedQuantity || 0) > 0 &&
                                      ` (${b.reservedQuantity} res · ${b.availableQuantity} avail)`}
                                  </p>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    d < 0
                                      ? "bg-status-danger-bg text-status-danger"
                                      : d <= 7
                                      ? "bg-status-warning-bg text-status-warning"
                                      : "bg-white border border-border-warm text-ink-secondary"
                                  }`}
                                >
                                  {b.expiryDate
                                    ? d < 0
                                      ? "Expired"
                                      : d <= 30
                                      ? `${d}d left`
                                      : b.expiryDate
                                    : "No exp"}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border-warm/70 text-[11px]">
                                <span className="text-ink-secondary tabular-nums">
                                  Buy ₹{b.purchasePrice} ·{" "}
                                  <strong className="text-ink-primary">
                                    Sell ₹{b.sellingPrice}
                                  </strong>{" "}
                                  · MRP ₹{b.mrp}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {!showDeleted && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(selectedProduct, b.id)}
                                      className="px-2 py-1 rounded border border-border-warm bg-white text-ink-primary hover:bg-bg-secondary font-medium transition-colors"
                                    >
                                      Edit
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openBatchQr(b, selectedProduct.name)}
                                    className="px-2 py-1 rounded border border-border-warm bg-white text-ink-primary hover:bg-bg-secondary font-medium inline-flex items-center gap-1 transition-colors"
                                  >
                                    <QrCode className="w-3 h-3" />
                                    QR
                                  </button>
                                  {d < 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteBatch(b)}
                                      className="p-1 rounded border border-status-danger/30 bg-status-danger-bg text-status-danger hover:bg-status-danger hover:text-white transition-colors"
                                      title={`Delete expired batch ${b.batchNumber}`}
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {reservationProduct && (
        <ReservationDetailsModal
          productId={reservationProduct.id}
          productName={reservationProduct.name}
          onClose={() => setReservationProduct(null)}
        />
      )}

      {/* Add Product / Batch Modal */}
      <AddProductModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSaved={loadProducts}
      />

      {/* Edit Product & Batch Price Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4">
          <div className="bg-bg-card border border-border-strong rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-elevated animate-modal-in">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-ink-primary">
                  Edit Product &amp; Batch Price
                </h2>
                {editingBatch && (
                  <p className="text-xs text-accent-olive font-medium mt-0.5">
                    Currently editing batch: {editingBatch.batchNumber}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setEditingBatch(null);
                }}
                className="p-1.5 rounded-lg text-ink-secondary hover:bg-bg-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateProduct} className="space-y-4">
              {editingProduct.batches.length > 0 && (
                <div className="p-3.5 rounded-lg bg-accent-sage-soft/50 border border-accent-sage/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-ink-primary">
                      {editingProduct.batches.length > 1
                        ? `Select Batch to Edit (${editingProduct.batches.length} batches)`
                        : "Batch Being Edited"}
                    </label>
                    {editingBatch && (
                      <span className="text-[11px] text-ink-secondary">
                        {editingBatch.quantity} {editingProduct.unit} · Exp:{" "}
                        {editingBatch.expiryDate || "N/A"}
                      </span>
                    )}
                  </div>
                  {editingProduct.batches.length > 1 ? (
                    <select
                      value={editingBatch?.id || ""}
                      onChange={(e) => {
                        const found = editingProduct.batches.find(
                          (b) => b.id === e.target.value
                        );
                        setEditingBatch(found ? { ...found } : null);
                      }}
                      className="retail-input bg-white text-xs py-2"
                    >
                      {editingProduct.batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          Batch {b.batchNumber} — {b.quantity} {editingProduct.unit} · Sell ₹
                          {b.sellingPrice} · Exp: {b.expiryDate || "N/A"}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs font-medium text-ink-primary">
                      Batch {editingBatch?.batchNumber}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="retail-label">Product Image</label>
                  <div className="flex items-center gap-3">
                    <ProductThumbnail
                      name={editingProduct.name}
                      category={editingProduct.category}
                      imageUrl={editingProduct.imageUrl}
                      size="lg"
                    />
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <label className="retail-btn-secondary py-1.5 px-3 text-xs cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Change Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const dataUrl = await resizeImageFile(file);
                              setEditingProduct((prev) =>
                                prev ? { ...prev, imageUrl: dataUrl } : prev
                              );
                            }}
                          />
                        </label>
                        {editingProduct.imageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProduct({ ...editingProduct, imageUrl: "" })
                            }
                            className="retail-btn-secondary py-1.5 px-3 text-xs"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <input
                        type="url"
                        value={
                          editingProduct.imageUrl?.startsWith("data:")
                            ? ""
                            : editingProduct.imageUrl || ""
                        }
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            imageUrl: e.target.value,
                          })
                        }
                        placeholder="Or paste image URL (https://...)"
                        className="retail-input py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="retail-label">Product Name</label>
                  <input
                    required
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, name: e.target.value })
                    }
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Brand</label>
                  <input
                    value={editingProduct.brand}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, brand: e.target.value })
                    }
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Category</label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        category: e.target.value,
                      })
                    }
                    className="retail-input"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="retail-label">Low Stock Alert</label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.lowStockThreshold}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        lowStockThreshold: Number(e.target.value),
                      })
                    }
                    className="retail-input"
                  />
                </div>
              </div>

              {editingBatch && (
                <div className="pt-3 border-t border-border-warm space-y-3">
                  <p className="text-xs font-semibold text-ink-primary">
                    Batch Pricing &amp; Stock ({editingBatch.batchNumber})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="retail-label">Purchase Price (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        required
                        value={editingBatch.purchasePrice}
                        onChange={(e) =>
                          setEditingBatch({
                            ...editingBatch,
                            purchasePrice: Number(e.target.value),
                          })
                        }
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">Selling Price (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        max={editingBatch.mrp > 0 ? editingBatch.mrp : undefined}
                        required
                        value={editingBatch.sellingPrice}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setEditingBatch({
                            ...editingBatch,
                            sellingPrice:
                              editingBatch.mrp > 0
                                ? Math.min(next, editingBatch.mrp)
                                : next,
                          });
                        }}
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">MRP (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        required
                        value={editingBatch.mrp}
                        onChange={(e) =>
                          setEditingBatch({
                            ...editingBatch,
                            mrp: Number(e.target.value),
                          })
                        }
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">Quantity</label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={editingBatch.quantity}
                        onChange={(e) =>
                          setEditingBatch({
                            ...editingBatch,
                            quantity: Number(e.target.value),
                          })
                        }
                        className="retail-input"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="retail-label">Expiry Date</label>
                      <input
                        type="date"
                        value={editingBatch.expiryDate || ""}
                        onChange={(e) =>
                          setEditingBatch({
                            ...editingBatch,
                            expiryDate: e.target.value,
                          })
                        }
                        className="retail-input"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setEditingBatch(null);
                  }}
                  className="retail-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="retail-btn-primary"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4">
          <div className="bg-bg-card border border-border-strong rounded-xl w-full max-w-sm p-5 sm:p-6 space-y-4 shadow-elevated animate-modal-in">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink-primary">
                Delete Product
              </h3>
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="p-1 rounded-lg text-ink-secondary hover:bg-bg-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {showDeleted ? (
                <>
                  Are you sure you want to permanently delete{" "}
                  <span className="font-semibold text-ink-primary">
                    {deletingProduct.name}
                  </span>{" "}
                  and its {deletingProduct.batches.length} batch(es)? This cannot be undone.
                </>
              ) : (
                <>
                  Move{" "}
                  <span className="font-semibold text-ink-primary">
                    {deletingProduct.name}
                  </span>{" "}
                  to Recently Deleted? You can restore it anytime from Recently Deleted.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="retail-btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteProduct}
                disabled={saving}
                className="retail-btn-danger text-xs"
              >
                {saving ? "Deleting..." : "Delete Product"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch QR Modal */}
      {qrPreview && (
        <div className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4">
          <div className="bg-bg-card border border-border-strong rounded-xl w-full max-w-sm p-6 text-center space-y-4 shadow-elevated animate-modal-in">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink-primary">
                Batch QR Label
              </h3>
              <button
                type="button"
                onClick={() => setQrPreview(null)}
                className="p-1 rounded-lg text-ink-secondary hover:bg-bg-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-bg-main rounded-xl border border-border-warm inline-block">
              <img
                src={qrPreview.dataUrl}
                alt={`QR for ${qrPreview.batch.batchNumber}`}
                className="w-48 h-48 mx-auto"
              />
            </div>
            <div className="text-xs text-ink-secondary">
              <p className="font-semibold text-ink-primary text-sm">
                {qrPreview.productName}
              </p>
              <p>
                Batch: {qrPreview.batch.batchNumber} · Exp:{" "}
                {qrPreview.batch.expiryDate || "N/A"}
              </p>
            </div>
            <a
              href={qrPreview.dataUrl}
              download={`QR-${qrPreview.batch.batchNumber}.png`}
              className="retail-btn-primary w-full"
            >
              <Download className="w-4 h-4" /> Download QR PNG
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
