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
    title: "Deduct Sales from Bills",
    desc: "Upload or snap a photo of customer bills to deduct sold items automatically using earliest-expiring batches first.",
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
  },
  {
    icon: Mic,
    title: "Voice & QR Stock Intake",
    desc: "Add new deliveries hands-free by voice or scan barcodes and generate custom batch QR labels.",
  },
  {
    icon: Receipt,
    title: "Bill Scanning & FIFO Deduction",
    desc: "Prevent duplicate bills, review product matches, and automatically deduct earliest-expiring stock.",
  },
  {
    icon: Sparkles,
    title: "Smart Clearance & Combos",
    desc: "Turn slow-moving stock into cash with profit-aware discount suggestions and custom combo bundles.",
  },
  {
    icon: Megaphone,
    title: "Festival Poster Builder",
    desc: "Create clean Diwali, Ugadi, Sankranti, or custom sale posters with verified store prices.",
  },
  {
    icon: QrCode,
    title: "Live Customer Storefront",
    desc: "Share your store's live catalog, discounts, and combo offers at /store with WhatsApp ordering.",
  },
];

export default function WelcomeLandingPage() {
  return (
    <div className="min-h-screen bg-bg-main text-ink-primary">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 border-b border-border-warm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-accent-sage-soft border border-accent-sage/40 flex items-center justify-center text-accent-olive">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-ink-primary">
                Retail IQ
              </span>
              <span className="hidden sm:inline-block text-xs text-ink-secondary ml-2">
                Smart Store Inventory
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-ink-secondary">
            <a href="#workflow" className="hover:text-ink-primary transition-colors">
              How It Works
            </a>
            <a href="#features" className="hover:text-ink-primary transition-colors">
              Features
            </a>
            <Link href="/store" className="hover:text-ink-primary transition-colors">
              Customer Store
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link href="/auth?mode=signin" className="retail-btn-secondary py-2 px-3.5 text-xs sm:text-sm">
              Sign In
            </Link>
            <Link href="/auth?mode=signup" className="retail-btn-primary py-2 px-3.5 text-xs sm:text-sm">
              Sign Up
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-sage-soft border border-accent-sage/40 text-xs font-medium text-accent-olive">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Built for Kirana, Grocery, Supermarket &amp; Medical Stores</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-ink-primary leading-[1.15]">
              Stop losing money to expired stock and messy registers.
            </h1>

            <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-2xl">
              Retail IQ helps everyday shopkeepers track incoming deliveries by voice or QR, monitor batch-wise expiry dates, deduct sales from bills, and clear near-expiry items before they become a loss.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link href="/auth?mode=signup" className="retail-btn-primary px-5 py-3">
                <span>Create Free Store Account</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link href="/dashboard" className="retail-btn-secondary px-5 py-3">
                <span>Open Store Dashboard</span>
              </Link>
              <Link href="/store" className="retail-btn-secondary px-5 py-3">
                <span>View Customer Portal</span>
              </Link>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs text-ink-secondary">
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

          {/* Calm Editorial Preview Card */}
          <div className="lg:col-span-5">
            <div className="retail-card p-6 space-y-5 bg-white">
              <div className="flex items-center justify-between border-b border-border-warm pb-4">
                <div>
                  <p className="text-xs font-medium text-ink-secondary">
                    Morning Store Snapshot
                  </p>
                  <p className="text-base font-semibold text-ink-primary mt-0.5">
                    Annapurna Kirana &amp; General Store
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-status-success-bg text-status-success">
                  Live Tracking
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg bg-bg-main border border-border-warm">
                  <p className="text-xs text-ink-secondary">Available Stock</p>
                  <p className="text-lg font-semibold text-ink-primary mt-1">139 units</p>
                </div>
                <div className="p-3.5 rounded-lg bg-bg-main border border-border-warm">
                  <p className="text-xs text-ink-secondary">Expiring Soon</p>
                  <p className="text-lg font-semibold text-status-warning mt-1">5 batches</p>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-accent-sage-soft/50 border border-accent-sage/40 space-y-1.5">
                <p className="text-xs font-semibold text-accent-olive">
                  Smart Clearance Suggestion
                </p>
                <p className="text-xs text-ink-primary">
                  Good Day Butter Biscuits (Batch GD-2026-A) expires in 2 days. Offer 20% off (₹8) to recover ₹160 before expiry.
                </p>
              </div>

              <div className="text-xs text-ink-secondary flex items-center justify-between pt-1">
                <span>No spreadsheets required</span>
                <Link href="/auth?mode=signin" className="font-medium text-accent-olive hover:underline">
                  Sign in to your store →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section id="workflow" className="bg-bg-secondary/70 border-y border-border-warm py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold text-ink-primary">
              Designed around how real shops work every day
            </h2>
            <p className="text-sm text-ink-secondary mt-1.5">
              From morning supplier deliveries to evening counter closing, every step stays simple and under your control.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="retail-card p-5 space-y-2.5">
                <span className="text-xs font-semibold text-accent-olive bg-accent-sage-soft px-2.5 py-1 rounded-full inline-block">
                  Step {item.step}
                </span>
                <h3 className="text-sm font-semibold text-ink-primary">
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
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold text-ink-primary">
            Everything needed to protect margins and grow sales
          </h2>
          <p className="text-sm text-ink-secondary mt-1.5">
            Practical tools without complicated jargon—built for shopkeepers, not accountants.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="retail-card p-5 space-y-3">
                <div className="w-9 h-9 rounded-lg bg-accent-sage-soft text-accent-olive flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-semibold text-ink-primary">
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
      <footer className="bg-white border-t border-border-warm py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="text-base font-semibold text-ink-primary">
              Ready to organize your store with Retail IQ?
            </p>
            <p className="text-xs text-ink-secondary mt-0.5">
              Sign in to continue or create your store account in under a minute.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/auth?mode=signin" className="retail-btn-secondary">
              Sign In
            </Link>
            <Link href="/auth?mode=signup" className="retail-btn-primary">
              Create Store Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
