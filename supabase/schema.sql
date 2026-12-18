-- Retail IQ Complete Supabase PostgreSQL Schema
-- Enables UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Shops
CREATE TABLE IF NOT EXISTS public.shops (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  business_type TEXT NOT NULL DEFAULT 'Grocery & General Store',
  phone TEXT,
  address TEXT,
  gst_number TEXT,
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Products
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'packets',
  low_stock_threshold INTEGER NOT NULL DEFAULT 10,
  image_url TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Product Codes (QR / Barcode mappings)
CREATE TABLE IF NOT EXISTS public.product_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID,
  code_value TEXT NOT NULL,
  code_type TEXT NOT NULL DEFAULT 'QR', -- 'QR' | 'BARCODE' | 'RETAIL_IQ_BATCH'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(shop_id, code_value)
);

-- 5. Inventory Batches (Batch-wise expiry & pricing)
CREATE TABLE IF NOT EXISTS public.inventory_batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_number TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  initial_quantity INTEGER NOT NULL CHECK (initial_quantity >= 0),
  purchase_price NUMERIC(10, 2) NOT NULL CHECK (purchase_price >= 0),
  selling_price NUMERIC(10, 2) NOT NULL CHECK (selling_price >= 0),
  mrp NUMERIC(10, 2) NOT NULL CHECK (mrp >= 0),
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  manufacturing_date DATE,
  expiry_date DATE,
  qr_code_payload TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Stock Movements (Audit trail)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  movement_type TEXT NOT NULL, -- 'IN_QR' | 'IN_VOICE' | 'IN_MANUAL' | 'OUT_SALE' | 'OUT_BILL' | 'ADJUSTMENT'
  quantity_change INTEGER NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Uploaded Bills (Duplicate prevention via file_hash)
CREATE TABLE IF NOT EXISTS public.uploaded_bills (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_hash TEXT NOT NULL,
  bill_date DATE,
  total_amount NUMERIC(12, 2),
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'confirmed' | 'rejected'
  extracted_items JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(shop_id, file_hash)
);

-- 9. Sales
CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  bill_id UUID REFERENCES public.uploaded_bills(id) ON DELETE SET NULL,
  sale_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'Cash',
  source TEXT NOT NULL DEFAULT 'manual', -- 'manual' | 'bill_scan'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Sale Items
CREATE TABLE IF NOT EXISTS public.sale_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL,
  purchase_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12, 2) NOT NULL
);

-- 11. AI Recommendations
CREATE TABLE IF NOT EXISTS public.ai_recommendations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES public.inventory_batches(id) ON DELETE CASCADE,
  suggested_discount_percent NUMERIC(5, 2) NOT NULL,
  suggested_selling_price NUMERIC(10, 2) NOT NULL,
  reason TEXT NOT NULL,
  estimated_revenue NUMERIC(12, 2) NOT NULL,
  potential_loss_avoided NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'applied' | 'dismissed'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Campaigns
CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  festival TEXT NOT NULL,
  message TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  background_url TEXT,
  poster_data_url TEXT,
  status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'active' | 'shared'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Campaign Products
CREATE TABLE IF NOT EXISTS public.campaign_products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  original_price NUMERIC(10, 2) NOT NULL,
  discount_percent NUMERIC(5, 2) NOT NULL,
  offer_price NUMERIC(10, 2) NOT NULL
);

-- 14. Social Integrations
CREATE TABLE IF NOT EXISTS public.social_integrations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  platform TEXT NOT NULL, -- 'whatsapp' | 'instagram' | 'facebook'
  account_name TEXT,
  is_connected BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(shop_id, platform)
);

-- Enable Row Level Security on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploaded_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_integrations ENABLE ROW LEVEL SECURITY;

-- Policies: Users can access only their own profile & shop data
CREATE POLICY "profiles_own" ON public.profiles FOR ALL USING (auth.uid() = id);
CREATE POLICY "shops_own" ON public.shops FOR ALL USING (auth.uid() = owner_id);

CREATE POLICY "products_shop" ON public.products FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "product_codes_shop" ON public.product_codes FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "batches_shop" ON public.inventory_batches FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "movements_shop" ON public.stock_movements FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "bills_shop" ON public.uploaded_bills FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "sales_shop" ON public.sales FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "sale_items_shop" ON public.sale_items FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "ai_rec_shop" ON public.ai_recommendations FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "campaigns_shop" ON public.campaigns FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "campaign_products_shop" ON public.campaign_products FOR ALL
  USING (campaign_id IN (SELECT id FROM public.campaigns WHERE shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid())));
CREATE POLICY "social_shop" ON public.social_integrations FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));

-- ============================================================================
-- Customer orders, batch-level reservations (FEFO) and QR pickup
-- NOTE: The running app currently persists to data/retailiq-db.json via
-- src/lib/store.ts (the existing Supabase tables above are not yet wired to the
-- API routes). These tables mirror the JSON models (CustomerOrder,
-- CustomerOrderItem, OrderReservation) for the day persistence moves to
-- Postgres. Customers never get direct table access: order APIs run on the
-- server (service role) and verify the order access token themselves.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.customer_orders (
  id TEXT PRIMARY KEY,                       -- e.g. ORD-7K3M9QXA (random, not an auth secret)
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'COMPLETED', 'EXPIRED', 'CANCELLED')),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  total_items INTEGER NOT NULL CHECK (total_items > 0),
  payment_method TEXT CHECK (payment_method IN ('Cash', 'UPI', 'Card')),
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  qr_token_hash TEXT NOT NULL,               -- SHA-256 of the QR token (raw token never stored)
  access_token_hash TEXT NOT NULL,           -- SHA-256 of the customer's order-access token
  qr_token_consumed_at TIMESTAMPTZ,
  qr_token_invalidated_at TIMESTAMPTZ,
  cancel_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  expired_at TIMESTAMPTZ,
  CHECK (expires_at = created_at + INTERVAL '2 hours'),
  CHECK (status <> 'COMPLETED' OR completed_at IS NOT NULL),
  CHECK (status <> 'EXPIRED' OR expired_at IS NOT NULL),
  CHECK (status <> 'CANCELLED' OR cancelled_at IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.customer_order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name_snapshot TEXT NOT NULL,
  brand_snapshot TEXT,
  unit_snapshot TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0),
  combo_id TEXT
);

CREATE TABLE IF NOT EXISTS public.inventory_reservations (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  order_item_id TEXT NOT NULL REFERENCES public.customer_order_items(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  batch_id UUID NOT NULL REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
  batch_number_snapshot TEXT NOT NULL,
  reserved_quantity INTEGER NOT NULL CHECK (reserved_quantity > 0),
  expiry_date_snapshot DATE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FULFILLED', 'RELEASED')),
  release_reason TEXT CHECK (release_reason IN ('EXPIRED', 'CANCELLED', 'FULFILLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ,
  CHECK (status = 'ACTIVE' OR released_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_customer_orders_shop_status ON public.customer_orders(shop_id, status);
-- Fast scan for the expiry job
CREATE INDEX IF NOT EXISTS idx_customer_orders_pending_expiry
  ON public.customer_orders(expires_at) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.customer_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_reservations_order ON public.inventory_reservations(order_id);
-- Reserved stock per batch = SUM(reserved_quantity) WHERE status = 'ACTIVE'
CREATE INDEX IF NOT EXISTS idx_reservations_active_batch
  ON public.inventory_reservations(batch_id) WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_reservations_product_active
  ON public.inventory_reservations(product_id) WHERE status = 'ACTIVE';

ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations ENABLE ROW LEVEL SECURITY;

-- Only the owning shopkeeper can read/write through the Supabase client.
-- Customer access goes through server APIs that verify the order access token.
CREATE POLICY "customer_orders_shop" ON public.customer_orders FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "customer_order_items_shop" ON public.customer_order_items FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
CREATE POLICY "inventory_reservations_shop" ON public.inventory_reservations FOR ALL
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = auth.uid()));
