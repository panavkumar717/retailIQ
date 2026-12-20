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
  Plus,
  Layers,
  Tag,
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

const POSTER_THEMES = {
  forest: {
    label: "Forest",
    dot: "#1E5647",
    canvasBg: "#F6F4EE",
    headerStart: "#162420",
    headerEnd: "#1E5647",
    accent: "#D69E36",
    pillBg: "#C86D2D",
    tagline: "#D4E7DF",
    price: "#1E5647",
    badgeBg: "#FDF0E6",
    badgeText: "#C86D2D",
    footerBg: "#162420",
  },
  saffron: {
    label: "Saffron",
    dot: "#C86D2D",
    canvasBg: "#FFF9F2",
    headerStart: "#7C2D12",
    headerEnd: "#C86D2D",
    accent: "#FBBF24",
    pillBg: "#162420",
    tagline: "#FDE68A",
    price: "#9A3412",
    badgeBg: "#FEF3C7",
    badgeText: "#B45309",
    footerBg: "#431407",
  },
  indigo: {
    label: "Royal",
    dot: "#312E81",
    canvasBg: "#F5F7FF",
    headerStart: "#1E1B4B",
    headerEnd: "#3730A3",
    accent: "#F59E0B",
    pillBg: "#D97706",
    tagline: "#C7D2FE",
    price: "#312E81",
    badgeBg: "#EEF2FF",
    badgeText: "#4338CA",
    footerBg: "#1E1B4B",
  },
  minimal: {
    label: "Minimal",
    dot: "#181D1A",
    canvasBg: "#FFFFFF",
    headerStart: "#181D1A",
    headerEnd: "#2D3631",
    accent: "#4E8B78",
    pillBg: "#1E5647",
    tagline: "#D1D5DB",
    price: "#181D1A",
    badgeBg: "#E5F0EC",
    badgeText: "#1E5647",
    footerBg: "#181D1A",
  },
} as const;

type PosterThemeKey = keyof typeof POSTER_THEMES;

function clampDiscount(val: number): number {
  if (Number.isNaN(val)) return 0;
  return Math.min(100, Math.max(0, Number(val)));
}

function formatINR(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export default function PromotionsPage() {
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);

  const [studioTab, setStudioTab] = useState<"builder" | "saved">("builder");
  const [builderStep, setBuilderStep] = useState<"details" | "products">("details");
  const [posterTheme, setPosterTheme] = useState<PosterThemeKey>("forest");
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
  const [aiPosterUrl, setAiPosterUrl] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"template" | "ai">("template");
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

      const theme = POSTER_THEMES[posterTheme];
      const W = 900;
      const H = 1120;
      canvas.width = W;
      canvas.height = H;

      ctx.fillStyle = theme.canvasBg;
      ctx.fillRect(0, 0, W, H);

      if (customBg) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            ctx.globalAlpha = 0.2;
            ctx.drawImage(img, 0, 0, W, H);
            ctx.globalAlpha = 1;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = customBg;
        });
      }

      const headerGrad = ctx.createLinearGradient(0, 0, W, 275);
      headerGrad.addColorStop(0, theme.headerStart);
      headerGrad.addColorStop(1, theme.headerEnd);
      ctx.fillStyle = headerGrad;
      ctx.fillRect(0, 0, W, 275);

      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.beginPath();
      ctx.arc(80, 50, 110, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(W - 60, 220, 130, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.accent;
      ctx.fillRect(0, 275, W, 6);

      const activeFest =
        festival === "Custom Event" && customFestival.trim()
          ? customFestival.trim()
          : festival;

      ctx.fillStyle = theme.pillBg;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 140, 34, 280, 36, 18);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 15px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(activeFest.toUpperCase() + " SPECIAL", W / 2, 57);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 38px Inter, system-ui, sans-serif";
      ctx.fillText(shop.name, W / 2, 122);

      ctx.fillStyle = theme.accent;
      ctx.font = "600 24px Inter, system-ui, sans-serif";
      ctx.fillText(title, W / 2, 170);

      ctx.fillStyle = theme.tagline;
      ctx.font = "400 17px Inter, system-ui, sans-serif";
      ctx.fillText(message.slice(0, 75), W / 2, 215);

      const itemsToDraw = selectedItems.slice(0, 5);
      const bodyTop = 305;
      const bodyBottom = H - 140;
      const cardH = 114;
      const cardGap = 16;
      const totalStackH =
        itemsToDraw.length * cardH + Math.max(0, itemsToDraw.length - 1) * cardGap;
      let y =
        itemsToDraw.length < 5
          ? bodyTop + Math.max(0, Math.floor((bodyBottom - bodyTop - totalStackH) / 2))
          : bodyTop;

      for (const item of itemsToDraw) {
        ctx.fillStyle = "rgba(22, 36, 32, 0.06)";
        ctx.beginPath();
        ctx.roundRect(64, y + 4, W - 128, cardH, 16);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.roundRect(64, y, W - 128, cardH, 16);
        ctx.fill();

        ctx.strokeStyle = "#E2DDD2";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.fillStyle = "#181D1A";
        ctx.font = "700 22px Inter, system-ui, sans-serif";
        ctx.fillText(item.productName.slice(0, 32), 92, y + 46);

        const mrpText = `MRP ₹${item.originalPrice}`;
        ctx.fillStyle = "#78827C";
        ctx.font = "500 17px Inter, system-ui, sans-serif";
        ctx.fillText(mrpText, 92, y + 82);
        const mrpWidth = ctx.measureText(mrpText).width;
        ctx.strokeStyle = "#78827C";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(92, y + 76);
        ctx.lineTo(92 + mrpWidth, y + 76);
        ctx.stroke();

        ctx.textAlign = "right";
        ctx.fillStyle = theme.price;
        ctx.font = "700 30px Inter, system-ui, sans-serif";
        ctx.fillText(`₹${item.offerPrice}`, W - 210, y + 66);

        ctx.fillStyle = theme.badgeBg;
        ctx.beginPath();
        ctx.roundRect(W - 190, y + 36, 102, 40, 20);
        ctx.fill();
        ctx.strokeStyle = theme.badgeText;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.fillStyle = theme.badgeText;
        ctx.font = "700 16px Inter, system-ui, sans-serif";
        ctx.fillText(`${item.discountPercent}% OFF`, W - 139, y + 62);

        y += cardH + cardGap;
      }

      ctx.fillStyle = theme.footerBg;
      ctx.fillRect(0, H - 120, W, 120);
      ctx.textAlign = "center";
      ctx.fillStyle = theme.accent;
      ctx.font = "600 18px Inter, system-ui, sans-serif";
      ctx.fillText(`Offer Valid: ${startDate} to ${endDate}`, W / 2, H - 72);
      ctx.fillStyle = "#F5F3ED";
      ctx.font = "400 16px Inter, system-ui, sans-serif";
      ctx.fillText(`${shop.address} · ${shop.phone}`, W / 2, H - 36);

      setPosterDataUrl(canvas.toDataURL("image/png"));
    },
    [
      shop,
      posterTheme,
      festival,
      customFestival,
      title,
      message,
      selectedItems,
      startDate,
      endDate,
    ]
  );

  useEffect(() => {
    if (shop) {
      renderCanvasPoster(bgImageUrl);
    }
  }, [shop, bgImageUrl, renderCanvasPoster]);

  const downloadPosterPng = async (url: string, filename: string) => {
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("Poster could not be loaded"));
        image.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      context.drawImage(image, 0, 0);
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = filename;
      link.click();
    } catch {
      setNotice({ type: "error", text: "Could not download the poster as PNG. Please generate it again." });
    }
  };

  const handleGeneratePoster = async () => {
    if (selectedItems.length === 0) {
      setNotice({ type: "error", text: "Select at least one product to generate a poster." });
      return;
    }
    setGenerating(true);
    setNotice(null);
    try {
      const activeFest =
        festival === "Custom Event" && customFestival.trim()
          ? customFestival.trim()
          : festival;
      const res = await fetch("/api/promotions/generate-poster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "full",
          festival: activeFest,
          title: title.trim(),
          message: message.trim(),
          startDate,
          endDate,
          shopName: shop?.name,
          shopAddress: shop?.address,
          shopPhone: shop?.phone,
          theme: posterTheme,
          products: selectedItems,
        }),
      });
      const json = await res.json();
      if (json.posterUrl) {
        setAiPosterUrl(json.posterUrl);
        setPreviewMode("ai");
        if (json.source === "local") {
          console.info(json.message);
        } else {
          setNotice({
            type: "success",
            text: json.usedDedicatedKey
              ? `Full AI poster designed for ${activeFest} using GEMINI_POSTER_API_KEY.`
              : `Full AI poster designed for ${activeFest} with Gemini.`,
          });
        }
      } else if (json.backgroundUrl) {
        setBgImageUrl(json.backgroundUrl);
        setPreviewMode("template");
        await renderCanvasPoster(json.backgroundUrl);
        setNotice({
          type: "success",
          text: "Poster background generated and verified store prices applied.",
        });
      } else {
        setPreviewMode("template");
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
    setStudioTab("builder");
    setNotice({ type: "info", text: `Loaded "${c.title}" into the campaign builder.` });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const selectedCount = Object.keys(selectedMap).length;

  const activePosterUrl =
    previewMode === "ai" && aiPosterUrl ? aiPosterUrl : posterDataUrl;

  return (
    <div className="space-y-5">
      <canvas ref={canvasRef} className="hidden" />

      {/* Header + Segmented Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary flex items-center gap-2 tracking-tight">
            <Megaphone className="w-5 h-5 text-accent-olive" />
            <span>Promotions Studio</span>
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Design festival offer posters with verified store prices and share in one click.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-bg-secondary border border-border-warm self-start">
          <button
            type="button"
            onClick={() => setStudioTab("builder")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
              studioTab === "builder"
                ? "bg-white text-ink-primary shadow-card"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-accent-olive" />
            <span>Poster Builder</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab("saved")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
              studioTab === "saved"
                ? "bg-white text-ink-primary shadow-card"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-accent-amber" />
            <span>Saved Campaigns</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                studioTab === "saved"
                  ? "bg-accent-amber-soft text-accent-amber"
                  : "bg-white/70 text-ink-secondary"
              }`}
            >
              {campaigns.length}
            </span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center gap-2.5 animate-fade-in-up ${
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

      {/* TAB 1: POSTER BUILDER */}
      {studioTab === "builder" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start animate-fade-in-up">
          {/* Left Column: Clean 2-Step Workspace */}
          <div className="lg:col-span-7 xl:col-span-8 retail-card p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBuilderStep("details")}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                    builderStep === "details"
                      ? "bg-accent-olive text-white border-accent-olive shadow-sm"
                      : "bg-bg-main text-ink-secondary border-border-warm hover:bg-bg-secondary hover:text-ink-primary"
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${
                      builderStep === "details"
                        ? "bg-white/20 text-white"
                        : "bg-bg-secondary text-ink-primary"
                    }`}
                  >
                    1
                  </span>
                  <span>Event &amp; Headline</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBuilderStep("products")}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                    builderStep === "products"
                      ? "bg-accent-olive text-white border-accent-olive shadow-sm"
                      : "bg-bg-main text-ink-secondary border-border-warm hover:bg-bg-secondary hover:text-ink-primary"
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${
                      builderStep === "products"
                        ? "bg-white/20 text-white"
                        : "bg-bg-secondary text-ink-primary"
                    }`}
                  >
                    2
                  </span>
                  <span>Featured Products</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                      builderStep === "products"
                        ? "bg-white/20 text-white"
                        : "bg-accent-sage-soft text-accent-olive"
                    }`}
                  >
                    {selectedCount}/5
                  </span>
                </button>
              </div>

              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary bg-bg-secondary/70 px-2.5 py-1 rounded-full tabular-nums">
                <Calendar className="w-3 h-3 text-accent-olive" />
                {startDate} → {endDate}
              </span>
            </div>

            {/* STEP 1: EVENT & HEADLINE */}
            {builderStep === "details" && (
              <div className="space-y-4 animate-fade-in-up">
                <div className="space-y-2">
                  <label className="retail-label">Choose Festival / Occasion</label>
                  <div className="flex flex-wrap gap-1.5">
                    {FESTIVALS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => {
                          setFestival(f);
                          if (f !== "Custom Event") {
                            setTitle(`${f} Special Store Offers`);
                          }
                        }}
                        className={`retail-pill ${
                          festival === f ? "retail-pill-active" : "retail-pill-idle"
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                  {festival === "Custom Event" && (
                    <div className="sm:col-span-4">
                      <label className="retail-label">Custom Event Name</label>
                      <input
                        type="text"
                        value={customFestival}
                        onChange={(e) => setCustomFestival(e.target.value)}
                        placeholder="e.g. Weekend Sale"
                        className="retail-input py-2 text-xs"
                      />
                    </div>
                  )}

                  <div
                    className={
                      festival === "Custom Event" ? "sm:col-span-8" : "sm:col-span-12"
                    }
                  >
                    <label className="retail-label">Campaign Title</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Enter poster headline"
                      className="retail-input py-2 text-xs"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="retail-label">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="retail-input py-2 text-xs"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="retail-label">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      min={startDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="retail-input py-2 text-xs"
                    />
                  </div>

                  <div className="sm:col-span-12">
                    <div className="flex items-center justify-between mb-1">
                      <label className="retail-label mb-0">Promotional Tagline</label>
                      <span className="text-[11px] text-ink-secondary tabular-nums">
                        {Math.min(message.length, 75)}/75 chars on poster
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

                <div className="flex justify-end pt-2 border-t border-border-warm">
                  <button
                    type="button"
                    onClick={() => setBuilderStep("products")}
                    className="retail-btn-primary py-2 px-4 text-xs"
                  >
                    <span>Next: Pick Featured Products ({selectedCount}/5)</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: VISUAL PRODUCT PICKER */}
            {builderStep === "products" && (
              <div className="space-y-4 animate-fade-in-up">
                {selectedItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl bg-bg-main border border-border-warm">
                    <span className="text-[11px] font-semibold text-ink-secondary px-1">
                      Featured:
                    </span>
                    {selectedItems.map((item) => (
                      <button
                        key={item.productId}
                        type="button"
                        onClick={() => toggleProduct(item.productId)}
                        title="Click to remove from poster"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-accent-olive/40 text-[11px] font-medium text-ink-primary hover:bg-status-danger-bg hover:border-status-danger/40 hover:text-status-danger transition-colors"
                      >
                        <span className="truncate max-w-[120px]">
                          {item.productName}
                        </span>
                        <span className="font-semibold text-accent-olive">
                          -{item.discountPercent}%
                        </span>
                        <span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-ink-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search products to feature..."
                      className="retail-input py-2 pl-8 text-xs w-full"
                    />
                  </div>

                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <div className="inline-flex rounded-lg border border-border-warm bg-bg-secondary/60 p-0.5">
                      {QUICK_DISCOUNTS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => applyCommonDiscount(pct)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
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
                          className="retail-input h-8 w-16 pr-5 pl-2 text-xs text-right rounded-r-none border-r-0 tabular-nums"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-ink-secondary pointer-events-none">
                          %
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => applyCommonDiscount()}
                        className="h-8 px-3 rounded-r-lg border border-border-warm bg-bg-secondary text-xs font-medium text-ink-primary hover:bg-accent-sage-soft/60 transition-colors whitespace-nowrap"
                      >
                        Apply All
                      </button>
                    </div>
                  </div>
                </div>

                {filteredProducts.length === 0 ? (
                  <p className="text-xs text-ink-secondary text-center py-10 border border-dashed border-border-warm rounded-xl">
                    No matching products found.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[520px] overflow-y-auto pr-1">
                    {filteredProducts.map((p) => {
                      const isSelected = selectedMap[p.id] !== undefined;
                      const batch = p.batches[0];
                      const mrp = batch?.mrp || batch?.sellingPrice || 0;
                      const purchasePrice = batch?.purchasePrice ?? 0;
                      const disc = isSelected ? clampDiscount(selectedMap[p.id]) : 0;
                      const discountedRate = Number((mrp * (1 - disc / 100)).toFixed(2));
                      const isBelowCost =
                        isSelected && purchasePrice > 0 && discountedRate < purchasePrice;

                      const activePosterUrl =
    previewMode === "ai" && aiPosterUrl ? aiPosterUrl : posterDataUrl;

  return (
                        <div
                          key={p.id}
                          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 ${
                            isBelowCost
                              ? "border-status-danger/50 bg-status-danger-bg/25 shadow-sm"
                              : isSelected
                              ? "border-accent-olive bg-accent-sage-soft/20 shadow-sm"
                              : "border-border-warm bg-bg-main/50 hover:border-accent-sage hover:bg-white hover:shadow-card"
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <ProductThumbnail
                              name={p.name}
                              category={p.category}
                              imageUrl={p.imageUrl}
                              size="md"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-ink-primary truncate">
                                {p.name}
                              </p>
                              <p className="text-[11px] text-ink-secondary truncate">
                                MRP {formatINR(mrp)} · Cost {formatINR(purchasePrice)}
                              </p>
                              {isSelected && (
                                <p
                                  className={`text-xs font-bold mt-1 tabular-nums ${
                                    isBelowCost ? "text-status-danger" : "text-accent-olive"
                                  }`}
                                >
                                  Offer: {formatINR(discountedRate)}
                                  {isBelowCost && " (Below cost)"}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-warm/80">
                            {isSelected ? (
                              <>
                                <div className="relative w-20">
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
                                    className="retail-input py-1 px-2 pr-5 text-xs font-semibold text-right tabular-nums"
                                  />
                                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-ink-secondary pointer-events-none">
                                    %
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleProduct(p.id)}
                                  className="px-2.5 py-1 rounded-lg bg-accent-olive text-white text-xs font-medium hover:bg-accent-olive-hover transition-colors"
                                >
                                  Selected
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="text-[11px] text-ink-secondary truncate">
                                  {p.category}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleProduct(p.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border-warm bg-white text-ink-primary text-xs font-medium hover:bg-bg-secondary transition-colors"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Feature</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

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

                <div className="flex justify-start pt-2 border-t border-border-warm">
                  <button
                    type="button"
                    onClick={() => setBuilderStep("details")}
                    className="retail-btn-secondary py-2 px-3.5 text-xs"
                  >
                    ← Back to Event &amp; Headline
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Sticky Poster Studio & Share */}
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4">
            <div className="retail-card overflow-hidden">
              <div className="bg-bg-sidebar text-white px-5 py-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-accent-gold" />
                  <span className="text-sm font-semibold">Live Poster</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex items-center gap-1.5 bg-white/10 px-2 py-1 rounded-full"
                    aria-label="Poster color theme"
                  >
                    {(Object.keys(POSTER_THEMES) as PosterThemeKey[]).map((key) => {
                      const t = POSTER_THEMES[key];
                      const active = posterTheme === key;
                      const activePosterUrl =
    previewMode === "ai" && aiPosterUrl ? aiPosterUrl : posterDataUrl;

  return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPosterTheme(key)}
                          title={`${t.label} theme`}
                          aria-label={`${t.label} poster theme`}
                          className={`w-4 h-4 rounded-full transition-transform ${
                            active
                              ? "ring-2 ring-white scale-110"
                              : "opacity-75 hover:opacity-100 hover:scale-105"
                          }`}
                          style={{ backgroundColor: t.dot }}
                        />
                      );
                    })}
                  </div>
                  {activePosterUrl && (
                    <a
                      href={activePosterUrl}
                      onClick={(event) => {
                        event.preventDefault();
                        if (activePosterUrl) {
                          void downloadPosterPng(activePosterUrl, `${festival.replace(/\s+/g, "-")}-Poster.png`);
                        }
                      }}
                      download={`${festival.replace(/\s+/g, "-")}-${previewMode === "ai" && aiPosterUrl ? "AI-" : ""}Poster.png`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-gold hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PNG</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="bg-bg-secondary/50 p-4 flex flex-col items-center justify-center gap-3">
                {aiPosterUrl && (
                  <div className="inline-flex p-0.5 rounded-lg bg-white border border-border-warm shadow-sm">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("ai")}
                      className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        previewMode === "ai"
                          ? "bg-accent-olive text-white"
                          : "text-ink-secondary hover:text-ink-primary"
                      }`}
                    >
                      AI Design
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("template")}
                      className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        previewMode === "template"
                          ? "bg-accent-olive text-white"
                          : "text-ink-secondary hover:text-ink-primary"
                      }`}
                    >
                      Template
                    </button>
                  </div>
                )}

                {activePosterUrl ? (
                  <img
                    src={activePosterUrl}
                    alt={
                      previewMode === "ai" && aiPosterUrl
                        ? "Designed Poster"
                        : "Festival Poster Preview"
                    }
                    className="w-full max-w-[320px] rounded-lg border border-border-warm shadow-elevated bg-white"
                  />
                ) : (
                  <p className="text-xs text-ink-secondary py-20 text-center">
                    Select products to preview your promotional poster.
                  </p>
                )}
              </div>

              <div className="p-4 space-y-3 border-t border-border-warm bg-white">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleGeneratePoster}
                    disabled={generating || selectedCount === 0}
                    className="retail-btn-secondary py-2 text-xs"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`}
                    />
                    <span>{generating ? "Designing..." : "AI Design Poster"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCampaign}
                    disabled={saving || selectedCount === 0}
                    className="retail-btn-primary py-2 text-xs"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? "Saving..." : "Save Campaign"}</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-border-warm space-y-2">
                  <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
                    Share Campaign
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(buildShareText())}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="retail-btn-primary py-2 justify-center text-xs"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyText}
                      className="retail-btn-secondary py-2 justify-center text-xs"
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
                      className="retail-btn-secondary py-2 justify-center text-xs"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SAVED CAMPAIGNS */}
      {studioTab === "saved" && (
        <div className="retail-card p-4 sm:p-5 space-y-4 animate-fade-in-up">
          <div className="flex items-center justify-between border-b border-border-warm pb-3">
            <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
              <Tag className="w-4 h-4 text-accent-amber" />
              <span>Saved Campaigns</span>
            </h2>
            <span className="text-xs text-ink-secondary tabular-nums">
              {campaigns.length} campaign{campaigns.length === 1 ? "" : "s"}
            </span>
          </div>

          {campaigns.length === 0 ? (
            <div className="py-12 text-center text-sm text-ink-secondary border border-dashed border-border-warm rounded-xl">
              No saved campaigns yet. Build a poster in the Poster Builder tab and click Save Campaign.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {campaigns.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl bg-bg-main/60 border border-border-warm hover:bg-white hover:border-accent-sage hover:shadow-card transition-all duration-200 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm text-ink-primary truncate">
                        {c.title}
                      </p>
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent-sage-soft text-accent-olive">
                        {c.festival}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary mt-1 line-clamp-2">
                      {c.message}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {c.products.slice(0, 3).map((item, idx) => (
                      <span
                        key={`${c.id}-${idx}`}
                        className="px-2 py-0.5 rounded-md bg-white border border-border-warm text-[11px] font-medium text-ink-primary"
                      >
                        {item.productName} ({item.discountPercent}% off)
                      </span>
                    ))}
                    {c.products.length > 3 && (
                      <span className="px-2 py-0.5 rounded-md bg-bg-secondary text-[11px] text-ink-secondary">
                        +{c.products.length - 3} more
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-border-warm/80 text-xs text-ink-secondary">
                    <span className="tabular-nums">
                      {c.startDate} – {c.endDate}
                    </span>
                    <button
                      type="button"
                      onClick={() => loadSavedCampaign(c)}
                      className="inline-flex items-center gap-1 font-semibold text-accent-olive hover:underline"
                    >
                      <span>Load in Studio</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
