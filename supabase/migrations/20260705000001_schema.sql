-- Zooprofi: Initial Schema
-- Includes RLS policies from day one.

----------------------------
-- 0. Extensions
----------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

----------------------------
-- 1. CUSTOM TYPES
----------------------------
CREATE TYPE user_role AS ENUM ('customer', 'manager', 'admin');
CREATE TYPE sync_direction AS ENUM ('excel_to_db', 'db_to_excel');
CREATE TYPE product_source AS ENUM ('manual', 'excel_sync');
CREATE TYPE order_status AS ENUM (
  'pending', 'confirmed', 'processing', 'shipped',
  'delivered', 'cancelled', 'refunded'
);
CREATE TYPE payment_provider AS ENUM ('wayforpay', 'liqpay', 'fondy', 'stripe');
CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'failed', 'refunded');

----------------------------
-- 2. TABLES
----------------------------

-- 2.1 Profiles (extends auth.users)
CREATE TABLE public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT,
  phone       TEXT,
  role        user_role NOT NULL DEFAULT 'customer',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.2 Categories
CREATE TABLE public.categories (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  description TEXT,
  parent_id   BIGINT REFERENCES public.categories(id) ON DELETE SET NULL,
  pet_type    TEXT, -- 'cat','dog','small_pet','bird','aquatic',...
  image_url   TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_categories_slug ON public.categories(slug);
CREATE INDEX idx_categories_parent ON public.categories(parent_id);

-- 2.3 Brands
CREATE TABLE public.brands (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  logo_url    TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_brands_slug ON public.brands(slug);

-- 2.4 Products
CREATE TABLE public.products (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku              TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  slug             TEXT NOT NULL UNIQUE,
  description      TEXT,
  category_id      BIGINT REFERENCES public.categories(id) ON DELETE SET NULL,
  brand_id         BIGINT REFERENCES public.brands(id) ON DELETE SET NULL,
  price            NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  compare_at_price NUMERIC(10, 2) CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
  currency         TEXT NOT NULL DEFAULT 'UAH',
  stock_qty        INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  attributes       JSONB,
  images           TEXT[] DEFAULT '{}',
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  source           product_source NOT NULL DEFAULT 'manual',
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_products_slug ON public.products(slug);
CREATE INDEX idx_products_sku ON public.products(sku);
CREATE INDEX idx_products_category ON public.products(category_id);
CREATE INDEX idx_products_brand ON public.products(brand_id);
CREATE INDEX idx_products_active ON public.products(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_products_fts ON public.products
  USING GIN (to_tsvector('ukrainian', coalesce(name, '') || ' ' || coalesce(description, '')));
CREATE INDEX idx_products_trgm ON public.products
  USING GIN (name gin_trgm_ops);

-- 2.5 Carts
CREATE TABLE public.carts (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT carts_user_or_session CHECK (user_id IS NOT NULL OR session_id IS NOT NULL)
);

CREATE INDEX idx_carts_user ON public.carts(user_id);
CREATE INDEX idx_carts_session ON public.carts(session_id);

-- 2.6 Cart Items
CREATE TABLE public.cart_items (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cart_id    UUID NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  qty        INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cart_id, product_id)
);

CREATE INDEX idx_cart_items_cart ON public.cart_items(cart_id);

-- 2.7 Orders
CREATE TABLE public.orders (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status           order_status NOT NULL DEFAULT 'pending',
  total            NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
  currency         TEXT NOT NULL DEFAULT 'UAH',
  shipping_address JSONB,
  billing_address  JSONB,
  payment_provider payment_provider,
  payment_status   payment_status NOT NULL DEFAULT 'pending',
  payment_id       TEXT,
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_orders_user ON public.orders(user_id);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_orders_created ON public.orders(created_at DESC);

-- 2.8 Order Items
CREATE TABLE public.order_items (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id            UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id          BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name        TEXT NOT NULL, -- snapshot
  product_sku         TEXT NOT NULL, -- snapshot
  qty                 INTEGER NOT NULL CHECK (qty > 0),
  unit_price          NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_items_order ON public.order_items(order_id);

-- 2.9 Reviews
CREATE TABLE public.reviews (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id  BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating      SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment     TEXT,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, user_id)
);

CREATE INDEX idx_reviews_product ON public.reviews(product_id);

-- 2.10 Sync Log
CREATE TABLE public.sync_log (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_sku    TEXT NOT NULL,
  direction      sync_direction NOT NULL,
  changed_fields TEXT[],
  conflict       BOOLEAN NOT NULL DEFAULT FALSE,
  metadata       JSONB,
  synced_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sync_log_product ON public.sync_log(product_sku);
CREATE INDEX idx_sync_log_time ON public.sync_log(synced_at DESC);

-- 2.11 Admin Audit Log
CREATE TABLE public.admin_audit_log (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action      TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id   TEXT,
  details     JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_audit_log_actor ON public.admin_audit_log(actor_id);
CREATE INDEX idx_admin_audit_log_time ON public.admin_audit_log(created_at DESC);

-- 2.12 Webhook Subscriptions (for Excel sync)
CREATE TABLE public.webhook_subscriptions (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subscription_id TEXT NOT NULL UNIQUE,
  resource        TEXT NOT NULL,
  expires_at      TIMESTAMPTZ NOT NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

----------------------------
-- 3. ROW-LEVEL SECURITY
----------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_subscriptions ENABLE ROW LEVEL SECURITY;

-- 3.1 Profiles
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (id = auth.uid());
CREATE POLICY "profiles_select_admin" ON public.profiles
  FOR SELECT USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid());
CREATE POLICY "profiles_update_role_admin" ON public.profiles
  FOR UPDATE USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin'))
  WITH CHECK (auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin'));

-- 3.2 Categories
CREATE POLICY "categories_select_public" ON public.categories
  FOR SELECT USING (is_active = TRUE OR auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "categories_write_staff" ON public.categories
  FOR INSERT WITH CHECK (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "categories_write_staff_update" ON public.categories
  FOR UPDATE USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "categories_write_staff_delete" ON public.categories
  FOR DELETE USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.3 Brands
CREATE POLICY "brands_select_public" ON public.brands
  FOR SELECT USING (is_active = TRUE OR auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "brands_write_staff" ON public.brands
  FOR INSERT WITH CHECK (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "brands_write_staff_update" ON public.brands
  FOR UPDATE USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "brands_write_staff_delete" ON public.brands
  FOR DELETE USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.4 Products
CREATE POLICY "products_select_public" ON public.products
  FOR SELECT USING (is_active = TRUE OR auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "products_write_staff" ON public.products
  FOR INSERT WITH CHECK (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "products_write_staff_update" ON public.products
  FOR UPDATE USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));
CREATE POLICY "products_write_staff_delete" ON public.products
  FOR DELETE USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.5 Carts
CREATE POLICY "carts_own" ON public.carts
  FOR ALL USING (user_id = auth.uid());
CREATE POLICY "carts_staff" ON public.carts
  FOR SELECT USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.6 Cart Items
CREATE POLICY "cart_items_own" ON public.cart_items
  FOR ALL USING (cart_id IN (SELECT id FROM public.carts WHERE user_id = auth.uid()));
CREATE POLICY "cart_items_staff" ON public.cart_items
  FOR SELECT USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.7 Orders
CREATE POLICY "orders_own" ON public.orders
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "orders_insert_own" ON public.orders
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "orders_staff" ON public.orders
  FOR ALL USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.8 Order Items
CREATE POLICY "order_items_own" ON public.order_items
  FOR SELECT USING (order_id IN (SELECT id FROM public.orders WHERE user_id = auth.uid()));
CREATE POLICY "order_items_staff" ON public.order_items
  FOR ALL USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.9 Reviews
CREATE POLICY "reviews_select_public" ON public.reviews
  FOR SELECT USING (is_approved = TRUE OR user_id = auth.uid());
CREATE POLICY "reviews_insert_own" ON public.reviews
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "reviews_staff" ON public.reviews
  FOR ALL USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.10 Sync Log
CREATE POLICY "sync_log_staff" ON public.sync_log
  FOR ALL USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.11 Admin Audit Log
CREATE POLICY "admin_audit_log_staff" ON public.admin_audit_log
  FOR ALL USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

-- 3.12 Webhook Subscriptions
CREATE POLICY "webhook_subscriptions_staff" ON public.webhook_subscriptions
  FOR ALL USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

----------------------------
-- 4. TRIGGERS
----------------------------

-- 4.1 Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    NEW.raw_user_meta_data ->> 'phone'
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 4.2 Auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_brands_updated_at
  BEFORE UPDATE ON public.brands FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_carts_updated_at
  BEFORE UPDATE ON public.carts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
