"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Store,
  Search,
  Tag,
  Sparkles,
  ShoppingBag,
  Phone,
  MapPin,
  MessageCircle,
  Plus,
  Minus,
  X,
  AlertCircle,
  ClipboardList,
  CheckCircle2,
} from "lucide-react";
import { saveOrderCredential } from "@/lib/order-client";
import { Campaign, ComboOffer } from "@/types/retail";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";

interface StoreItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  unit: string;
  imageUrl?: string;
  availableQuantity: number;
  sellingPrice: number;
  mrp: number;
  discountPercent: number;
  inStock: boolean;
}

interface StorefrontData {
  shop: {
    name: string;
    businessType: string;
    phone: string;
    address: string;
    whatsappNumber: string;
    instagramHandle: string;
    facebookPage: string;
    timezone?: string;
  };
  combos: (ComboOffer & { availableSets?: number })[];
  campaigns: Campaign[];
  discountedItems: StoreItem[];
  items: StoreItem[];
}

interface CartEntry {
  key: string;
  name: string;
  price: number;
  qty: number;
  /** Maximum the storefront showed as available when the item was added. */
  max: number;
}

export default function CustomerStorePortal() {
  const [data, setData] = useState<StorefrontData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const router = useRouter();
  const [checkoutStep, setCheckoutStep] = useState<"bag" | "details">("bag");
  const [customer, setCustomer] = useState({ name: "", phone: "", email: "" });
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [addedToast, setAddedToast] = useState<{ id: number; name: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const loadStorefront = useCallback(() => {
    return fetch("/api/storefront", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => setData(json));
  }, []);

  useEffect(() => {
    loadStorefront().finally(() => setLoading(false));
  }, [loadStorefront]);

  const categories = useMemo(() => {
    if (!data) return ["All"];
    return ["All", ...Array.from(new Set(data.items.map((i) => i.category)))];
  }, [data]);

  const itemById = useMemo(() => {
    const map = new Map<string, StoreItem>();
    for (const item of data?.items || []) {
      map.set(item.id, item);
    }
    return map;
  }, [data]);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    return data.items.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.brand.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, category, search]);

  const addToCart = (key: string, name: string, price: number, max: number) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) =>
          c.key === key ? { ...c, qty: Math.min(c.qty + 1, Math.max(1, max)), max } : c
        );
      }
      return [...prev, { key, name, price, qty: 1, max }];
    });
    setAddedToast({ id: Date.now(), name });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setAddedToast(null), 2400);
  };

  const setCartQty = (key: string, qty: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, qty: Math.min(Math.floor(qty) || 0, c.max) } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const updateCartQty = (key: string, delta: number) => {
    const entry = cart.find((c) => c.key === key);
    if (entry) setCartQty(key, entry.qty + delta);
  };

  const closeCart = () => {
    setCartOpen(false);
    setCheckoutStep("bag");
    setOrderError("");
  };

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlacing(true);
    setOrderError("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customer.name,
          customerPhone: customer.phone,
          customerEmail: customer.email,
          // Only ids and quantities are sent; prices/batches are decided by the server.
          lines: cart.map((c) => {
            if (c.key.startsWith("combo:")) {
              return { type: "combo", comboId: c.key.slice(6), quantity: c.qty };
            }
            if (c.key.startsWith("campaign:")) {
              const rest = c.key.slice(9);
              const sep = rest.indexOf(":");
              return {
                type: "campaign",
                campaignId: rest.slice(0, sep),
                productId: rest.slice(sep + 1),
                quantity: c.qty,
              };
            }
            return { type: "item", productId: c.key.slice(5), quantity: c.qty };
          }),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setOrderError(json.error || "Could not place your order.");
        await loadStorefront(); // refresh availability so the customer can adjust quantities
        return;
      }
      saveOrderCredential({ id: json.order.id, token: json.accessToken });
      setCart([]);
      router.push(`/store/orders/${json.order.id}?t=${encodeURIComponent(json.accessToken)}&new=1`);
    } catch {
      setOrderError("Network error. Please try again.");
    } finally {
      setPlacing(false);
    }
  };

  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const cartTotal = Number(
    cart.reduce((s, c) => s + c.price * c.qty, 0).toFixed(2)
  );

  const buildWhatsAppOrderUrl = () => {
    const phoneDigits = (data?.shop.whatsappNumber || data?.shop.phone || "").replace(
      /\D/g,
      ""
    );
    const lines = cart.map(
      (c) => `• ${c.name} × ${c.qty} = ₹${(c.price * c.qty).toFixed(2)}`
    );
    const text = `Hello ${data?.shop.name || "Store"}, I would like to order:\n\n${lines.join(
      "\n"
    )}\n\nEstimated Total: ₹${cartTotal}`;
    return phoneDigits
      ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-main flex items-center justify-center p-6 text-sm text-ink-secondary">
        Loading store catalog &amp; offers...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-bg-main flex items-center justify-center p-6 text-sm text-status-danger">
        Storefront is currently unavailable.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg-main text-ink-primary">
      {/* Customer Store Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-border-warm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-accent-amber flex items-center justify-center text-white shadow-[0_2px_6px_rgba(200,109,45,0.28)] shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-ink-primary truncate">
                {data.shop.name}
              </h1>
              <p className="text-xs text-ink-secondary truncate">
                {data.shop.businessType}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link href="/store/orders" className="retail-btn-secondary">
              <ClipboardList className="w-4 h-4" />
              <span className="hidden sm:inline">My Orders</span>
            </Link>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="retail-btn-primary"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Order Bag ({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-8">
        {/* Store Info Banner */}
        <section className="rounded-2xl p-6 sm:p-8 bg-bg-sidebar text-ink-inverse border border-border-sidebar shadow-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
          <div className="space-y-2 relative z-10">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-accent-amber/20 text-accent-gold border border-accent-amber/35">
              <Sparkles className="w-3 h-3" />
              Storefront &amp; Today&apos;s Offers
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Fresh groceries, daily essentials &amp; special offers
            </h2>
            <div className="flex flex-wrap items-center gap-4 text-xs text-ink-inverse-muted pt-1">
              {data.shop.address && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-accent-gold" />
                  {data.shop.address}
                </span>
              )}
              {data.shop.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-accent-gold" />
                  {data.shop.phone}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Combo Offers */}
        {data.combos.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-ink-primary flex items-center gap-2">
              <Tag className="w-4 h-4 text-accent-amber" />
              <span>Combo Offers</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.combos.map((combo) => (
                <div
                  key={combo.id}
                  className="retail-card-interactive p-4 flex flex-col justify-between gap-3 border-t-2 border-t-accent-amber/60"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-sm text-ink-primary">
                        {combo.name}
                      </h3>
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-status-success-bg text-status-success">
                        Save ₹{combo.savings}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary mt-1.5">
                      {combo.items
                        .map((i) => `${i.productName} × ${i.quantity}`)
                        .join(" + ")}
                    </p>
                    {combo.note && (
                      <p className="text-[11px] text-ink-muted mt-1">{combo.note}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border-warm">
                    <div>
                      <span className="text-xs text-ink-muted line-through mr-1.5">
                        ₹{combo.regularTotal}
                      </span>
                      <span className="text-base font-semibold text-accent-olive">
                        ₹{combo.comboPrice}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={(combo.availableSets ?? 1) <= 0}
                      onClick={() =>
                        addToCart(
                          `combo:${combo.id}`,
                          combo.name,
                          combo.comboPrice,
                          combo.availableSets ?? 1
                        )
                      }
                      className="retail-btn-secondary py-1.5 px-3 text-xs disabled:opacity-50"
                    >
                      {(combo.availableSets ?? 1) <= 0 ? (
                        "Out of stock"
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Add
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Active Campaigns & Discounted Items */}
        {(data.campaigns.length > 0 || data.discountedItems.length > 0) && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-ink-primary flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent-amber" />
              <span>Special &amp; Festival Offers</span>
            </h2>
            {data.campaigns.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.campaigns.map((camp) => (
                  <div key={camp.id} className="retail-card p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-sm text-ink-primary">
                        {camp.title}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-accent-sage-soft text-accent-olive">
                        {camp.festival}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary">{camp.message}</p>
                    <div className="space-y-1.5 pt-1">
                      {camp.products.map((cp) => {
                        const storeItem = itemById.get(cp.productId);
                        const inStock = Boolean(storeItem?.inStock && storeItem.availableQuantity > 0);
                        return (
                          <div
                            key={cp.productId}
                            className="p-2 rounded-lg bg-bg-main border border-border-warm flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-ink-primary truncate">
                                {cp.productName}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-ink-muted line-through">
                                  ₹{cp.originalPrice}
                                </span>
                                <span className="font-semibold text-accent-olive">
                                  ₹{cp.offerPrice} ({cp.discountPercent}% off)
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!inStock}
                              onClick={() =>
                                storeItem &&
                                addToCart(
                                  `campaign:${camp.id}:${cp.productId}`,
                                  cp.productName,
                                  cp.offerPrice,
                                  storeItem.availableQuantity
                                )
                              }
                              className="retail-btn-secondary py-1.5 px-3 text-xs shrink-0 disabled:opacity-50"
                            >
                              {inStock ? (
                                <>
                                  <Plus className="w-3.5 h-3.5" /> Add to Cart
                                </>
                              ) : (
                                "Out of stock"
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* All Shop Items */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink-primary">
              Shop Items
            </h2>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search items..."
                  className="retail-input pl-9 sm:w-56"
                />
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="retail-input sm:w-44"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="retail-card p-8 text-center text-sm text-ink-secondary">
              No items match your search.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="retail-card p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <ProductThumbnail
                          name={item.name}
                          category={item.category}
                          imageUrl={item.imageUrl}
                          size="lg"
                        />
                        <div className="min-w-0">
                          <h3 className="font-semibold text-sm text-ink-primary truncate">
                            {item.name}
                          </h3>
                          <p className="text-xs text-ink-secondary">
                            {item.brand || item.category} · {item.availableQuantity}{" "}
                            {item.unit} available
                          </p>
                        </div>
                      </div>
                      {item.discountPercent > 0 && (
                        <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-status-warning-bg text-status-warning">
                          {item.discountPercent}% OFF
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border-warm">
                    <div>
                      {item.sellingPrice < item.mrp && (
                        <span className="text-xs text-ink-muted line-through mr-1.5">
                          ₹{item.mrp}
                        </span>
                      )}
                      <span className="text-base font-semibold text-ink-primary">
                        ₹{item.sellingPrice}
                      </span>
                      <span className="text-[11px] text-ink-secondary">
                        {" "}
                        / {item.unit}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!item.inStock}
                      onClick={() =>
                        addToCart(
                          `item:${item.id}`,
                          item.name,
                          item.sellingPrice,
                          item.availableQuantity
                        )
                      }
                      className="retail-btn-secondary py-1.5 px-3 text-xs disabled:opacity-50"
                    >
                      {item.inStock ? (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Add
                        </>
                      ) : (
                        "Out of stock"
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Added to Cart Pop-up Toast */}
      {addedToast && (
        <div
          key={addedToast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 left-5 sm:left-auto z-40 max-w-sm ml-auto animate-cart-pop"
        >
          <div className="bg-bg-sidebar text-white px-4 py-3 rounded-xl shadow-elevated border border-border-sidebar flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-accent-gold shrink-0" />
              <p className="text-xs sm:text-sm font-medium truncate">
                Added <span className="font-semibold text-white">{addedToast.name}</span> to cart
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAddedToast(null);
                setCartOpen(true);
              }}
              className="text-xs font-semibold text-accent-gold hover:text-white shrink-0 underline underline-offset-2 transition-colors"
            >
              View Bag
            </button>
          </div>
        </div>
      )}

      {/* Order Bag Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-bg-sidebar/45 backdrop-blur-[1px] flex justify-end">
          <div className="bg-white w-full max-w-md h-full border-l border-border-warm shadow-elevated flex flex-col">
            <div className="h-16 px-5 border-b border-border-warm flex items-center justify-between">
              <h2 className="font-semibold text-base text-ink-primary">
                {checkoutStep === "bag"
                  ? `Your Order Bag (${cartCount})`
                  : "Your Details"}
              </h2>
              <button
                type="button"
                onClick={closeCart}
                className="p-1.5 rounded-lg text-ink-secondary hover:bg-bg-secondary"
                aria-label="Close order bag"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {checkoutStep === "bag" ? (
              <>
                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                  {cart.length === 0 ? (
                    <p className="text-sm text-ink-secondary text-center py-10">
                      Your order bag is empty. Add items or combo offers from the store.
                    </p>
                  ) : (
                    cart.map((entry) => (
                      <div
                        key={entry.key}
                        className="p-3 rounded-lg bg-bg-main border border-border-warm flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink-primary truncate">
                            {entry.name}
                          </p>
                          <p className="text-xs text-ink-secondary">
                            ₹{entry.price} each · {entry.max} available
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(entry.key, -1)}
                            className="p-1.5 rounded border border-border-warm bg-white"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={entry.max}
                            value={entry.qty}
                            onChange={(e) => setCartQty(entry.key, Number(e.target.value))}
                            className="w-14 text-center text-sm font-semibold rounded border border-border-warm bg-white py-1"
                            aria-label={`Quantity of ${entry.name}`}
                          />
                          <button
                            type="button"
                            disabled={entry.qty >= entry.max}
                            onClick={() => updateCartQty(entry.key, 1)}
                            className="p-1.5 rounded border border-border-warm bg-white disabled:opacity-40"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="p-5 border-t border-border-warm bg-bg-secondary/50 space-y-3">
                    <div className="flex items-center justify-between text-sm font-semibold">
                      <span>Estimated Total</span>
                      <span>₹{cartTotal}</span>
                    </div>
                    <p className="text-[11px] text-ink-secondary">
                      Final prices are confirmed when you place the order. Stock is held for you for
                      2 hours; pay at the shop when you collect.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCheckoutStep("details")}
                      className="retail-btn-primary w-full"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Review &amp; Place Order</span>
                    </button>
                    <a
                      href={buildWhatsAppOrderUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="retail-btn-secondary w-full"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send Order on WhatsApp instead</span>
                    </a>
                  </div>
                )}
              </>
            ) : (
              <form onSubmit={placeOrder} className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  <div className="rounded-lg border border-border-warm divide-y divide-border-warm">
                    {cart.map((c) => (
                      <div key={c.key} className="px-3 py-2 flex justify-between text-xs gap-2">
                        <span className="text-ink-primary">
                          {c.name} × {c.qty}
                        </span>
                        <span className="text-ink-secondary shrink-0">
                          ₹{(c.price * c.qty).toFixed(2)}
                        </span>
                      </div>
                    ))}
                    <div className="px-3 py-2 flex justify-between text-sm font-semibold">
                      <span>Estimated Total</span>
                      <span>₹{cartTotal}</span>
                    </div>
                  </div>

                  <div>
                    <label className="retail-label">Your Name *</label>
                    <input
                      required
                      minLength={2}
                      value={customer.name}
                      onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                      className="retail-input"
                      autoComplete="name"
                    />
                  </div>
                  <div>
                    <label className="retail-label">Mobile Number *</label>
                    <input
                      required
                      type="tel"
                      inputMode="tel"
                      value={customer.phone}
                      onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                      placeholder="e.g. 98765 43210"
                      className="retail-input"
                      autoComplete="tel"
                    />
                  </div>
                  <div>
                    <label className="retail-label">Email (optional)</label>
                    <input
                      type="email"
                      value={customer.email}
                      onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                      className="retail-input"
                      autoComplete="email"
                    />
                  </div>

                  {orderError && (
                    <div className="p-3 rounded-lg bg-status-danger-bg border border-status-danger/20 text-xs text-status-danger flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{orderError}</span>
                    </div>
                  )}
                </div>
                <div className="p-5 border-t border-border-warm bg-bg-secondary/50 space-y-2">
                  <button type="submit" disabled={placing} className="retail-btn-primary w-full">
                    {placing ? "Placing order..." : "Place Order"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutStep("bag");
                      setOrderError("");
                    }}
                    className="retail-btn-secondary w-full"
                  >
                    Back to bag
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
