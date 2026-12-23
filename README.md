# Retail IQ — Smart Retail Inventory & Loss Prevention

Retail IQ is a modern, full-stack inventory, counter billing, expiry-tracking, loss-prevention, customer storefront, and **voice-operated AI copilot (Maya)** platform built for everyday Indian retail stores (kirana, grocery, supermarket, and medical shops).

---

## Key Features

### Store Operations & Inventory
- **Dashboard (`/dashboard`)** — Live KPIs (Total Products, Available/Reserved Stock, Today's Sales, Total Stock Value, Nearing Expiry, Expired Products, Low Stock Items, Potential Expiry Loss), interactive Daily/Weekly/Monthly stock movement charts, category breakdown, expiry & suggestion previews, notifications bell, and quick actions (including a draggable **Add Product** modal).
- **Batch-Wise Inventory (`/inventory`)** — Track multiple batches per product with separate purchase price, selling price, MRP, manufacturing date, expiry date, and QR labels. Supports **Active Products**, **All Products**, **Expired**, **Archived**, **Reserved**, and **Low Available Stock** views, individual expired-batch deletion (with permanent write-off logging), and customer order reservation tracking.
- **Counter Billing & POS (`/bills-sales`)** — Fast touch/mouse-friendly POS showing only non-expired, unreserved stock. Scrollable **Available Inventory** picker, live **Current Bill** cart with stock-clamped quantities, Cash/UPI/Card payment recording, FEFO (First-Expired, First-Out) stock deduction, and vertically scrollable **Recent Sales History**.
- **QR Scanner & Batch Labels (`/qr-scanner`)** — Scan incoming product codes or Retail IQ batch QR labels (blocks duplicate scanning of already-registered batches), generate/download unique batch QR codes, and verify/hand over customer pickup orders via QR.
- **Voice Stock Entry (`/voice-entry`)** — Add incoming deliveries by voice (multilingual parsing powered by Gemini with local regex fallback) with inline validation (`sellingPrice <= MRP`, date checks).
- **Expiry Alerts (`/expiry-alerts`)** — Prioritised view of expired and soon-to-expire batches with value at risk and a draggable **Expiry Batch Edit** modal supporting quick discounts, price/quantity updates, and batch deletion.
- **Smart Suggestions & Combo Studio (`/smart-suggestions`)** — Profit-aware clearance discount suggestions (with below-cost warnings) and a compact, tabbed **Combo Studio** (`Pick Products` / `AI Combos` / `Published`) with a sticky **Bundle Ticket** builder, **Run AI** button backed by curated margin-safe combos (`src/data/ai-combos.ts`), MRP/Regular/Cost/Savings preview, and negative/above-regular price protection.
- **Promotions & Festival Posters (`/promotions`)** — Create Diwali, Ugadi, Sankranti, or custom festival campaigns with verified store prices and generate downloadable promotional posters (Gemini poster generation with local canvas fallback).
- **Reports & Analytics (`/reports`)** — Revenue, COGS, Gross Profit, Expiry/Write-Off Loss, Net P&L, category & period analytics, fast/slow-moving products, and CSV report export.
- **Settings (`/settings`)** — Shop profile, contact details, WhatsApp/social integration status, and store timezone (`Asia/Kolkata` by default).

### Customer Storefront & QR Pickup Orders
- **Live Customer Portal (`/store`)** — Public neighbourhood storefront showing active in-stock products, **Combo Offers**, and **Special & Festival Offers** (with individual **Add to Cart** buttons, server-validated campaign pricing, animated add-to-cart pop-up toast, and WhatsApp order option).
- **Order Tracking & QR Pickup (`/store/orders`, `/store/orders/[id]`)** — Stock is reserved for 2 hours with live countdown timers, HMAC-SHA256 QR/access tokens, lazy & scheduled expiry release, cancellation, and idempotent pickup confirmation at the counter.

### Maya — AI Voice Copilot & Live In-Browser Operator
Mounted globally across shopkeeper pages (hidden on `/`, `/store`, `/welcome`, and `/auth`).
- **Gemini Live API WebSockets** — Streams 16kHz PCM microphone audio to `gemini-2.5-flash-native-audio-preview-12-25` via short-lived ephemeral tokens minted on the server (`POST /api/maya/session`), playing back 24kHz PCM native audio with live barge-in interruption and `thinkingBudget: 0` for fast responses.
- **Wake Word & Voice Closing** — Default-on `"Hey Maya"` detection (armed after first user interaction, with a 55-second proactive recycle interval and tab-focus recovery to prevent Chromium's silent ~5-minute `SpeechRecognition` stall). Closes cleanly on *"bye"*, *"sleep"*, *"thank you"*, *"stop"*, or *"stop it"*.
- **60fps Fluid Canvas UI** — HiDPI `<canvas>` plasma orb (`MayaOrb.tsx`) and Apple Intelligence/Siri-style bubbly viewport edge aura (`MayaSiriEdgeGlow.tsx`) over a frosted blurred dashboard backdrop.
- **Live Retail Intelligence Tools** — Real database queries via `POST /api/maya/tool` (`getTodayAnalytics`, `getExpiringProducts`, `getLowStockProducts`, `getDeadStock`, `getStockRescueOpportunities`, `getSeasonalForecast`). Displays structured metric pills & item lists only (no internal model thought leaks or duplicate spoken text).
- **In-Browser Automation Agent** (`src/lib/maya-browser-agent.ts`) — Executes voice commands directly inside your authenticated tab using Next.js routing, Playwright-semantics accessible selectors, and React-safe native input/select events:
  - `navigateToPage`, `goBack`, `goForward`, `scrollPage`
  - `addProductToBill`, `clickProductAction`, `clickElement`
  - `searchWebsite`, `typeIntoField`, `selectOption`, `closeModal`, `inspectCurrentPage`
  - Smart 40ms polling + route prefetching for fast navigation, a docked live **Maya Task Panel** (`MAYA IS WORKING`), turn-generation cancellation to prevent stale task replays, session audit log (`retailiq-maya-audit`), and explicit **Approve & Execute / Cancel** confirmation before destructive or mutating actions.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router) · React 19 · TypeScript |
| Styling & Charts | Tailwind CSS 3 · Lucide React · Recharts |
| Validation | Zod |
| QR Codes | `qrcode` (generation) · `html5-qrcode` (scanning) |
| AI & Voice | Google Gemini API · Gemini Live API (WebSockets) · Web Audio API · Web Speech API |
| Persistence & Auth | Local JSON store (`data/retailiq-db.json` with auto-seed) + optional Supabase SSR/Auth (`@supabase/ssr`, `@supabase/supabase-js`) |

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Create a `.env.local` file in the project root. All keys below are optional for local demo use (features fall back gracefully when unset):

```env
# Google Gemini (Maya Live voice, voice stock entry, promotions)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_CLEARANCE_API_KEY=optional_separate_key
GEMINI_POSTER_API_KEY=optional_separate_key

# Security secrets (recommended for production)
ORDER_TOKEN_SECRET=random_long_secret_for_order_qr_hmac
CRON_SECRET=random_secret_for_order_expiry_endpoint

# Optional Supabase Auth & SSR
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

# Optional Social Integrations
WHATSAPP_BUSINESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
INSTAGRAM_ACCESS_TOKEN=
INSTAGRAM_BUSINESS_ACCOUNT_ID=
```

### 3. Run the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) for the landing page, [http://localhost:3000/dashboard](http://localhost:3000/dashboard) for the store manager, or [http://localhost:3000/store](http://localhost:3000/store) for the customer storefront.

> **Windows Troubleshooting:** If `next dev --turbopack` hits a Turbopack cache panic after rapid edits, clear `.next` and restart (`Remove-Item -Path .next -Recurse -Force`), or run `npx next dev` without `--turbopack`.

### 4. Other Scripts
```bash
npm run build     # Production build
npm run start     # Start production server
npm run lint      # Run ESLint
npx tsc --noEmit  # TypeScript type check
```

---

## Project Structure

```text
src/
├── app/
│   ├── page.tsx                        # Landing page
│   ├── auth/page.tsx                   # Sign In / Sign Up
│   ├── dashboard/page.tsx              # Store overview & KPIs
│   ├── inventory/page.tsx              # Products, batches, filters & reservations
│   ├── bills-sales/page.tsx            # Counter POS billing & sales history
│   ├── expiry-alerts/page.tsx          # Expiry tracking & quick batch editing
│   ├── smart-suggestions/page.tsx      # Clearance discounts & Combo Studio
│   ├── promotions/page.tsx             # Festival campaigns & poster builder
│   ├── reports/page.tsx                # P&L analytics & CSV export
│   ├── qr-scanner/page.tsx             # Batch QR intake & pickup verification
│   ├── voice-entry/page.tsx            # Voice stock intake
│   ├── settings/page.tsx               # Shop settings & integrations
│   ├── store/                          # Public customer storefront & order QR views
│   └── api/                            # Next.js App Router API endpoints
│       ├── auth/                       # Auth handler
│       ├── products/ · batches/[id]/   # Products, batches & delete write-off
│       ├── sales/ · combos/            # Sales (FEFO) & combo offers
│       ├── suggestions/ · promotions/  # Discounts & poster generation
│       ├── dashboard/ · settings/      # Aggregated KPIs & shop profile
│       ├── qr/lookup/ · voice/parse/   # QR lookup & voice parsing
│       ├── storefront/ · orders/       # Storefront, reservations & pickup QR
│       └── maya/                       # session/, tool/, and fallback REST route
├── components/
│   ├── AppShell.tsx                    # Collapsible forest-slate sidebar & nav shell
│   ├── AddProductModal.tsx             # Shared draggable Add Product modal
│   ├── ExpiryBatchEditModal.tsx        # Draggable Expiry Edit modal
│   ├── InventoryOrdersSection.tsx      # Orders management tab in Inventory
│   ├── OrderPickupPanel.tsx            # QR pickup verification panel
│   ├── ReservationDetailsModal.tsx     # Active batch reservation modal
│   ├── maya/                           # MayaAssistant, Orb, SiriEdgeGlow, Waveform, TaskPanel, Transcript
│   └── ui/                             # ActionMenu, EmptyState, OrderCountdown, Badges, ProductThumbnail
├── data/
│   └── ai-combos.ts                    # Curated inventory-matched AI combo suggestions
├── hooks/
│   ├── useMayaVoice.ts                 # Gemini Live WebSocket, wake word & tool orchestrator
│   └── useDraggableModal.ts            # Reusable pointer-drag hook for modals
├── lib/
│   ├── retail-logic.ts                 # FEFO, expiry, suggestions & P&L calculations
│   ├── orders.ts                       # Order reservation, expiry & HMAC QR logic
│   ├── maya-intelligence.ts            # Server-side analytics functions for Maya
│   ├── maya-browser-agent.ts           # In-browser accessible DOM automation engine
│   ├── gemini.ts                       # Shared Gemini API client with retry/fallback
│   ├── local-poster.ts                 # Local canvas poster fallback
│   ├── store.ts · seed-data.ts         # JSON database read/write & seed data
│   ├── shop-auth.ts                    # Shopkeeper session helper
│   └── supabase/                       # Supabase client & server helpers
├── services/
│   └── mayaService.ts                  # Typed client for Maya REST endpoint
└── types/
    └── retail.ts                       # Core TypeScript domain types
```

---

## Core Business Logic Notes

- **FEFO Deduction:** Both counter sales and customer pickup orders automatically deduct from the earliest-expiring non-expired, unreserved batches.
- **Pricing Safeguards:** `sellingPrice` cannot exceed `MRP` (when `MRP > 0`) on UI forms and API routes. Combo prices cannot be negative or exceed the regular bundle total.
- **Duplicate Batch Protection:** Already-registered batch QR payloads and batch numbers are blocked from being re-scanned or duplicated in `POST /api/products`.
- **Reservation Integrity:** Stock held by `PENDING` customer orders cannot be oversold at the counter or reduced below the reserved quantity when editing/deleting a batch.
- **Permanent Write-Offs:** Deleting an expired batch removes only that batch (preserving the parent product) and writes a loss record to protect historical P&L accuracy.
- **No Unattended Secrets:** `GEMINI_API_KEY` stays strictly on the server; Maya's browser WebSocket uses single-use ephemeral tokens minted by `/api/maya/session`.
