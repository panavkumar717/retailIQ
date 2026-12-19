"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Megaphone,
  Download,
  Share2,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Copy,
  Check,
  Search,
  Sparkles,
  Calendar,
  ArrowUpRight,
} from "lucide-react";
import {
  Campaign,
  CampaignProductItem,
  ProductWithBatches,
  ShopProfile,
} from "@/types/retail";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";

const FESTIVALS = [
  "Diwali",
  "Dussehra",
  "Ugadi",
  "Sankranti",
  "Christmas",
  "New Year",
  "Independence Day",
  "Custom Event",
];

const QUICK_DISCOUNTS = [10, 20, 30, 50];

function clampDiscount(val: number): number {
  if (Number.isNaN(val)) return 0;
  return Math.min(100, Math.max(0, Number(val)));
}

export default function PromotionsPage() {
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);

  const [festival, setFestival] = useState("Diwali");
  const [customFestival, setCustomFestival] = useState("");
  const [title, setTitle] = useState("Diwali Special Store Offers");
  const [message, setMessage] = useState(
    "Celebrate with fresh groceries and festive savings at our neighbourhood store!"
  );
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [commonDiscount, setCommonDiscount] = useState(10);
  const [selectedMap, setSelectedMap] = useState<Record<string, number>>({});
  const [productSearch, setProductSearch] = useState("");

  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null);
  const [posterDataUrl, setPosterDataUrl] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [notice, setNotice] = useState<{
    type: "info" | "error" | "success";
    text: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [prodRes, promoRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/promotions"),
      ]);
      const prodJson = await prodRes.json();
      const promoJson = await promoRes.json();

      const activeProds: ProductWithBatches[] = (prodJson.products || []).filter(
        (p: ProductWithBatches) => !p.isArchived && !p.deletedAt && p.batches.length > 0
      );
      setProducts(activeProds);
      setShop(promoJson.shop || null);
      setCampaigns(promoJson.campaigns || []);

      if (activeProds.length >= 2) {
        setSelectedMap((prev) =>
          Object.keys(prev).length > 0
            ? prev
            : {
                [activeProds[0].id]: 10,
                [activeProds[1].id]: 12,
              }
        );
      } else if (activeProds.length === 1) {
        setSelectedMap((prev) =>
          Object.keys(prev).length > 0 ? prev : { [activeProds[0].id]: 10 }
        );
      }
    } catch (err) {
      console.error("Failed to load promotions data:", err);
      setNotice({ type: "error", text: "Failed to load store products and campaigns." });
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const selectedItems: CampaignProductItem[] = useMemo(
    () =>
      products
        .filter((p) => selectedMap[p.id] !== undefined && p.batches[0])
        .map((p) => {
          const b = p.batches[0];
          const orig = b.mrp > 0 ? b.mrp : b.sellingPrice;
          const disc = clampDiscount(selectedMap[p.id] ?? 0);
          return {
            productId: p.id,
            productName: p.name,
            batchId: b.id,
            originalPrice: orig,
            discountPercent: disc,
            offerPrice: Number((orig * (1 - disc / 100)).toFixed(2)),
          };
        }),
    [products, selectedMap]
  );

  const belowCostItems = useMemo(
    () =>
      selectedItems
        .map((item) => {
          const prod = products.find((p) => p.id === item.productId);
          const purchasePrice = prod?.batches[0]?.purchasePrice ?? 0;
          return {
            ...item,
            purchasePrice,
            lossPerUnit: Number((purchasePrice - item.offerPrice).toFixed(2)),
          };
        })
        .filter((item) => item.purchasePrice > 0 && item.offerPrice < item.purchasePrice),
    [selectedItems, products]
  );

  const renderCanvasPoster = useCallback(
    async (customBg: string | null) => {
      const canvas = canvasRef.current;
      if (!canvas || !shop) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const W = 900;
      const H = 1120;
      canvas.width = W;
      canvas.height = H;

      ctx.fillStyle = "#FAF9F6";
      ctx.fillRect(0, 0, W, H);

      if (customBg) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            ctx.globalAlpha = 0.25;
            ctx.drawImage(img, 0, 0, W, H);
            ctx.globalAlpha = 1;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = customBg;
        });
      }

      ctx.strokeStyle = "#1E5647";
      ctx.lineWidth = 4;
      ctx.strokeRect(32, 32, W - 64, H - 64);

      ctx.strokeStyle = "#E8E6DF";
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 48, W - 96, H - 96);

      const activeFest =
        festival === "Custom Event" && customFestival.trim()
          ? customFestival.trim()
          : festival;
      ctx.fillStyle = "#EDF0E8";
      ctx.fillRect(W / 2 - 150, 74, 300, 40);
      ctx.fillStyle = "#68765B";
      ctx.font = "600 18px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(activeFest.toUpperCase() + " SPECIAL", W / 2, 100);

      ctx.fillStyle = "#292B27";
      ctx.font = "700 36px Inter, system-ui, sans-serif";
      ctx.fillText(shop.name, W / 2, 165);

      ctx.fillStyle = "#68765B";
      ctx.font = "600 24px Inter, system-ui, sans-serif";
      ctx.fillText(title, W / 2, 210);

      ctx.fillStyle = "#77786F";
      ctx.font = "400 18px Inter, system-ui, sans-serif";
      ctx.fillText(message.slice(0, 75), W / 2, 250);

      let y = 300;
      const itemsToDraw = selectedItems.slice(0, 5);
      for (const item of itemsToDraw) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(80, y, W - 160, 108);
        ctx.strokeStyle = "#E8E6DF";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(80, y, W - 160, 108);

        ctx.textAlign = "left";
        ctx.fillStyle = "#292B27";
        ctx.font = "600 22px Inter, system-ui, sans-serif";
        ctx.fillText(item.productName.slice(0, 34), 108, y + 44);

        ctx.fillStyle = "#77786F";
        ctx.font = "400 17px Inter, system-ui, sans-serif";
        ctx.fillText(`MRP ₹${item.originalPrice}`, 108, y + 78);

        ctx.textAlign = "right";
        ctx.fillStyle = "#68765B";
        ctx.font = "700 28px Inter, system-ui, sans-serif";
        ctx.fillText(`₹${item.offerPrice}`, W - 108, y + 48);

        ctx.fillStyle = "#B96C5C";
        ctx.font = "600 16px Inter, system-ui, sans-serif";
        ctx.fillText(`${item.discountPercent}% OFF`, W - 108, y + 78);

        y += 124;
      }

      ctx.textAlign = "center";
      ctx.fillStyle = "#F4F2EC";
      ctx.fillRect(80, H - 180, W - 160, 100);
      ctx.fillStyle = "#292B27";
      ctx.font = "600 18px Inter, system-ui, sans-serif";
      ctx.fillText(`Valid: ${startDate} to ${endDate}`, W / 2, H - 140);
      ctx.fillStyle = "#77786F";
      ctx.font = "400 16px Inter, system-ui, sans-serif";
      ctx.fillText(`${shop.address} · ${shop.phone}`, W / 2, H - 106);

      setPosterDataUrl(canvas.toDataURL("image/png"));
    },
    [shop, festival, customFestival, title, message, selectedItems, startDate, endDate]
  );

  useEffect(() => {
    if (shop) {
      renderCanvasPoster(bgImageUrl);
    }
  }, [shop, bgImageUrl, renderCanvasPoster]);

  const handleGeneratePoster = async () => {
    if (selectedItems.length === 0) {
      setNotice({ type: "error", text: "Select at least one product to generate a poster." });
      return;
    }
    setGenerating(true);
    setNotice(null);
    try {
      const res = await fetch("/api/promotions/generate-poster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          festival: festival === "Custom Event" ? customFestival || "Festival" : festival,
          styleNote: title,
        }),
      });
      const json = await res.json();
      if (json.backgroundUrl) {
        setBgImageUrl(json.backgroundUrl);
        await renderCanvasPoster(json.backgroundUrl);
        setNotice({
          type: "success",
          text: "Poster background generated and verified store prices applied.",
        });
      } else {
        await renderCanvasPoster(null);
        setNotice({
          type: "info",
          text:
            json.message ||
            json.error ||
            "Poster rendered with clean editorial template.",
        });
      }
    } catch {
      setNotice({ type: "error", text: "Failed to generate poster." });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveCampaign = async () => {
    if (!title.trim()) {
      setNotice({ type: "error", text: "Campaign title is required." });
      return;
    }
    if (selectedItems.length === 0) {
      setNotice({ type: "error", text: "Select at least one product." });
      return;
    }
    if (endDate < startDate) {
      setNotice({ type: "error", text: "End date cannot be earlier than start date." });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          festival: festival === "Custom Event" ? customFestival.trim() || "Custom" : festival,
          message: message.trim(),
          startDate,
          endDate,
          backgroundUrl: bgImageUrl || undefined,
          products: selectedItems,
          status: "active",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: json.error || "Failed to save campaign." });
        return;
      }
      setNotice({ type: "success", text: "Campaign saved to Promotions history." });
      await loadData();
    } catch {
      setNotice({ type: "error", text: "Network error while saving campaign." });
    } finally {
      setSaving(false);
    }
  };

  const buildShareText = () => {
    const lines = selectedItems
      .slice(0, 5)
      .map(
        (i) =>
          `• ${i.productName}: ₹${i.offerPrice} (${i.discountPercent}% OFF, MRP ₹${i.originalPrice})`
      );
    return `${shop?.name || "Retail IQ"} — ${title}\n${message}\n\n${lines.join(
      "\n"
    )}\n\nValid ${startDate} to ${endDate}. Visit or call ${shop?.phone || ""}`;
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      setNotice({ type: "error", text: "Could not copy offer text to clipboard." });
    }
  };

  const handleNativeShare = async () => {
    const text = buildShareText();
    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        return;
      } catch {
        // User cancelled or share unsupported
      }
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const toggleProduct = (id: string) => {
    setSelectedMap((prev) => {
      const copy = { ...prev };
      if (copy[id] !== undefined) {
        delete copy[id];
        return copy;
      }
      if (Object.keys(copy).length >= 5) {
        setNotice({
          type: "info",
          text: "Maximum 5 products can be featured on one poster. Deselect one to add another.",
        });
        return prev;
      }
      copy[id] = clampDiscount(commonDiscount);
      return copy;
    });
  };

  const applyCommonDiscount = (overridePct?: number) => {
    const pct = clampDiscount(overridePct ?? commonDiscount);
    setCommonDiscount(pct);
    setSelectedMap((prev) => {
      const next: Record<string, number> = {};
      for (const k of Object.keys(prev)) {
        next[k] = pct;
      }
      return next;
    });
  };

  const loadSavedCampaign = (c: Campaign) => {
    const isPreset = FESTIVALS.includes(c.festival);
    setFestival(isPreset ? c.festival : "Custom Event");
    setCustomFestival(isPreset ? "" : c.festival);
    setTitle(c.title);
    setMessage(c.message);
    setStartDate(c.startDate);
    setEndDate(c.endDate);
    setBgImageUrl(c.backgroundUrl || null);

    const nextMap: Record<string, number> = {};
    for (const item of c.products.slice(0, 5)) {
      nextMap[item.productId] = clampDiscount(item.discountPercent);
    }
    setSelectedMap(nextMap);
    setNotice({ type: "info", text: `Loaded "${c.title}" into the campaign builder.` });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const selectedCount = Object.keys(selectedMap).length;

  return (
    <div className="space-y-6">
      {/* Crisp Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary flex items-center gap-2 tracking-tight">
            <Megaphone className="w-5 h-5 text-accent-olive" />
            <span>Promotions Studio</span>
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Design clean festival offer posters with verified store pricing and share in one click.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleGeneratePoster}
            disabled={generating || selectedCount === 0}
            className="retail-btn-secondary h-9 px-3.5 text-xs font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`} />
            <span>{generating ? "Generating..." : "Generate Poster"}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveCampaign}
            disabled={saving || selectedCount === 0}
            className="retail-btn-primary h-9 px-4 text-xs font-medium"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Saving..." : "Save Campaign"}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center gap-2.5 ${
            notice.type === "error"
              ? "bg-status-danger-bg border-status-danger/25 text-status-danger"
              : notice.type === "success"
              ? "bg-status-success-bg border-status-success/25 text-status-success"
              : "bg-status-warning-bg border-status-warning/25 text-status-warning"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Main 2-Column Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Campaign Setup + Product Selection */}
        <div className="lg:col-span-7 space-y-5">
          {/* Card 1: Campaign Details */}
          <div className="retail-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border-warm pb-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-accent-sage-soft text-accent-olive text-[11px] font-bold flex items-center justify-center">
                  1
                </span>
                <h2 className="text-sm font-semibold text-ink-primary">
                  Campaign Details
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary bg-bg-secondary px-2.5 py-1 rounded-full">
                <Calendar className="w-3 h-3 text-accent-olive" />
                {startDate} – {endDate}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-4">
                <label className="retail-label">Festival / Event</label>
                <select
                  value={festival}
                  onChange={(e) => {
                    const nextFest = e.target.value;
                    setFestival(nextFest);
                    if (nextFest !== "Custom Event") {
                      setTitle(`${nextFest} Special Store Offers`);
                    }
                  }}
                  className="retail-input h-9 text-xs"
                >
                  {FESTIVALS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              {festival === "Custom Event" && (
                <div className="sm:col-span-4">
                  <label className="retail-label">Custom Event</label>
                  <input
                    type="text"
                    value={customFestival}
                    onChange={(e) => setCustomFestival(e.target.value)}
                    placeholder="e.g. Weekend Sale"
                    className="retail-input h-9 text-xs"
                  />
                </div>
              )}

              <div
                className={
                  festival === "Custom Event" ? "sm:col-span-4" : "sm:col-span-8"
                }
              >
                <label className="retail-label">Campaign Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter poster headline"
                  className="retail-input h-9 text-xs"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="retail-label">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="retail-input h-9 text-xs"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="retail-label">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="retail-input h-9 text-xs"
                />
              </div>

              <div className="sm:col-span-12">
                <div className="flex items-center justify-between mb-1">
                  <label className="retail-label mb-0">Promotional Tagline</label>
                  <span className="text-[11px] text-ink-secondary">
                    {Math.min(message.length, 75)}/75 on poster
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Short tagline shown on your poster and shared message"
                  className="retail-input text-xs resize-none"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Select Products & Discounts */}
          <div className="retail-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-warm pb-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-accent-sage-soft text-accent-olive text-[11px] font-bold flex items-center justify-center">
                  2
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-ink-primary">
                    Select Products &amp; Discounts
                  </h2>
                </div>
              </div>

              <span className="text-xs font-medium text-ink-secondary">
                <span className="font-semibold text-ink-primary">{selectedCount}</span> / 5
                selected
              </span>
            </div>

            {/* Crisp Toolbar: Search + Unified Discount Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-ink-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products..."
                  className="retail-input h-9 pl-8 text-xs w-full"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <div className="inline-flex rounded-lg border border-border-warm bg-bg-secondary/60 p-0.5">
                  {QUICK_DISCOUNTS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyCommonDiscount(pct)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        commonDiscount === pct
                          ? "bg-white text-ink-primary shadow-sm"
                          : "text-ink-secondary hover:text-ink-primary"
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>

                <div className="flex items-center">
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={commonDiscount}
                      onChange={(e) =>
                        setCommonDiscount(clampDiscount(Number(e.target.value)))
                      }
                      aria-label="Custom bulk discount percentage"
                      className="retail-input h-9 w-16 pr-5 pl-2 text-xs text-right rounded-r-none border-r-0"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-ink-secondary pointer-events-none">
                      %
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyCommonDiscount()}
                    className="h-9 px-3 rounded-r-lg border border-border-warm bg-bg-secondary text-xs font-medium text-ink-primary hover:bg-accent-sage-soft/60 transition-colors whitespace-nowrap"
                  >
                    Apply All
                  </button>
                </div>
              </div>
            </div>

            {/* Crisp Product Rows */}
            <div className="max-h-[340px] overflow-y-auto divide-y divide-border-warm border border-border-warm rounded-xl bg-white">
              {filteredProducts.length === 0 ? (
                <p className="text-xs text-ink-secondary text-center py-10">
                  No matching products found.
                </p>
              ) : (
                filteredProducts.map((p) => {
                  const isSelected = selectedMap[p.id] !== undefined;
                  const batch = p.batches[0];
                  const mrp = batch?.mrp || batch?.sellingPrice || 0;
                  const purchasePrice = batch?.purchasePrice ?? 0;
                  const disc = isSelected ? clampDiscount(selectedMap[p.id]) : 0;
                  const discountedRate = Number((mrp * (1 - disc / 100)).toFixed(2));
                  const isBelowCost =
                    isSelected && purchasePrice > 0 && discountedRate < purchasePrice;
                  const lossPerUnit = Number(
                    (purchasePrice - discountedRate).toFixed(2)
                  );

                  return (
                    <div
                      key={p.id}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        isBelowCost
                          ? "bg-status-danger-bg/45"
                          : isSelected
                          ? "bg-accent-sage-soft/30"
                          : "hover:bg-bg-main/60"
                      }`}
                    >
                      <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleProduct(p.id)}
                          className="rounded border-border-strong text-accent-olive shrink-0"
                        />
                        <ProductThumbnail
                          name={p.name}
                          category={p.category}
                          imageUrl={p.imageUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink-primary">
                            {p.name}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-ink-secondary mt-0.5">
                            <span>MRP ₹{mrp}</span>
                            <span>·</span>
                            <span>Cost ₹{purchasePrice}</span>
                            {isSelected && (
                              <>
                                <span>·</span>
                                <span
                                  className={`font-semibold ${
                                    isBelowCost
                                      ? "text-status-danger"
                                      : "text-accent-olive"
                                  }`}
                                >
                                  Offer ₹{discountedRate}
                                </span>
                              </>
                            )}
                          </div>
                          {isBelowCost && (
                            <p className="text-[11px] font-medium text-status-danger mt-0.5">
                              Below cost by ₹{lossPerUnit}/unit
                            </p>
                          )}
                        </div>
                      </label>

                      {isSelected ? (
                        <div className="relative shrink-0">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={selectedMap[p.id]}
                            onChange={(e) =>
                              setSelectedMap({
                                ...selectedMap,
                                [p.id]: clampDiscount(Number(e.target.value)),
                              })
                            }
                            aria-label={`Discount percentage for ${p.name}`}
                            className="retail-input h-8 w-16 pr-5 pl-2 text-xs font-semibold text-right"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-ink-secondary pointer-events-none">
                            %
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleProduct(p.id)}
                          className="shrink-0 text-[11px] font-medium text-ink-secondary hover:text-accent-olive px-2 py-1 rounded-md hover:bg-bg-secondary"
                        >
                          Select
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {belowCostItems.length > 0 && (
              <div className="p-3 rounded-lg bg-status-danger-bg border border-status-danger/25 text-xs text-status-danger flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Below-Cost Pricing Warning</p>
                  <p className="mt-0.5 text-[11px]">
                    {belowCostItems
                      .map(
                        (i) =>
                          `${i.productName} (Offer ₹${i.offerPrice} vs Cost ₹${i.purchasePrice})`
                      )
                      .join(", ")}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Sticky Poster Preview & Share */}
        <div className="lg:col-span-5 retail-card p-5 space-y-4 lg:sticky lg:top-4">
          <div className="flex items-center justify-between border-b border-border-warm pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent-olive" />
              <h2 className="text-sm font-semibold text-ink-primary">
                Live Poster Preview
              </h2>
            </div>
            {posterDataUrl && (
              <a
                href={posterDataUrl}
                download={`${festival.replace(/\s+/g, "-")}-Poster.png`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-olive hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </a>
            )}
          </div>

          <canvas ref={canvasRef} className="hidden" />

          <div className="rounded-xl border border-border-warm bg-bg-secondary/45 p-4 flex items-center justify-center">
            {posterDataUrl ? (
              <img
                src={posterDataUrl}
                alt="Festival Poster Preview"
                className="w-full max-w-[340px] rounded-lg border border-border-warm shadow-sm bg-white"
              />
            ) : (
              <p className="text-xs text-ink-secondary py-20 text-center">
                Select products to preview your promotional poster.
              </p>
            )}
          </div>

          <div className="pt-1 space-y-2">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Share Campaign
            </p>
            <div className="grid grid-cols-3 gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(buildShareText())}`}
                target="_blank"
                rel="noopener noreferrer"
                className="retail-btn-primary h-9 justify-center text-xs"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={handleCopyText}
                className="retail-btn-secondary h-9 justify-center text-xs"
              >
                {copiedText ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-status-success" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleNativeShare}
                className="retail-btn-secondary h-9 justify-center text-xs"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Campaigns */}
      {campaigns.length > 0 && (
        <div className="retail-card p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-border-warm pb-3">
            <h2 className="text-sm font-semibold text-ink-primary">
              Saved Campaigns
            </h2>
            <span className="text-xs text-ink-secondary">
              {campaigns.length} campaign{campaigns.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {campaigns.map((c) => (
              <div
                key={c.id}
                className="p-3.5 rounded-xl bg-bg-main/70 border border-border-warm hover:border-accent-sage transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-xs text-ink-primary truncate">
                      {c.title}
                    </p>
                    <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium bg-accent-sage-soft text-accent-olive">
                      {c.festival}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-secondary mt-1 line-clamp-2">
                    {c.message}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border-warm/80 text-[11px] text-ink-secondary">
                  <span>
                    {c.startDate} – {c.endDate} · {c.products.length} items
                  </span>
                  <button
                    type="button"
                    onClick={() => loadSavedCampaign(c)}
                    className="inline-flex items-center gap-0.5 font-medium text-accent-olive hover:underline"
                  >
                    <span>Load</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
