"use client";

import React, { useEffect, useState } from "react";
import { Settings, CheckCircle2, RotateCcw } from "lucide-react";
import { ShopProfile } from "@/types/retail";

export default function SettingsPage() {
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingSocial, setSavingSocial] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((json) => {
        setShop(json.shop);
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop) return;
    setSaving(true);
    setNotice("");
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shop),
      });
      if (res.ok) {
        const json = await res.json();
        setShop(json.shop);
        setNotice("Shop details updated successfully.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop) return;
    setSavingSocial(true);
    setNotice("");
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          whatsappNumber: shop.whatsappNumber || "",
          instagramHandle: shop.instagramHandle || "",
          facebookPage: shop.facebookPage || "",
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setShop(json.shop);
        setNotice("Social integration accounts saved.");
      }
    } finally {
      setSavingSocial(false);
    }
  };

  const handleResetDemo = async () => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_demo" }),
    });
    if (res.ok) {
      const json = await res.json();
      setShop(json.shop);
      setNotice("Store data reset to initial sample inventory.");
    }
  };

  if (!shop) {
    return (
      <div className="retail-card p-8 text-center text-sm text-ink-secondary">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary flex items-center gap-2">
          <Settings className="w-5 h-5 text-accent-olive" />
          <span>Settings & Integrations</span>
        </h1>
        <p className="text-sm text-ink-secondary">
          Manage your shop profile, contact details for promotional posters, and social sharing accounts.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-status-success-bg border border-status-success/25 text-xs text-status-success flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Shop Profile */}
        <div className="retail-card p-5">
          <h2 className="text-base font-semibold text-ink-primary mb-4">
            Shop Profile
          </h2>
          <form onSubmit={handleSave} className="space-y-3.5">
            <div>
              <label className="retail-label">Shop Name</label>
              <input
                required
                value={shop.name}
                onChange={(e) => setShop({ ...shop, name: e.target.value })}
                className="retail-input"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="retail-label">Owner Name</label>
                <input
                  value={shop.ownerName}
                  onChange={(e) => setShop({ ...shop, ownerName: e.target.value })}
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Business Type</label>
                <input
                  value={shop.businessType}
                  onChange={(e) =>
                    setShop({ ...shop, businessType: e.target.value })
                  }
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Phone</label>
                <input
                  value={shop.phone}
                  onChange={(e) => setShop({ ...shop, phone: e.target.value })}
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">GST Number</label>
                <input
                  value={shop.gstNumber}
                  onChange={(e) => setShop({ ...shop, gstNumber: e.target.value })}
                  className="retail-input"
                />
              </div>
            </div>
            <div>
              <label className="retail-label">Store Address</label>
              <textarea
                rows={2}
                value={shop.address}
                onChange={(e) => setShop({ ...shop, address: e.target.value })}
                className="retail-input"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="retail-btn-primary"
            >
              {saving ? "Saving..." : "Save Shop Profile"}
            </button>
          </form>
        </div>

        {/* Social Media Integration Inputs */}
        <div className="space-y-5">
          <div className="retail-card p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">
                Social Integrations
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                Enter your store&apos;s WhatsApp, Instagram, and Facebook details for promotional campaigns.
              </p>
            </div>

            <form onSubmit={handleSaveSocial} className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="retail-label mb-0">WhatsApp Integration</label>
                  <span
                    className={`text-[11px] font-medium ${
                      shop.whatsappNumber?.trim()
                        ? "text-status-success"
                        : "text-ink-secondary"
                    }`}
                  >
                    {shop.whatsappNumber?.trim() ? "Connected" : "Not connected"}
                  </span>
                </div>
                <input
                  type="text"
                  value={shop.whatsappNumber || ""}
                  onChange={(e) =>
                    setShop({ ...shop, whatsappNumber: e.target.value })
                  }
                  placeholder="e.g. +91 98765 43210"
                  className="retail-input"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="retail-label mb-0">Instagram Integration</label>
                  <span
                    className={`text-[11px] font-medium ${
                      shop.instagramHandle?.trim()
                        ? "text-status-success"
                        : "text-ink-secondary"
                    }`}
                  >
                    {shop.instagramHandle?.trim() ? "Connected" : "Not connected"}
                  </span>
                </div>
                <input
                  type="text"
                  value={shop.instagramHandle || ""}
                  onChange={(e) =>
                    setShop({ ...shop, instagramHandle: e.target.value })
                  }
                  placeholder="e.g. @annapurnakirana"
                  className="retail-input"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="retail-label mb-0">Facebook Integration</label>
                  <span
                    className={`text-[11px] font-medium ${
                      shop.facebookPage?.trim()
                        ? "text-status-success"
                        : "text-ink-secondary"
                    }`}
                  >
                    {shop.facebookPage?.trim() ? "Connected" : "Not connected"}
                  </span>
                </div>
                <input
                  type="text"
                  value={shop.facebookPage || ""}
                  onChange={(e) =>
                    setShop({ ...shop, facebookPage: e.target.value })
                  }
                  placeholder="e.g. facebook.com/annapurnakirana"
                  className="retail-input"
                />
              </div>

              <button
                type="submit"
                disabled={savingSocial}
                className="retail-btn-primary"
              >
                {savingSocial ? "Saving..." : "Save Social Integrations"}
              </button>
            </form>
          </div>

          <div className="retail-card p-5 space-y-3">
            <h2 className="text-base font-semibold text-ink-primary">
              Data Management
            </h2>
            <p className="text-xs text-ink-secondary">
              Restore the initial sample products, batches, suppliers, and sales records.
            </p>
            <button
              type="button"
              onClick={handleResetDemo}
              className="retail-btn-secondary"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Sample Store Data</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
