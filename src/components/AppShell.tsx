"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  QrCode,
  Mic,
  Receipt,
  Clock,
  Sparkles,
  Megaphone,
  BarChart3,
  Settings,
  Menu,
  X,
  Store,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inventory", label: "My Inventory", icon: Package },
  { href: "/bills-sales", label: "Bills & Sales", icon: Receipt },
  { href: "/expiry-alerts", label: "Expiry Alerts", icon: Clock },
  { href: "/smart-suggestions", label: "Smart Suggestions", icon: Sparkles },
  { href: "/promotions", label: "Promotions", icon: Megaphone },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_BOTTOM_ITEMS = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/qr-scanner", label: "Scan QR", icon: QrCode },
  { href: "/voice-entry", label: "Voice", icon: Mic },
  { href: "/inventory", label: "Stock", icon: Package },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Avoid queuing simultaneous route compilations on hover/viewport in dev mode.
  const navPrefetch = process.env.NODE_ENV === "production" ? undefined : false;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("retailiq-sidebar-open");
      if (saved === "false") {
        setSidebarOpen(false);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("retailiq-sidebar-open", String(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  // Separate customer-facing, landing, and auth pages without shopkeeper admin chrome
  if (
    pathname === "/" ||
    pathname.startsWith("/store") ||
    pathname.startsWith("/welcome") ||
    pathname.startsWith("/auth")
  ) {
    return <>{children}</>;
  }

  const currentItem =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-bg-main text-ink-primary flex flex-col lg:flex-row">
      {/* Desktop Sidebar — Deep Botanical Forest Rail */}
      <aside
        aria-hidden={!sidebarOpen}
        className={`hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30 bg-bg-sidebar text-ink-inverse border-r border-border-sidebar transition-transform duration-200 ease-in-out ${
          sidebarOpen ? "lg:translate-x-0" : "lg:-translate-x-full"
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-border-sidebar">
          <Link href="/dashboard" prefetch={navPrefetch} className="flex items-center gap-3 min-w-0 group">
            <div className="w-9 h-9 rounded-lg bg-accent-amber flex items-center justify-center text-white shadow-[0_2px_6px_rgba(200,109,45,0.35)] shrink-0 group-hover:bg-accent-amber-hover transition-colors">
              <Store className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold tracking-tight text-white leading-tight truncate">
                Retail IQ
              </p>
              <p className="text-[11px] text-ink-inverse-muted truncate">
                Store Operations
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Close sidebar"
            title="Close sidebar"
            className="p-1.5 rounded-lg text-ink-inverse-muted hover:bg-bg-sidebar-hover hover:text-white transition-colors shrink-0"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-inverse-muted/70">
            Workspace
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={navPrefetch}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-all duration-150 ${
                  isActive
                    ? "bg-bg-sidebar-active text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                    : "text-ink-inverse-muted hover:bg-bg-sidebar-hover hover:text-ink-inverse"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-accent-amber"
                  />
                )}
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? "text-accent-gold" : "text-ink-inverse-muted"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-border-sidebar bg-black/15 space-y-2.5">
          <Link
            href="/store"
            prefetch={navPrefetch}
            target="_blank"
            className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-bg-sidebar-hover border border-white/10 text-xs font-semibold text-white hover:bg-bg-sidebar-active hover:border-white/20 transition-colors"
          >
            <span>Open Customer Store</span>
            <ExternalLink className="w-3.5 h-3.5 text-accent-gold" />
          </Link>
          <div className="flex items-center justify-between gap-2 text-[11px] px-1 pt-0.5">
            <Link
              href="/"
              prefetch={navPrefetch}
              className="text-ink-inverse-muted hover:text-white transition-colors"
            >
              Landing Page
            </Link>
            <Link
              href="/auth?mode=signin"
              prefetch={navPrefetch}
              className="font-medium text-accent-gold hover:underline underline-offset-2"
            >
              Sign In / Account
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile & Tablet Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-bg-sidebar text-white border-b border-border-sidebar px-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-accent-amber flex items-center justify-center text-white shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white leading-none truncate">
              Retail IQ
            </p>
            <p className="text-[11px] text-ink-inverse-muted mt-0.5 truncate">
              {currentItem.label}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-bg-sidebar-hover px-3 py-1.5 text-xs font-medium text-white hover:bg-bg-sidebar-active transition-colors"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-transparent"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-bg-sidebar text-ink-inverse h-full border-r border-border-sidebar flex flex-col z-10 shadow-elevated animate-slide-in-left">
            <div className="h-14 px-4 flex items-center justify-between border-b border-border-sidebar">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-md bg-accent-amber flex items-center justify-center text-white">
                  <Store className="w-4 h-4" />
                </div>
                <span className="font-semibold text-sm text-white">
                  Retail IQ Menu
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-ink-inverse-muted hover:bg-bg-sidebar-hover hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={navPrefetch}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-bg-sidebar-active text-white"
                        : "text-ink-inverse-muted hover:bg-bg-sidebar-hover hover:text-white"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-accent-amber"
                      />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-accent-gold" : "text-ink-inverse-muted"
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-3.5 border-t border-border-sidebar bg-black/15">
              <Link
                href="/store"
                prefetch={navPrefetch}
                target="_blank"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-bg-sidebar-hover border border-white/10 text-xs font-semibold text-white"
              >
                <span>Open Customer Store</span>
                <ExternalLink className="w-3.5 h-3.5 text-accent-gold" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ease-in-out ${
          sidebarOpen ? "lg:pl-64" : "lg:pl-0"
        }`}
      >
        {/* Desktop Top Bar when Sidebar is Collapsed */}
        {!sidebarOpen && (
          <header className="hidden lg:flex sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-sm border-b border-border-warm px-6 items-center gap-3 shadow-[0_1px_2px_rgba(22,36,32,0.03)]">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Open sidebar"
              title="Open sidebar"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-warm bg-bg-main px-2.5 py-1.5 text-xs font-semibold text-ink-primary hover:bg-bg-secondary hover:border-border-strong transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4 text-accent-olive" />
              <span>Menu</span>
            </button>
            <div className="h-5 w-px bg-border-warm" />
            <div className="flex items-center gap-2 text-sm">
              <span className="w-5 h-5 rounded bg-accent-amber flex items-center justify-center text-white">
                <Store className="w-3 h-3" />
              </span>
              <span className="font-semibold text-ink-primary">Retail IQ</span>
              <span className="text-ink-muted">/</span>
              <span className="text-ink-secondary font-medium">{currentItem.label}</span>
            </div>
          </header>
        )}

        <main className="flex-1 pb-20 lg:pb-10">
          <div
            key={pathname}
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-7 animate-fade-in-up"
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-border-warm grid grid-cols-4 h-16 shadow-[0_-2px_8px_rgba(22,36,32,0.04)]">
        {MOBILE_BOTTOM_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={navPrefetch}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                isActive ? "text-accent-olive font-semibold" : "text-ink-secondary"
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-5 h-[2px] rounded-b-full bg-accent-olive"
                />
              )}
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
