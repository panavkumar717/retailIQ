"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  Package,
  Archive,
  Edit3,
  ChevronDown,
  ChevronUp,
  QrCode,
  X,
  Download,
  Trash2,
  RotateCcw,
  ImagePlus,
  ClipboardList,
  Layers,
} from "lucide-react";
import QRCode from "qrcode";
import { ProductWithBatches, InventoryBatch } from "@/types/retail";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";
import { InventoryOrdersSection } from "@/components/InventoryOrdersSection";
import { ActionMenu, ActionMenuItem } from "@/components/ui/ActionMenu";
import { ReservationDetailsModal } from "@/components/ReservationDetailsModal";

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

function daysLeft(dateStr: string) {
  if (!dateStr) return 9999;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const e = new Date(dateStr);
  e.setHours(0, 0, 0, 0);
  return Math.ceil((e.getTime() - t.getTime()) / (1000 * 60 * 60 * 24));
}

export default function InventoryPage() {
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [expiryFilter, setExpiryFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  type StockView = "active" | "all" | "archived" | "reserved" | "low_available";
  const [stockView, setStockView] = useState<StockView>("active");
  const [tab, setTab] = useState<"products" | "orders">("products");
  const [reservationProduct, setReservationProduct] = useState<ProductWithBatches | null>(null);
  const [actionError, setActionError] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductWithBatches | null>(null);
  const [editingBatch, setEditingBatch] = useState<InventoryBatch | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<ProductWithBatches | null>(null);
  const [qrPreview, setQrPreview] = useState<{ batch: InventoryBatch; productName: string; dataUrl: string } | null>(null);

  // Add Form State
  const [form, setForm] = useState({
    name: "",
    brand: "",
    category: "Biscuits & Snacks",
    unit: "packets",
    lowStockThreshold: 10,
    imageUrl: "",
    barcode: "",
    batchNumber: "",
    quantity: 10,
    purchasePrice: 0,
    sellingPrice: 0,
    mrp: 0,
    manufacturingDate: "",
    expiryDate: "",
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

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
    return products.filter((p) => {
      if (!showDeleted) {
        const available = p.availableQuantity ?? p.totalQuantity;
        // Manually archived products and order-reserved stock are tracked separately.
        if (stockView === "active" && p.isArchived) return false;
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
        return p.batches.some((b) => b.quantity > 0 && daysLeft(b.expiryDate) >= 0 && daysLeft(b.expiryDate) <= 7);
      }
      if (expiryFilter === "expiring_30") {
        return p.batches.some((b) => b.quantity > 0 && daysLeft(b.expiryDate) >= 0 && daysLeft(b.expiryDate) <= 30);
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

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          lowStockThreshold: Number(form.lowStockThreshold),
          quantity: Number(form.quantity),
          purchasePrice: Number(form.purchasePrice),
          sellingPrice: Number(form.sellingPrice),
          mrp: Number(form.mrp),
          source: "IN_MANUAL",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Failed to save product");
      } else {
        setAddModalOpen(false);
        setForm({
          name: "",
          brand: "",
          category: "Biscuits & Snacks",
          unit: "packets",
          lowStockThreshold: 10,
          imageUrl: "",
          barcode: "",
          batchNumber: "",
          quantity: 10,
          purchasePrice: 0,
          sellingPrice: 0,
          mrp: 0,
          manufacturingDate: "",
          expiryDate: "",
        });
        await loadProducts();
      }
    } catch {
      setErrorMsg("Network error while saving product.");
    } finally {
      setSaving(false);
    }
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
      color: { dark: "#292B27", light: "#FFFFFF" },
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
      label: expandedIds[prod.id] ? "Hide batches" : "View batches & QR",
      icon: Layers,
      hint: String(prod.batches.length),
      onClick: () => toggleExpand(prod.id),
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary">
            My Inventory
          </h1>
          <p className="text-sm text-ink-secondary">
            Track products, batch-wise quantities, prices, and expiry dates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowDeleted(false);
              setShowArchived(!showArchived);
              setStockView(!showArchived ? "archived" : "active");
            }}
            className={`retail-btn-secondary ${
              showArchived && !showDeleted ? "bg-bg-secondary border-border-strong" : ""
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>{showArchived && !showDeleted ? "View Active" : "Archived"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowArchived(false);
              setStockView("active");
              setShowDeleted(!showDeleted);
            }}
            className={`retail-btn-secondary ${
              showDeleted ? "bg-bg-secondary border-border-strong" : ""
            }`}
          >
            <Trash2 className="w-4 h-4" />
            <span>{showDeleted ? "View Active" : "Recently Deleted"}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="retail-btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3 rounded-lg bg-status-danger-bg border border-status-danger/20 text-xs text-status-danger flex items-start justify-between gap-2">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError("")} aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs: products vs. customer order reservations */}
      <div className="flex gap-2 border-b border-border-warm">
        {([
          ["products", "Products & Stock"],
          ["orders", "Customer Orders"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
              tab === key
                ? "border-accent-olive text-accent-olive"
                : "border-transparent text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "orders" && <InventoryOrdersSection onStockChanged={loadProducts} />}

      {tab === "products" && (
      <>
      {/* Filters */}
      <div className="retail-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <select
          value={showDeleted ? "active" : stockView}
          onChange={(e) => {
            const v = e.target.value as StockView;
            setShowDeleted(false);
            setShowArchived(v === "archived");
            setStockView(v);
          }}
          className="retail-input"
          aria-label="Stock view"
        >
          <option value="active">Active products</option>
          <option value="all">All products</option>
          <option value="archived">Manually archived</option>
          <option value="reserved">With reserved quantities</option>
          <option value="low_available">Low available stock</option>
        </select>
        <div className="relative lg:col-span-1">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, brand, or barcode..."
            className="retail-input pl-9"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="retail-input"
        >
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={expiryFilter}
          onChange={(e) => setExpiryFilter(e.target.value)}
          className="retail-input"
        >
          <option value="all">All Stock & Expiry</option>
          <option value="expiring_7">Expiring within 7 days</option>
          <option value="expiring_30">Expiring within 30 days</option>
          <option value="expired">Has Expired Batches</option>
          <option value="low_stock">Low / Out of Stock</option>
        </select>
      </div>

      {/* Product List */}
      {loading ? (
        <div className="retail-card p-8 text-center text-sm text-ink-secondary">
          Loading inventory...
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
        <>
          {/* Desktop Table */}
          <div className="hidden md:block retail-card overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-secondary/70 border-b border-border-warm text-xs font-medium text-ink-secondary">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Stock</th>
                  <th className="py-3 px-4">Pricing</th>
                  <th className="py-3 px-4">Earliest Expiry</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-3 w-14 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm text-sm">
                {filtered.map((prod) => {
                  const firstBatch = prod.batches[0];
                  const isExpanded = Boolean(expandedIds[prod.id]);
                  const reserved = prod.reservedQuantity || 0;
                  const available = prod.availableQuantity ?? prod.totalQuantity;
                  return (
                    <React.Fragment key={prod.id}>
                      <tr className="hover:bg-bg-main/70 transition-colors align-middle">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <ProductThumbnail
                              name={prod.name}
                              category={prod.category}
                              imageUrl={prod.imageUrl}
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-ink-primary">
                                {prod.name}
                                {prod.isArchived && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-bg-secondary border border-border-warm text-[10px] font-medium text-ink-secondary align-middle">
                                    Archived
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-ink-secondary">
                                {prod.brand || "Generic"} · {prod.category}
                              </p>
                              <button
                                type="button"
                                onClick={() => toggleExpand(prod.id)}
                                aria-expanded={isExpanded}
                                className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-medium text-accent-olive hover:underline"
                              >
                                {prod.batches.length} batch
                                {prod.batches.length === 1 ? "" : "es"}
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-ink-primary">
                            {available}{" "}
                            <span className="text-xs font-normal text-ink-secondary">
                              {prod.unit} available
                            </span>
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-secondary">
                            <span>
                              {prod.totalQuantity} in store
                            </span>
                            {reserved > 0 && (
                              <button
                                type="button"
                                onClick={() => setReservationProduct(prod)}
                                disabled={!prod.activeReservations}
                                title="View reservation details"
                                className="px-2 py-0.5 rounded-full font-medium bg-status-warning-bg text-status-warning border border-status-warning/25 hover:bg-status-warning/15 transition-colors"
                              >
                                {reserved} reserved
                                {prod.activeReservations
                                  ? ` · ${prod.activeReservations} order${
                                      prod.activeReservations === 1 ? "" : "s"
                                    }`
                                  : ""}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {firstBatch ? (
                            <>
                              <p className="font-semibold text-ink-primary">
                                ₹{firstBatch.sellingPrice}
                                <span className="ml-1 text-xs font-normal text-ink-secondary">
                                  sell
                                </span>
                              </p>
                              <p className="text-xs text-ink-secondary mt-1">
                                Buy ₹{firstBatch.purchasePrice} · MRP ₹{firstBatch.mrp}
                              </p>
                            </>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-ink-secondary whitespace-nowrap">
                          {prod.earliestExpiry || "—"}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={prod.status} />
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <ActionMenu
                            label={`Actions for ${prod.name}`}
                            items={productMenuItems(prod)}
                          />
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-bg-main">
                          <td colSpan={6} className="px-6 py-3">
                            <p className="text-xs font-semibold text-ink-secondary mb-2">
                              Batch-wise Stock ({prod.batches.length})
                            </p>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                              {prod.batches.map((b) => {
                                const d = daysLeft(b.expiryDate);
                                return (
                                  <div
                                    key={b.id}
                                    className="p-3 rounded-lg bg-white border border-border-warm flex items-center justify-between gap-3"
                                  >
                                    <div>
                                      <p className="text-xs font-semibold text-ink-primary">
                                        Batch {b.batchNumber} · {b.quantity} {prod.unit}
                                        {(b.reservedQuantity || 0) > 0 && (
                                          <span className="text-status-warning font-medium">
                                            {" "}
                                            ({b.reservedQuantity} reserved · {b.availableQuantity} available)
                                          </span>
                                        )}
                                      </p>
                                      <p className="text-xs text-ink-secondary mt-0.5">
                                        Buy ₹{b.purchasePrice} · Sell ₹{b.sellingPrice} · MRP ₹{b.mrp} · Exp:{" "}
                                        <span
                                          className={
                                            d < 0
                                              ? "text-status-danger font-medium"
                                              : d <= 7
                                              ? "text-status-warning font-medium"
                                              : ""
                                          }
                                        >
                                          {b.expiryDate || "N/A"}
                                          {d < 0 ? " (Expired)" : d <= 30 ? ` (${d}d)` : ""}
                                        </span>
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => openBatchQr(b, prod.name)}
                                      className="retail-btn-secondary py-1.5 px-2.5 text-xs"
                                    >
                                      <QrCode className="w-3.5 h-3.5" />
                                      <span>QR</span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((prod) => {
              const reserved = prod.reservedQuantity || 0;
              const available = prod.availableQuantity ?? prod.totalQuantity;
              return (
                <div key={prod.id} className="retail-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductThumbnail
                        name={prod.name}
                        category={prod.category}
                        imageUrl={prod.imageUrl}
                      />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-ink-primary truncate">
                          {prod.name}
                        </h3>
                        <p className="text-xs text-ink-secondary truncate">
                          {prod.brand || "Generic"} · {prod.category}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <StatusBadge status={prod.status} />
                          {prod.isArchived && (
                            <span className="px-1.5 py-0.5 rounded bg-bg-secondary border border-border-warm text-[10px] font-medium text-ink-secondary">
                              Archived
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <ActionMenu
                      label={`Actions for ${prod.name}`}
                      items={productMenuItems(prod)}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs bg-bg-main p-2.5 rounded-lg border border-border-warm">
                    <div>
                      <p className="text-ink-secondary">Available</p>
                      <p className="font-semibold text-ink-primary">
                        {available} {prod.unit}
                      </p>
                      <p className="text-ink-secondary">{prod.totalQuantity} in store</p>
                    </div>
                    <div>
                      <p className="text-ink-secondary">Sell / MRP</p>
                      <p className="font-semibold text-ink-primary">
                        {prod.batches[0]
                          ? `₹${prod.batches[0].sellingPrice} / ₹${prod.batches[0].mrp}`
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-ink-secondary">Earliest Exp</p>
                      <p className="font-semibold text-ink-primary">
                        {prod.earliestExpiry || "—"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleExpand(prod.id)}
                      className="inline-flex items-center gap-0.5 text-xs font-medium text-accent-olive"
                    >
                      {expandedIds[prod.id]
                        ? "Hide batches"
                        : `View ${prod.batches.length} batch${prod.batches.length === 1 ? "" : "es"}`}
                      {expandedIds[prod.id] ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {reserved > 0 && (
                      <button
                        type="button"
                        onClick={() => setReservationProduct(prod)}
                        disabled={!prod.activeReservations}
                        className="px-2 py-0.5 rounded-full text-xs font-medium bg-status-warning-bg text-status-warning border border-status-warning/25"
                      >
                        {reserved} reserved
                        {prod.activeReservations
                          ? ` · ${prod.activeReservations} order${
                              prod.activeReservations === 1 ? "" : "s"
                            }`
                          : ""}
                      </button>
                    )}
                  </div>

                  {expandedIds[prod.id] && (
                    <div className="space-y-2 pt-2 border-t border-border-warm">
                      {prod.batches.map((b) => (
                        <div
                          key={b.id}
                          className="p-2.5 rounded-lg bg-bg-main border border-border-warm flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-medium text-ink-primary">
                              {b.batchNumber} · {b.quantity} {prod.unit}
                            </p>
                            <p className="text-ink-secondary">
                              Exp: {b.expiryDate || "N/A"} · ₹{b.sellingPrice}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openBatchQr(b, prod.name)}
                            className="retail-btn-secondary py-1 px-2 text-xs"
                          >
                            QR
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      </>
      )}

      {reservationProduct && (
        <ReservationDetailsModal
          productId={reservationProduct.id}
          productName={reservationProduct.name}
          onClose={() => setReservationProduct(null)}
        />
      )}

      {/* Add Product / Batch Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-ink-primary/30 flex items-center justify-center p-4">
          <div className="bg-white border border-border-warm rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-ink-primary">
                Add Product / New Stock Batch
              </h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg text-ink-secondary hover:bg-bg-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {errorMsg && (
              <div className="mb-4 p-3 rounded-lg bg-status-danger-bg text-status-danger text-xs">
                {errorMsg}
              </div>
            )}
            <form onSubmit={handleAddProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="retail-label">Product Image</label>
                  <div className="flex items-center gap-3">
                    <ProductThumbnail
                      name={form.name || "PR"}
                      category={form.category}
                      imageUrl={form.imageUrl}
                      size="lg"
                    />
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <label className="retail-btn-secondary py-1.5 px-3 text-xs cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Upload Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const dataUrl = await resizeImageFile(file);
                              setForm((prev) => ({ ...prev, imageUrl: dataUrl }));
                            }}
                          />
                        </label>
                        {form.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, imageUrl: "" })}
                            className="retail-btn-secondary py-1.5 px-3 text-xs"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <input
                        type="url"
                        value={form.imageUrl.startsWith("data:") ? "" : form.imageUrl}
                        onChange={(e) =>
                          setForm({ ...form, imageUrl: e.target.value })
                        }
                        placeholder="Or paste image URL (https://...)"
                        className="retail-input py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="retail-label">Product Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Good Day Butter Biscuits"
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Brand</label>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="e.g. Britannia"
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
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
                  <label className="retail-label">Quantity *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.quantity}
                    onChange={(e) =>
                      setForm({ ...form, quantity: Number(e.target.value) })
                    }
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Unit</label>
                  <input
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="packets / pieces / kg"
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Purchase Price (₹) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min={0}
                    value={form.purchasePrice}
                    onChange={(e) =>
                      setForm({ ...form, purchasePrice: Number(e.target.value) })
                    }
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Selling Price (₹) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min={0}
                    value={form.sellingPrice}
                    onChange={(e) =>
                      setForm({ ...form, sellingPrice: Number(e.target.value) })
                    }
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">MRP (₹) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min={0}
                    value={form.mrp}
                    onChange={(e) =>
                      setForm({ ...form, mrp: Number(e.target.value) })
                    }
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Batch Number</label>
                  <input
                    value={form.batchNumber}
                    onChange={(e) =>
                      setForm({ ...form, batchNumber: e.target.value })
                    }
                    placeholder="Auto-generated if blank"
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Manufacturing Date</label>
                  <input
                    type="date"
                    value={form.manufacturingDate}
                    onChange={(e) =>
                      setForm({ ...form, manufacturingDate: e.target.value })
                    }
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Expiry Date</label>
                  <input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) =>
                      setForm({ ...form, expiryDate: e.target.value })
                    }
                    className="retail-input"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="retail-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="retail-btn-primary"
                >
                  {saving ? "Saving..." : "Save to Inventory"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product & Batch Price Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-ink-primary/30 flex items-center justify-center p-4">
          <div className="bg-white border border-border-warm rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6">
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
                        required
                        value={editingBatch.sellingPrice}
                        onChange={(e) =>
                          setEditingBatch({
                            ...editingBatch,
                            sellingPrice: Number(e.target.value),
                          })
                        }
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
        <div className="fixed inset-0 z-50 bg-ink-primary/30 flex items-center justify-center p-4">
          <div className="bg-white border border-border-warm rounded-xl w-full max-w-sm p-5 sm:p-6 space-y-4">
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
        <div className="fixed inset-0 z-50 bg-ink-primary/30 flex items-center justify-center p-4">
          <div className="bg-white border border-border-warm rounded-xl w-full max-w-sm p-6 text-center space-y-4">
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
