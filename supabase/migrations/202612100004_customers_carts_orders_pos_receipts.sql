
-- Migration 0004: Customers, Addresses, Shopping Carts,
-- Sales Orders, POS, Payments & Receipts
-- Currency: PHP

-- =========================================================
-- 1. CUSTOMERS
-- =========================================================

CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  profile_id uuid UNIQUE
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  customer_code text NOT NULL UNIQUE
    CHECK (char_length(btrim(customer_code)) > 0),

  full_name text NOT NULL
    CHECK (char_length(btrim(full_name)) > 0),

  email text,
  phone text,
  marketing_opt_in boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_customers_email
  ON public.customers (email)
  WHERE email IS NOT NULL;

CREATE INDEX idx_customers_phone
  ON public.customers (phone)
  WHERE phone IS NOT NULL;

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Prevent customers from linking their record to another profile.

CREATE OR REPLACE FUNCTION public.guard_customer_profile_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN

    IF NEW.profile_id IS NOT NULL
       AND NEW.profile_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION
        'Customers can only link their own authenticated profile.';
    END IF;

    IF TG_OP = 'UPDATE'
       AND OLD.profile_id IS NOT NULL
       AND NEW.profile_id IS DISTINCT FROM OLD.profile_id THEN
      RAISE EXCEPTION
        'An existing customer profile link cannot be changed by the customer.';
    END IF;

  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_customer_profile_link
  BEFORE INSERT OR UPDATE OF profile_id
  ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_customer_profile_link();

REVOKE ALL ON FUNCTION public.guard_customer_profile_link()
  FROM PUBLIC, anon, authenticated;

-- Resolve the authenticated user's customer record.

CREATE OR REPLACE FUNCTION public.current_customer_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT c.id
  FROM public.customers AS c
  WHERE c.profile_id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_customer_id()
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.current_customer_id()
  TO authenticated;

-- =========================================================
-- 2. CUSTOMER ADDRESSES
-- =========================================================

CREATE TABLE public.customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  customer_id uuid NOT NULL
    REFERENCES public.customers (id) ON DELETE CASCADE,

  label text NOT NULL DEFAULT 'Home',

  recipient_name text NOT NULL
    CHECK (char_length(btrim(recipient_name)) > 0),

  phone text NOT NULL
    CHECK (char_length(btrim(phone)) > 0),

  street_line_1 text NOT NULL
    CHECK (char_length(btrim(street_line_1)) > 0),

  street_line_2 text,
  district text,

  city text NOT NULL
    CHECK (char_length(btrim(city)) > 0),

  province_state text NOT NULL
    CHECK (char_length(btrim(province_state)) > 0),

  postal_code text NOT NULL
    CHECK (char_length(btrim(postal_code)) > 0),

  country text NOT NULL DEFAULT 'PH',

  is_default_shipping boolean NOT NULL DEFAULT false,
  is_default_billing boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_customer_addresses_customer
  ON public.customer_addresses (customer_id);

CREATE UNIQUE INDEX uidx_customer_default_shipping
  ON public.customer_addresses (customer_id)
  WHERE is_default_shipping = true;

CREATE UNIQUE INDEX uidx_customer_default_billing
  ON public.customer_addresses (customer_id)
  WHERE is_default_billing = true;

CREATE TRIGGER trg_customer_addresses_updated_at
  BEFORE UPDATE ON public.customer_addresses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 3. SHOPPING CARTS
-- =========================================================

CREATE TABLE public.shopping_carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  customer_id uuid NOT NULL
    REFERENCES public.customers (id) ON DELETE CASCADE,

  status public.cart_status NOT NULL DEFAULT 'active',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uidx_shopping_carts_one_active_per_customer
  ON public.shopping_carts (customer_id)
  WHERE status = 'active';

CREATE TRIGGER trg_shopping_carts_updated_at
  BEFORE UPDATE ON public.shopping_carts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  cart_id uuid NOT NULL
    REFERENCES public.shopping_carts (id) ON DELETE CASCADE,

  variant_id uuid NOT NULL
    REFERENCES public.product_variants (id) ON DELETE RESTRICT,

  quantity integer NOT NULL CHECK (quantity > 0),

  added_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (cart_id, variant_id)
);

CREATE INDEX idx_cart_items_cart
  ON public.cart_items (cart_id);

CREATE TRIGGER trg_cart_items_updated_at
  BEFORE UPDATE ON public.cart_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 4. SALES ORDERS
-- =========================================================

CREATE TABLE public.sales_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  order_number text NOT NULL UNIQUE
    CHECK (char_length(btrim(order_number)) > 0),

  channel public.sales_channel NOT NULL,

  customer_id uuid
    REFERENCES public.customers (id) ON DELETE RESTRICT,

  shipping_address_snapshot jsonb,
  billing_address_snapshot jsonb,

  status public.order_status NOT NULL DEFAULT 'pending_payment',

  payment_status public.payment_status NOT NULL DEFAULT 'unpaid',

  currency text NOT NULL DEFAULT 'PHP'
    CHECK (currency = 'PHP'),

  subtotal_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (subtotal_amount >= 0),

  discount_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (
      discount_amount >= 0
      AND discount_amount <= subtotal_amount
    ),

  tax_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (tax_amount >= 0),

  shipping_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (shipping_amount >= 0),

  total_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (total_amount >= 0),

  notes text,

  handled_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  placed_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sales_orders_customer_placed
  ON public.sales_orders (customer_id, placed_at DESC);

CREATE INDEX idx_sales_orders_channel_status_placed
  ON public.sales_orders (channel, status, placed_at DESC);

CREATE TRIGGER trg_sales_orders_updated_at
  BEFORE UPDATE ON public.sales_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 5. SALES ORDER ITEMS
-- =========================================================

CREATE TABLE public.sales_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  order_id uuid NOT NULL
    REFERENCES public.sales_orders (id) ON DELETE CASCADE,

  variant_id uuid NOT NULL
    REFERENCES public.product_variants (id) ON DELETE RESTRICT,

  product_name_snapshot text NOT NULL
    CHECK (char_length(btrim(product_name_snapshot)) > 0),

  variant_name_snapshot text NOT NULL
    CHECK (char_length(btrim(variant_name_snapshot)) > 0),

  sku_snapshot text NOT NULL
    CHECK (char_length(btrim(sku_snapshot)) > 0),

  quantity integer NOT NULL CHECK (quantity > 0),

  unit_price numeric(12, 2) NOT NULL
    CHECK (unit_price >= 0),

  discount_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (
      discount_amount >= 0
      AND discount_amount <= quantity * unit_price
    ),

  line_total numeric(12, 2)
    GENERATED ALWAYS AS (
      round((quantity * unit_price) - discount_amount, 2)
    ) STORED
);

CREATE INDEX idx_sales_order_items_order
  ON public.sales_order_items (order_id);

CREATE INDEX idx_sales_order_items_variant
  ON public.sales_order_items (variant_id);

-- =========================================================
-- 6. POS TRANSACTIONS
-- Only POS orders may have POS transaction records.
-- =========================================================

CREATE TABLE public.pos_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  transaction_number text NOT NULL UNIQUE
    CHECK (char_length(btrim(transaction_number)) > 0),

  order_id uuid NOT NULL UNIQUE
    REFERENCES public.sales_orders (id) ON DELETE RESTRICT,

  cashier_id uuid NOT NULL
    REFERENCES public.profiles (id) ON DELETE RESTRICT,

  register_id text NOT NULL DEFAULT 'MAIN-POS',

  currency text NOT NULL DEFAULT 'PHP'
    CHECK (currency = 'PHP'),

  cash_tendered numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (cash_tendered >= 0),

  change_due numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (change_due >= 0),

  status public.pos_tx_status NOT NULL DEFAULT 'completed',

  transacted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_pos_transactions_cashier_time
  ON public.pos_transactions (cashier_id, transacted_at DESC);

CREATE OR REPLACE FUNCTION public.validate_pos_transaction_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_channel public.sales_channel;
BEGIN
  SELECT so.channel
  INTO v_channel
  FROM public.sales_orders AS so
  WHERE so.id = NEW.order_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sales order does not exist.';
  END IF;

  IF v_channel <> 'pos' THEN
    RAISE EXCEPTION
      'POS transactions can only be linked to POS sales orders.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_pos_transaction_order
  BEFORE INSERT OR UPDATE OF order_id
  ON public.pos_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_pos_transaction_order();

REVOKE ALL ON FUNCTION public.validate_pos_transaction_order()
  FROM PUBLIC, anon, authenticated;

-- =========================================================
-- 7. PAYMENTS
-- =========================================================

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  order_id uuid NOT NULL
    REFERENCES public.sales_orders (id) ON DELETE RESTRICT,

  pos_transaction_id uuid
    REFERENCES public.pos_transactions (id) ON DELETE RESTRICT,

  payment_method public.payment_method NOT NULL,

  currency text NOT NULL DEFAULT 'PHP'
    CHECK (currency = 'PHP'),

  amount numeric(12, 2) NOT NULL
    CHECK (amount > 0),

  status public.payment_tx_status NOT NULL DEFAULT 'pending',

  provider_reference text,

  paid_at timestamptz,

  recorded_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_payments_order
  ON public.payments (order_id);

CREATE INDEX idx_payments_pos_tx
  ON public.payments (pos_transaction_id)
  WHERE pos_transaction_id IS NOT NULL;

CREATE INDEX idx_payments_status_created
  ON public.payments (status, created_at DESC);

-- Ensure a payment's POS transaction belongs to the same order.

CREATE OR REPLACE FUNCTION public.validate_payment_pos_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pos_order_id uuid;
  v_order_channel public.sales_channel;
BEGIN
  SELECT so.channel
  INTO v_order_channel
  FROM public.sales_orders AS so
  WHERE so.id = NEW.order_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment sales order does not exist.';
  END IF;

  IF NEW.pos_transaction_id IS NOT NULL THEN

    SELECT pt.order_id
    INTO v_pos_order_id
    FROM public.pos_transactions AS pt
    WHERE pt.id = NEW.pos_transaction_id
    FOR KEY SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'POS transaction does not exist.';
    END IF;

    IF v_pos_order_id IS DISTINCT FROM NEW.order_id THEN
      RAISE EXCEPTION
        'Payment and POS transaction must belong to the same order.';
    END IF;

  END IF;

  IF NEW.pos_transaction_id IS NOT NULL
     AND v_order_channel <> 'pos' THEN
    RAISE EXCEPTION
      'Only POS orders can reference a POS transaction.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_payment_pos_order
  BEFORE INSERT OR UPDATE OF order_id, pos_transaction_id
  ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_payment_pos_order();

REVOKE ALL ON FUNCTION public.validate_payment_pos_order()
  FROM PUBLIC, anon, authenticated;

-- =========================================================
-- 8. RECEIPTS
-- Receipt snapshots are immutable after issuance.
-- A trusted process may attach a PDF storage path once.
-- =========================================================

CREATE TABLE public.receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  receipt_number text NOT NULL UNIQUE
    CHECK (char_length(btrim(receipt_number)) > 0),

  order_id uuid NOT NULL UNIQUE
    REFERENCES public.sales_orders (id) ON DELETE RESTRICT,

  pos_transaction_id uuid UNIQUE
    REFERENCES public.pos_transactions (id) ON DELETE RESTRICT,

  customer_id uuid
    REFERENCES public.customers (id) ON DELETE SET NULL,

  issued_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  currency text NOT NULL DEFAULT 'PHP'
    CHECK (currency = 'PHP'),

  total_amount numeric(12, 2) NOT NULL
    CHECK (total_amount >= 0),

  receipt_snapshot jsonb NOT NULL
    CHECK (jsonb_typeof(receipt_snapshot) = 'object'),

  storage_bucket text NOT NULL DEFAULT 'receipt-documents'
    CHECK (storage_bucket = 'receipt-documents'),

  storage_path text
    CHECK (
      storage_path IS NULL
      OR char_length(btrim(storage_path)) > 0
    ),

  issued_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_receipts_customer_issued
  ON public.receipts (customer_id, issued_at DESC);

-- Verify that receipt details match the corresponding order.

CREATE OR REPLACE FUNCTION public.validate_receipt_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_customer_id uuid;
  v_order_total numeric(12, 2);
  v_channel public.sales_channel;
  v_pos_order_id uuid;
BEGIN
  SELECT so.customer_id, so.total_amount, so.channel
  INTO v_customer_id, v_order_total, v_channel
  FROM public.sales_orders AS so
  WHERE so.id = NEW.order_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Receipt sales order does not exist.';
  END IF;

  IF NEW.customer_id IS DISTINCT FROM v_customer_id THEN
    RAISE EXCEPTION
      'Receipt customer must match the sales order customer.';
  END IF;

  IF NEW.total_amount IS DISTINCT FROM v_order_total THEN
    RAISE EXCEPTION
      'Receipt total must match the sales order total.';
  END IF;

  IF v_channel = 'pos' THEN

    IF NEW.pos_transaction_id IS NULL THEN
      RAISE EXCEPTION
        'A POS receipt must reference its POS transaction.';
    END IF;

    SELECT pt.order_id
    INTO v_pos_order_id
    FROM public.pos_transactions AS pt
    WHERE pt.id = NEW.pos_transaction_id
    FOR KEY SHARE;

    IF NOT FOUND OR v_pos_order_id IS DISTINCT FROM NEW.order_id THEN
      RAISE EXCEPTION
        'Receipt POS transaction must belong to the same order.';
    END IF;

  ELSE

    IF NEW.pos_transaction_id IS NOT NULL THEN
      RAISE EXCEPTION
        'An online receipt cannot reference a POS transaction.';
    END IF;

  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_receipt_order
  BEFORE INSERT OR UPDATE OF
    order_id,
    pos_transaction_id,
    customer_id,
    total_amount
  ON public.receipts
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_receipt_order();

-- Prevent editing or deleting issued receipts.
-- Allow only a one-time storage_path assignment from NULL.
-- All other receipt fields must remain exactly unchanged.

CREATE OR REPLACE FUNCTION public.prevent_receipt_modification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.storage_path IS NULL
     AND NEW.storage_path IS NOT NULL
     AND (to_jsonb(NEW) - 'storage_path') =
         (to_jsonb(OLD) - 'storage_path')
  THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION
    'Issued receipts cannot be modified or deleted.';
END;
$$;

CREATE TRIGGER trg_receipts_immutable
  BEFORE UPDATE OR DELETE ON public.receipts
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_receipt_modification();

REVOKE ALL ON FUNCTION public.validate_receipt_order()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.prevent_receipt_modification()
  FROM PUBLIC, anon, authenticated;

-- =========================================================
-- 9. UNIFIED SALES HISTORY VIEW
-- Derived query view; no duplicated sales data.
-- Base table access remains controlled by RLS.
-- =========================================================

CREATE OR REPLACE VIEW public.sales_history_view
WITH (security_invoker = true)
AS
SELECT
  so.id AS order_id,
  so.order_number,
  so.channel,
  so.customer_id,
  c.full_name AS customer_name,
  so.status AS order_status,
  so.payment_status,
  so.currency,
  so.subtotal_amount,
  so.discount_amount,
  so.tax_amount,
  so.shipping_amount,
  so.total_amount,
  so.placed_at,
  so.completed_at,
  pt.id AS pos_transaction_id,
  pt.transaction_number,
  pt.register_id,
  pt.cashier_id,
  r.id AS receipt_id,
  r.receipt_number,
  r.issued_at AS receipt_issued_at,
  COALESCE(pay.captured_total, 0.00) AS total_paid_amount

FROM public.sales_orders AS so

LEFT JOIN public.customers AS c
  ON c.id = so.customer_id

LEFT JOIN public.pos_transactions AS pt
  ON pt.order_id = so.id

LEFT JOIN public.receipts AS r
  ON r.order_id = so.id

LEFT JOIN LATERAL (
  SELECT COALESCE(sum(p.amount), 0.00) AS captured_total
  FROM public.payments AS p
  WHERE p.order_id = so.id
    AND p.status = 'captured'
) AS pay ON true;
