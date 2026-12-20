import Link from "next/link";
import {
  Store,
  QrCode,
  Mic,
  Receipt,
  Clock,
  Sparkles,
  Megaphone,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Receive Stock Effortlessly",
    desc: "Scan incoming product QR codes or simply speak item name, quantity, and price in English or Indian languages.",
  },
  {
    step: "02",
    title: "Track Every Batch & Expiry",
    desc: "Keep separate expiry dates for every batch of the same product so nothing silently expires on the back shelf.",
  },
  {
    step: "03",
    title: "Record Sales & Deduct FIFO",
    desc: "Log counter sales or verify customer pickup QR codes to deduct earliest-expiring stock automatically.",
  },
  {
    step: "04",
    title: "Clear Slow Stock & Promote",
    desc: "Get timely clearance discount suggestions, build custom combo offers, and share festival posters on WhatsApp.",
  },
];

const FEATURES = [
  {
    icon: Clock,
    title: "Batch-Wise Expiry Alerts",
    desc: "See what expires in 3, 7, 15, or 30 days along with the exact purchase value at risk.",
    accent: "amber" as const,
  },
  {
    icon: Mic,
    title: "Voice & QR Stock Intake",
    desc: "Add new deliveries hands-free by voice or scan barcodes and generate custom batch QR labels.",
    accent: "emerald" as const,
  },
  {
    icon: Receipt,
    title: "Counter Sales & FIFO Deduction",
    desc: "Enforce live stock limits, record sales cleanly, and deduct earliest-expiring batches first.",
    accent: "emerald" as const,
  },
  {
    icon: Sparkles,
    title: "Smart Clearance & Combos",
    desc: "Turn slow-moving stock into cash with profit-aware discount suggestions and custom combo bundles.",
    accent: "amber" as const,
  },
  {
    icon: Megaphone,
    title: "Festival Poster Builder",
    desc: "Create clean Diwali, Ugadi, Sankranti, or custom sale posters with verified store prices.",
    accent: "amber" as const,
  },
  {
    icon: QrCode,
    title: "Live Customer Storefront",
    desc: "Share your store's live catalog, discounts, and combo offers at /store with QR pickup orders.",
    accent: "emerald" as const,
  },
];

export default function WelcomeLandingPage() {
  return (
    <div className="min-h-screen bg-bg-main text-ink-primary">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-bg-main/90 backdrop-blur-md border-b border-border-warm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-lg bg-accent-amber flex items-center justify-center text-white shadow-[0_2px_6px_rgba(200,109,45,0.3)] group-hover:bg-accent-amber-hover transition-colors">
              <Store className="w-5 h-5" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-[16px] font-bold tracking-tight text-ink-primary">
                Retail IQ
              </span>
              <span className="hidden sm:inline-block text-xs font-medium text-ink-muted">
                Smart Store Ledger
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-ink-secondary">
            <a href="#workflow" className="hover:text-ink-primary transition-colors">
              How It Works
            </a>
            <a href="#features" className="hover:text-ink-primary transition-colors">
              Features
            </a>
            <Link href="/store" className="hover:text-accent-olive transition-colors">
              Customer Store
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/auth?mode=signin"
              className="retail-btn-secondary py-2 px-3.5 text-xs sm:text-sm"
            >
              Sign In
            </Link>
            <Link
              href="/auth?mode=signup"
              className="retail-btn-primary py-2 px-3.5 text-xs sm:text-sm"
            >
              Sign Up
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border-warm">
        <div className="absolute inset-0 retail-ledger-grid opacity-60 pointer-events-none" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-border-strong/70 text-xs font-semibold text-accent-olive shadow-card">
                <ShieldCheck className="w-3.5 h-3.5 text-accent-amber" />
                <span>Built for Kirana, Grocery, Supermarket &amp; Medical Stores</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-ink-primary leading-[1.1]">
                Stop losing money to{" "}
                <span className="text-accent-olive underline decoration-accent-amber/70 decoration-[3px] underline-offset-4">
                  expired stock
                </span>{" "}
                and messy registers.
              </h1>

              <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-2xl">
                Retail IQ helps everyday shopkeepers track incoming deliveries by voice or QR, monitor batch-wise expiry dates, manage live counter sales, and clear near-expiry items before they become a loss.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link href="/auth?mode=signup" className="retail-btn-primary px-5 py-3">
                  <span>Create Free Store Account</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link href="/dashboard" className="retail-btn-secondary px-5 py-3">
                  <span>Open Store Dashboard</span>
                </Link>
                <Link
                  href="/store"
                  className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-accent-olive hover:bg-accent-sage-soft transition-colors"
                >
                  <span>View Customer Portal →</span>
                </Link>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2 pt-3 border-t border-border-warm/80 text-xs font-medium text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-status-success" />
                  Batch-level expiry alerts
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-status-success" />
                  Below-cost discount protection
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-status-success" />
                  Mobile-ready for shop floors
                </span>
              </div>
            </div>

            {/* Signature Dark Forest Store Ledger Snapshot */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-bg-sidebar text-ink-inverse border border-border-sidebar shadow-elevated overflow-hidden">
                <div className="px-6 py-4 border-b border-border-sidebar flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-ink-inverse-muted">
                      Morning Store Snapshot
                    </p>
                    <p className="text-[15px] font-semibold text-white mt-0.5">
                      Annapurna Kirana &amp; General Store
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/25 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Live
                  </span>
                </div>

                <div className="p-6 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-4 rounded-xl bg-bg-sidebar-hover border border-white/10">
                      <p className="text-[11px] font-medium text-ink-inverse-muted">
                        Available Stock
                      </p>
                      <p className="text-2xl font-bold text-white tabular-nums mt-1">
                        139
                        <span className="text-xs font-normal text-ink-inverse-muted ml-1">
                          units
                        </span>
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-bg-sidebar-hover border border-white/10">
                      <p className="text-[11px] font-medium text-ink-inverse-muted">
                        Expiring Soon
                      </p>
                      <p className="text-2xl font-bold text-accent-gold tabular-nums mt-1">
                        5
                        <span className="text-xs font-normal text-ink-inverse-muted ml-1">
                          batches
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-accent-amber/15 border border-accent-amber/35 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-accent-gold">
                      <TrendingDown className="w-3.5 h-3.5" />
                      <span>Smart Clearance Action</span>
                    </div>
                    <p className="text-xs text-ink-inverse leading-relaxed">
                      Good Day Butter Biscuits (<span className="font-mono text-white">GD-2026-A</span>) expires in 2 days. Offer 20% off (₹8) to recover ₹160 before expiry.
                    </p>
                  </div>

                  <div className="pt-2 border-t border-border-sidebar flex items-center justify-between text-xs">
                    <span className="text-ink-inverse-muted">Zero spreadsheets required</span>
                    <Link
                      href="/auth?mode=signin"
                      className="font-semibold text-accent-gold hover:text-white transition-colors"
                    >
                      Sign in →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section id="workflow" className="bg-bg-secondary/60 border-b border-border-warm py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-accent-amber mb-2">
                Daily Workflow
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-ink-primary">
                Designed around how real shops work every day
              </h2>
            </div>
            <p className="text-sm text-ink-secondary max-w-sm">
              From morning supplier deliveries to evening counter closing, every step stays simple and under your control.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="retail-card-interactive p-5 space-y-3 relative overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-accent-olive bg-accent-sage-soft border border-accent-sage/30 px-2.5 py-1 rounded-md">
                    {item.step}
                  </span>
                </div>
                <h3 className="text-[15px] font-semibold text-ink-primary">
                  {item.title}
                </h3>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-10">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-accent-olive mb-2">
            Capabilities
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-ink-primary">
            Everything needed to protect margins and grow sales
          </h2>
          <p className="text-sm text-ink-secondary mt-2">
            Practical tools without complicated jargon—built for shopkeepers, not accountants.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            const iconStyle =
              f.accent === "amber"
                ? "bg-accent-amber-soft text-accent-amber border-accent-amber/25"
                : "bg-accent-sage-soft text-accent-olive border-accent-sage/25";
            return (
              <div key={f.title} className="retail-card-interactive p-6 space-y-3.5">
                <div
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center ${iconStyle}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-[15px] font-semibold text-ink-primary">
                  {f.title}
                </h3>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* CTA Footer */}
      <footer className="bg-bg-sidebar text-ink-inverse border-t border-border-sidebar py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded bg-accent-amber flex items-center justify-center text-white">
                <Store className="w-3.5 h-3.5" />
              </span>
              <span className="text-sm font-bold text-white">Retail IQ</span>
            </div>
            <p className="text-lg font-semibold text-white">
              Ready to organize your store with Retail IQ?
            </p>
            <p className="text-xs text-ink-inverse-muted">
              Sign in to continue or create your store account in under a minute.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/auth?mode=signin"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 bg-bg-sidebar-hover px-4 py-2.5 text-sm font-medium text-white hover:bg-bg-sidebar-active transition-colors"
            >
              Sign In
            </Link>
            <Link href="/auth?mode=signup" className="retail-btn-accent">
              <span>Create Store Account</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
