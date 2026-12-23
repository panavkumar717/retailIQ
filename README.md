<div align="center">

# Retail IQ

**Smart Retail Inventory, Loss Prevention, Customer Storefront & Voice-Operated AI Copilot**

Built for everyday Indian retail stores — kirana, grocery, supermarket, and medical shops.

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss)](https://tailwindcss.com/)
[![Gemini Live API](https://img.shields.io/badge/Gemini_Live-WebSockets-4285F4?logo=google)](https://ai.google.dev/)

</div>

---

## Table of Contents

1. [Overview](#overview)
2. [System Architecture](#system-architecture)
3. [End-to-End Flows](#end-to-end-flows)
   - [Inventory, Expiry & FEFO Sales Flow](#1-inventory-expiry--fefo-sales-flow)
   - [Customer Order Reservation & QR Pickup Flow](#2-customer-order-reservation--qr-pickup-flow)
   - [Maya Voice Copilot & In-Browser Automation Flow](#3-maya-voice-copilot--in-browser-automation-flow)
4. [Feature Overview](#feature-overview)
5. [Core Business Rules & Safeguards](#core-business-rules--safeguards)
6. [API Reference](#api-reference)
7. [Tech Stack](#tech-stack)
8. [Getting Started](#getting-started)
9. [Project Structure](#project-structure)
10. [Security Notes](#security-notes)

---

## Overview

Small and mid-sized retail stores routinely lose margin to untracked batch expiries, duplicate data entry, oversold stock, and disconnected promotional workflows.

**Retail IQ** unifies store operations into a single responsive web platform:

- **Shopkeeper Workspace** — Batch-level inventory, counter POS billing, QR scanning, voice stock entry, expiry alerts, smart clearance discounts, Combo Studio (`Run AI`), festival poster generation, and P&L reporting.
- **Public Customer Storefront (`/store`)** — Live stock catalog, combo bundles, festival offers, stock-held pickup reservations, and WhatsApp ordering.
- **Maya — AI Voice Copilot** — A global, wake-word-activated (`"Hey Maya"`) voice assistant powered by **Gemini Live API WebSockets** that answers real-time business questions from live store data and physically operates the Retail IQ interface on your screen.

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client["Browser Client (Next.js App Router · React 19)"]
        UI["Shopkeeper Workspace<br/>(/dashboard, /inventory, /bills-sales, ...)"]
        StoreUI["Customer Storefront<br/>(/store, /store/orders)"]
        MayaUI["Maya Voice Overlay<br/>(Canvas Orb · Siri Edge Glow · Task Panel)"]
        Agent["In-Browser DOM Agent<br/>(maya-browser-agent.ts)"]
    end

    subgraph Server["Next.js API Layer (Node.js Route Handlers)"]
        CoreAPI["Core APIs<br/>(/products, /batches, /sales, /combos, /reports)"]
        OrderAPI["Orders & QR APIs<br/>(/storefront, /orders, /qr/lookup)"]
        MayaAPI["Maya APIs<br/>(/maya/session, /maya/tool, /maya)"]
        Logic["Domain Engine<br/>(retail-logic.ts · orders.ts · maya-intelligence.ts)"]
    end

    subgraph External["External Services & Storage"]
        DB["JSON Store (data/retailiq-db.json)<br/>+ Optional Supabase Auth/SSR"]
        Gemini["Google Gemini API<br/>(Live WebSocket · Text · Poster)"]
        Social["Optional Social APIs<br/>(WhatsApp · Instagram)"]
    end

    UI --> CoreAPI
    StoreUI --> OrderAPI
    MayaUI -->|"Ephemeral Token"| MayaAPI
    MayaUI <-->|"16kHz / 24kHz Native Audio WS"| Gemini
    MayaUI --> Agent
    Agent -->|"Next.js Router & React-safe Events"| UI

    CoreAPI --> Logic
    OrderAPI --> Logic
    MayaAPI --> Logic
    MayaAPI -.->|"Mints 1-use token"| Gemini

    Logic --> DB
    CoreAPI -.-> Social
```

---

## End-to-End Flows

### 1. Inventory, Expiry & FEFO Sales Flow

Tracks every incoming shipment at the **batch level** so older, earlier-expiring stock is always sold first (**FEFO — First-Expired, First-Out**).

```mermaid
flowchart LR
    A["Stock Intake<br/>(Manual / QR Scan / Voice Entry)"] --> B["Validate Rules<br/>(qty ≥ 1, sell ≤ MRP, unique batch #)"]
    B --> C["Create Inventory Batch<br/>+ Generate Unique Batch QR"]
    C --> D["Active Monitoring<br/>(Expiry Alerts · Low Stock · Smart Suggestions)"]
    D --> E{"Stock Action"}
    E -->|"Counter Sale (/bills-sales)"| F["Deduct Earliest-Expiring<br/>Unreserved Non-Expired Batch"]
    E -->|"Near Expiry (≤30d)"| G["Apply Discount / Build Combo<br/>(Smart Suggestions · Combo Studio)"]
    E -->|"Expired Batch Deleted"| H["Remove Only That Batch<br/>+ Log Permanent Write-Off"]
    F --> I["Updated P&L, Velocity & Reports"]
    G --> I
    H --> I
```

### 2. Customer Order Reservation & QR Pickup Flow

Ensures online pickup orders never collide with walk-in counter sales.

```mermaid
sequenceDiagram
    actor C as Customer (/store)
    participant SF as Storefront API
    participant DB as Retail Database
    actor S as Shopkeeper (/qr-scanner)

    C->>SF: Browse live catalog, combos & festival offers
    SF->>DB: Lazy-expire overdue orders, compute (physical - reserved)
    DB-->>SF: Available non-expired stock only
    C->>SF: Place Order (item / combo / campaign)
    SF->>DB: Reserve batches (FEFO) for 2 hours + store HMAC token hashes
    SF-->>C: Order Confirmation + Pickup QR + Live Countdown

    alt Collected within 2 hours
        S->>SF: Scan customer QR (/api/qr/lookup)
        SF->>DB: Verify HMAC token, shop, status & batch expiry
        S->>SF: Confirm Pickup (/api/orders/[id]/confirm-pickup)
        SF->>DB: Deduct physical stock, record Sale & release reservation
    else Not collected / Cancelled
        SF->>DB: Auto-expire (or cancel) & release reserved stock back to shelf
    end
```

### 3. Maya Voice Copilot & In-Browser Automation Flow

Maya separates **reasoning & voice** (Gemini Live API) from **data & execution** (server-side intelligence + in-browser accessible DOM agent).

```mermaid
sequenceDiagram
    actor U as Store Owner
    participant W as Wake Word Listener<br/>(SpeechRecognition)
    participant M as Maya UI + useMayaVoice
    participant API as /api/maya/*
    participant GL as Gemini Live WebSocket
    participant DOM as In-Browser Agent<br/>(maya-browser-agent.ts)

    U->>W: Says "Hey Maya"
    W->>M: Opens Orb + Siri Edge Glow + Blurred Backdrop
    M->>API: POST /api/maya/session
    API-->>M: Single-use ephemeral token + tool declarations
    M->>GL: Connect WebSocket (thinkingBudget: 0, fast VAD)

    U->>GL: Speaks command (16kHz PCM audio)
    GL-->>M: toolCall (data query or browser action)

    alt Data Intelligence Tool (e.g. getExpiringProducts)
        M->>API: POST /api/maya/tool
        API-->>M: Verified JSON + structured UI display card
    else Browser Action Tool (e.g. addProductToBill, navigateToPage)
        M->>DOM: Execute via Next.js router & accessible selectors
        opt Sensitive Action (delete / save / publish / submit)
            DOM-->>M: Pause & request user approval
            M-->>U: Shows Approve & Execute / Cancel card
        end
        DOM-->>M: Concise { ok, message } result
    end

    M->>GL: Sends toolResponse (stale turns dropped via turnGenRef)
    GL-->>U: Speaks natural 24kHz PCM response
    U->>M: Says "Bye Maya" / "Sleep" / "Thank you" / "Stop"
    M->>M: Immediately cuts audio, closes WS & re-arms wake word
```

---

## Feature Overview

### Shopkeeper Workspace

| Route | Module | Key Capabilities |
| :--- | :--- | :--- |
| `/dashboard` | **Dashboard** | 8 live KPIs, Daily/Weekly/Monthly stock charts, category breakdown, notifications panel, quick actions, and draggable **Add Product** modal. |
| `/inventory` | **My Inventory** | Batch-wise view with **Active / All / Expired / Archived / Reserved / Low Available** filters, individual expired-batch deletion (with write-off logging), QR previews, and customer orders tab. |
| `/bills-sales` | **Bills & Sales (POS)** | Non-expired unreserved stock picker (scrollable), stock-clamped cart, Cash/UPI/Card billing, FEFO deduction, and vertically scrollable **Recent Sales History**. |
| `/qr-scanner` | **QR Scanner** | Incoming barcode/batch scanning (blocks duplicate batches), batch QR label generation/download, and customer pickup QR verification. |
| `/voice-entry` | **Voice Entry** | Multilingual spoken stock intake powered by Gemini with local regex fallback and inline price/date validation. |
| `/expiry-alerts` | **Expiry Alerts** | Expired and expiring-soon batches sorted by urgency and value at risk, with draggable **Expiry Batch Edit** modal and quick discounts. |
| `/smart-suggestions` | **Smart Suggestions & Combo Studio** | Profit-aware clearance recommendations + tabbed **Combo Studio** (`Pick Products` / `AI Combos` / `Published`) with sticky **Bundle Ticket**, **Run AI** button (`src/data/ai-combos.ts`), and cost/MRP/savings previews. |
| `/promotions` | **Promotions** | Festival campaign builder (Diwali, Ugadi, Sankranti, etc.) and downloadable poster generator (Gemini with local canvas fallback). |
| `/reports` | **Reports & Analytics** | Period-filtered (`All Time / Month / Day`) revenue, COGS, gross profit, expiry/write-off losses, net P&L, fast/slow movers, and CSV export. |
| `/settings` | **Settings** | Shop profile, address, WhatsApp/social integration status, and timezone configuration. |

### Customer-Facing Portal

| Route | Module | Key Capabilities |
| :--- | :--- | :--- |
| `/store` | **Live Storefront** | Real-time catalog, **Combo Offers**, **Special & Festival Offers** with per-item Add to Cart, animated toast feedback, and WhatsApp order link. |
| `/store/orders` | **Order Lookup** | View saved customer orders and live statuses. |
| `/store/orders/[id]` | **Order Detail & QR** | Live 2-hour reservation countdown, pickup QR code, and order cancellation. |

---

## Core Business Rules & Safeguards

- **FEFO Stock Deduction:** Both counter sales and customer orders deduct from the earliest-expiring, non-expired, unreserved batches.
- **No Selling Expired Stock:** Expired batches are hidden from `/store` and `/bills-sales`, and blocked in `deductStockFifo`.
- **Pricing Integrity:**
  - `sellingPrice` cannot exceed `MRP` (when `MRP > 0`) on UI forms and backend APIs (`POST /api/products`, `PATCH /api/batches/[id]`, `POST /api/suggestions`).
  - Combo offer prices cannot be negative or exceed the regular selling total, and trigger a confirmation warning if below combined purchase cost.
- **Duplicate Batch Prevention:** Already-registered batch QR payloads and batch numbers are rejected by both `POST /api/qr/lookup` and `POST /api/products`.
- **Reservation Protection:** Stock reserved for `PENDING` pickup orders cannot be oversold at the counter or reduced below the reserved quantity.
- **Permanent Write-Off Ledger:** Deleting an expired batch removes only that batch (preserving the parent product) and records a write-off entry so historical P&L remains accurate.
- **Maya Safety Gate:** Mutating/destructive UI actions (`delete`, `remove`, `save`, `submit`, `confirm`, `publish`, `archive`, `complete sale`, `place order`, `reset`) always pause for explicit user approval and are recorded in the session audit log (`retailiq-maya-audit`).

---

## API Reference

| Domain | Endpoints |
| :--- | :--- |
| **Inventory & Batches** | `GET/POST /api/products` · `PATCH/DELETE /api/products/[id]` · `PATCH/DELETE /api/batches/[id]` · `GET /api/inventory/reservations` |
| **Sales & Analytics** | `GET/POST /api/sales` · `GET /api/dashboard` · `GET/POST/DELETE /api/combos` · `POST /api/suggestions` |
| **Intake & Promotions** | `POST /api/qr/lookup` · `POST /api/voice/parse` · `GET/POST /api/promotions` · `POST /api/promotions/generate-poster` |
| **Storefront & Orders** | `GET /api/storefront` · `GET/POST /api/orders` · `GET /api/orders/[id]` · `POST /api/orders/[id]/cancel` · `POST /api/orders/[id]/confirm-pickup` · `POST /api/orders/verify-qr` · `GET /api/orders/history` · `POST /api/orders/expire` |
| **Maya Voice Agent** | `POST /api/maya/session` (ephemeral token + tools) · `POST /api/maya/tool` (live business queries) · `POST /api/maya` (REST fallback) |
| **Auth & Settings** | `POST /api/auth` · `GET/PATCH /api/settings` |

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 3, Lucide React, Recharts
- **Backend & Validation:** Next.js Route Handlers (Node.js), Zod
- **QR & Scanning:** `qrcode`, `html5-qrcode`
- **Voice & AI:** Google Gemini API, Gemini Live API (WebSockets), Web Audio API, Web Speech API
- **Data & Auth:** Local JSON store (`data/retailiq-db.json` with auto-seed) and optional Supabase SSR/Auth (`@supabase/ssr`, `@supabase/supabase-js`)

---

## Getting Started

### Prerequisites
- Node.js `18+` (recommended `20+`)
- npm `9+`
- Modern Chromium-based browser (Chrome / Edge) for best microphone, Web Audio, and `SpeechRecognition` support

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Create a `.env.local` file in the project root. Every key is optional for local demo use — features degrade gracefully when omitted.

| Variable | Purpose |
| :--- | :--- |
| `GEMINI_API_KEY` | Enables Maya Live WebSocket voice, voice stock parsing, and AI phrasing |
| `GEMINI_CLEARANCE_API_KEY` | Optional dedicated key for clearance suggestions |
| `GEMINI_POSTER_API_KEY` | Optional dedicated key for promotional poster generation |
| `ORDER_TOKEN_SECRET` | HMAC-SHA256 secret for customer order pickup QR tokens |
| `CRON_SECRET` | Secret protecting the scheduled order expiry endpoint |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional Supabase anonymous key |
| `WHATSAPP_BUSINESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | Optional WhatsApp Business API integration |
| `INSTAGRAM_ACCESS_TOKEN` / `INSTAGRAM_BUSINESS_ACCOUNT_ID` | Optional Instagram integration |

### 3. Run the Application
```bash
npm run dev
```

| URL | Description |
| :--- | :--- |
| `http://localhost:3000` | Landing page |
| `http://localhost:3000/dashboard` | Shopkeeper workspace |
| `http://localhost:3000/store` | Public customer storefront |

### 4. Build & Quality Commands
```bash
npm run build      # Create production build
npm run start      # Run production server
npm run lint       # Run ESLint
npx tsc --noEmit   # Run TypeScript type checker
```

### Troubleshooting (Windows / Turbopack)
If `next dev --turbopack` hits a cache panic after rapid edits, clear `.next` and restart:
```powershell
Remove-Item -Path .next -Recurse -Force
npm run dev
```
Or run without Turbopack: `npx next dev`.

---

## Project Structure

<details>
<summary><strong>Click to expand full directory tree</strong></summary>

```text
src/
├── app/
│   ├── page.tsx                        # Landing page
│   ├── auth/page.tsx                   # Sign In / Sign Up
│   ├── dashboard/page.tsx              # Store overview & KPIs
│   ├── inventory/page.tsx              # Batch inventory, filters & orders tab
│   ├── bills-sales/page.tsx            # Counter POS billing & sales history
│   ├── expiry-alerts/page.tsx          # Expiry tracking & quick batch editor
│   ├── smart-suggestions/page.tsx      # Clearance discounts & Combo Studio
│   ├── promotions/page.tsx             # Festival campaigns & poster builder
│   ├── reports/page.tsx                # P&L analytics & CSV export
│   ├── qr-scanner/page.tsx             # Batch QR intake & pickup verification
│   ├── voice-entry/page.tsx            # Voice stock entry
│   ├── settings/page.tsx               # Shop settings & integrations
│   ├── store/                          # Public customer storefront & orders
│   └── api/                            # App Router API route handlers
├── components/
│   ├── AppShell.tsx                    # Collapsible sidebar & responsive shell
│   ├── AddProductModal.tsx             # Draggable Add Product modal
│   ├── ExpiryBatchEditModal.tsx        # Draggable Expiry Edit modal
│   ├── InventoryOrdersSection.tsx      # Orders tab inside Inventory
│   ├── OrderPickupPanel.tsx            # Customer QR pickup confirmation UI
│   ├── ReservationDetailsModal.tsx     # Batch reservation breakdown modal
│   ├── maya/                           # MayaAssistant, Orb, SiriEdgeGlow, Waveform, TaskPanel, Transcript
│   └── ui/                             # ActionMenu, EmptyState, OrderCountdown, Badges, ProductThumbnail
├── data/
│   └── ai-combos.ts                    # Curated margin-safe AI combo suggestions
├── hooks/
│   ├── useMayaVoice.ts                 # Gemini Live WS, wake word & tool orchestrator
│   └── useDraggableModal.ts            # Reusable pointer-drag modal hook
├── lib/
│   ├── retail-logic.ts                 # FEFO, expiry, suggestions & P&L engine
│   ├── orders.ts                       # Reservation, expiry & HMAC QR helpers
│   ├── maya-intelligence.ts            # Verified server-side data tools for Maya
│   ├── maya-browser-agent.ts           # In-browser accessible DOM automation engine
│   ├── gemini.ts                       # Shared Gemini API client with retries
│   ├── local-poster.ts                 # Local canvas poster generator fallback
│   ├── store.ts · seed-data.ts         # JSON DB persistence & seed data
│   ├── shop-auth.ts                    # Shopkeeper auth helper
│   └── supabase/                       # Optional Supabase SSR clients
├── services/
│   └── mayaService.ts                  # Typed REST client for Maya fallback
└── types/
    └── retail.ts                       # Shared domain TypeScript interfaces
```

</details>

---

## Security Notes

- **Server-Only API Keys:** `GEMINI_API_KEY` is never exposed to the browser. Maya connects to Gemini Live WebSockets using single-use ephemeral tokens minted by `/api/maya/session`.
- **Order Token Security:** Customer pickup QR tokens and order access tokens are HMAC-SHA256 derived and stored as SHA-256 hashes only.
- **No Unapproved Mutations:** Sensitive actions triggered via Maya require explicit confirmation and stay within your existing authenticated session (no cookies or tokens are sent to the LLM).
