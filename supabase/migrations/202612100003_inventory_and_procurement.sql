
-- Migration 0003: Inventory, Stock Movements, Suppliers,
-- Purchase Orders & Deliveries

-- =========================================================
-- 1. INVENTORY ITEMS
-- One inventory record per product variant.
-- All monetary values use PHP.
-- =========================================================

CREATE TABLE public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  variant_id uuid NOT NULL UNIQUE
    REFERENCES public.product_variants (id) ON DELETE CASCADE,

  quantity_on_hand integer NOT NULL DEFAULT 0
    CHECK (quantity_on_hand >= 0),

  quantity_reserved integer NOT NULL DEFAULT 0
    CHECK (
      quantity_reserved >= 0
      AND quantity_reserved <= quantity_on_hand
    ),

  reorder_level integer NOT NULL DEFAULT 5
    CHECK (reorder_level >= 0),

  currency text NOT NULL DEFAULT 'PHP'
    CHECK (currency = 'PHP'),

  average_cost numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (average_cost >= 0),

  last_counted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_inventory_low_stock
  ON public.inventory_items (quantity_on_hand, reorder_level);

CREATE TRIGGER trg_inventory_items_updated_at
  BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically initialize inventory when a new variant is created.

CREATE OR REPLACE FUNCTION public.handle_new_product_variant_inventory()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.inventory_items (variant_id)
  VALUES (NEW.id)
  ON CONFLICT (variant_id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_product_variant_init_inventory
  AFTER INSERT ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_product_variant_inventory();

REVOKE ALL ON FUNCTION public.handle_new_product_variant_inventory()
  FROM PUBLIC, anon, authenticated;

-- =========================================================
-- 2. STOCK MOVEMENTS
-- Append-only inventory history.
--
-- balance_after is defined as AVAILABLE STOCK:
-- quantity_on_hand - quantity_reserved.
-- All inventory RPCs in Migration 0007 must use this
-- same definition consistently.
-- =========================================================

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  variant_id uuid NOT NULL
    REFERENCES public.product_variants (id) ON DELETE RESTRICT,

  movement_type public.stock_movement_type NOT NULL,

  quantity_delta integer NOT NULL
    CHECK (quantity_delta <> 0),

  balance_after integer NOT NULL
    CHECK (balance_after >= 0),

  unit_cost numeric(12, 2)
    CHECK (unit_cost IS NULL OR unit_cost >= 0),

  reference_type text,
  reference_id uuid,
  reason text,

  performed_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_stock_movements_variant_created
  ON public.stock_movements (variant_id, created_at DESC);

CREATE INDEX idx_stock_movements_reference
  ON public.stock_movements (reference_type, reference_id);

-- Prevent editing or deleting historical stock movements.

CREATE OR REPLACE FUNCTION public.prevent_stock_movement_modification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION
    'Stock movement history cannot be updated or deleted.';
END;
$$;

CREATE TRIGGER trg_stock_movements_immutable
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_stock_movement_modification();

REVOKE ALL ON FUNCTION public.prevent_stock_movement_modification()
  FROM PUBLIC, anon, authenticated;

-- =========================================================
-- 3. SUPPLIERS
-- =========================================================

CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  code text NOT NULL UNIQUE
    CHECK (char_length(btrim(code)) > 0),

  name text NOT NULL
    CHECK (char_length(btrim(name)) > 0),

  contact_name text,
  email text,
  phone text,
  address text,
  payment_terms text,
  notes text,

  is_active boolean NOT NULL DEFAULT true,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_suppliers_active_name
  ON public.suppliers (is_active, name);

CREATE TRIGGER trg_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 4. PURCHASE ORDERS
-- =========================================================

CREATE TABLE public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  po_number text NOT NULL UNIQUE
    CHECK (char_length(btrim(po_number)) > 0),

  supplier_id uuid NOT NULL
    REFERENCES public.suppliers (id) ON DELETE RESTRICT,

  status public.purchase_order_status NOT NULL DEFAULT 'draft',

  ordered_at timestamptz,
  expected_delivery_date date,

  currency text NOT NULL DEFAULT 'PHP'
    CHECK (currency = 'PHP'),

  subtotal_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (subtotal_amount >= 0),

  tax_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (tax_amount >= 0),

  shipping_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (shipping_amount >= 0),

  total_amount numeric(12, 2) NOT NULL DEFAULT 0.00
    CHECK (total_amount >= 0),

  notes text,

  created_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  approved_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_purchase_orders_supplier_status
  ON public.purchase_orders (supplier_id, status);

CREATE INDEX idx_purchase_orders_created_at
  ON public.purchase_orders (created_at DESC);

CREATE TRIGGER trg_purchase_orders_updated_at
  BEFORE UPDATE ON public.purchase_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 5. PURCHASE ORDER ITEMS
-- =========================================================

CREATE TABLE public.purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  purchase_order_id uuid NOT NULL
    REFERENCES public.purchase_orders (id) ON DELETE CASCADE,

  variant_id uuid NOT NULL
    REFERENCES public.product_variants (id) ON DELETE RESTRICT,

  quantity_ordered integer NOT NULL
    CHECK (quantity_ordered > 0),

  quantity_received integer NOT NULL DEFAULT 0
    CHECK (
      quantity_received >= 0
      AND quantity_received <= quantity_ordered
    ),

  unit_cost numeric(12, 2) NOT NULL
    CHECK (unit_cost >= 0),

  line_total numeric(12, 2)
    GENERATED ALWAYS AS (
      round(quantity_ordered * unit_cost, 2)
    ) STORED,

  UNIQUE (purchase_order_id, variant_id)
);

CREATE INDEX idx_po_items_po
  ON public.purchase_order_items (purchase_order_id);

CREATE INDEX idx_po_items_variant
  ON public.purchase_order_items (variant_id);

-- =========================================================
-- 6. SUPPLIER DELIVERIES
-- A delivery starts pending inspection.
-- The receiving RPC must explicitly confirm acceptance.
-- =========================================================

CREATE TABLE public.supplier_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  delivery_number text NOT NULL UNIQUE
    CHECK (char_length(btrim(delivery_number)) > 0),

  purchase_order_id uuid NOT NULL
    REFERENCES public.purchase_orders (id) ON DELETE RESTRICT,

  supplier_id uuid NOT NULL
    REFERENCES public.suppliers (id) ON DELETE RESTRICT,

  status public.delivery_status NOT NULL DEFAULT 'pending_inspection',

  supplier_invoice_number text,

  received_at timestamptz NOT NULL DEFAULT now(),

  received_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  notes text,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_supplier_deliveries_po_received
  ON public.supplier_deliveries (purchase_order_id, received_at DESC);

CREATE INDEX idx_supplier_deliveries_supplier
  ON public.supplier_deliveries (supplier_id, received_at DESC);

-- Ensure a delivery uses the supplier belonging to its purchase order.

CREATE OR REPLACE FUNCTION public.validate_delivery_supplier()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_supplier_id uuid;
BEGIN
  SELECT po.supplier_id
  INTO v_supplier_id
  FROM public.purchase_orders AS po
  WHERE po.id = NEW.purchase_order_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order does not exist.';
  END IF;

  IF NEW.supplier_id IS DISTINCT FROM v_supplier_id THEN
    RAISE EXCEPTION
      'Delivery supplier must match the purchase order supplier.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_delivery_supplier
  BEFORE INSERT OR UPDATE OF purchase_order_id, supplier_id
  ON public.supplier_deliveries
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_delivery_supplier();

REVOKE ALL ON FUNCTION public.validate_delivery_supplier()
  FROM PUBLIC, anon, authenticated;

-- =========================================================
-- 7. SUPPLIER DELIVERY ITEMS
-- =========================================================

CREATE TABLE public.supplier_delivery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  delivery_id uuid NOT NULL
    REFERENCES public.supplier_deliveries (id) ON DELETE CASCADE,

  purchase_order_item_id uuid NOT NULL
    REFERENCES public.purchase_order_items (id) ON DELETE RESTRICT,

  variant_id uuid NOT NULL
    REFERENCES public.product_variants (id) ON DELETE RESTRICT,

  quantity_received integer NOT NULL
    CHECK (quantity_received > 0),

  unit_cost numeric(12, 2) NOT NULL
    CHECK (unit_cost >= 0),

  batch_number text,
  expiry_date date
);

CREATE INDEX idx_delivery_items_delivery
  ON public.supplier_delivery_items (delivery_id);

CREATE INDEX idx_delivery_items_po_item
  ON public.supplier_delivery_items (purchase_order_item_id);

-- Validate that the delivery item belongs to the correct
-- purchase order and references the correct product variant.

CREATE OR REPLACE FUNCTION public.validate_supplier_delivery_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_delivery_po_id uuid;
  v_po_item_po_id uuid;
  v_po_item_variant_id uuid;
BEGIN
  SELECT sd.purchase_order_id
  INTO v_delivery_po_id
  FROM public.supplier_deliveries AS sd
  WHERE sd.id = NEW.delivery_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier delivery does not exist.';
  END IF;

  SELECT poi.purchase_order_id, poi.variant_id
  INTO v_po_item_po_id, v_po_item_variant_id
  FROM public.purchase_order_items AS poi
  WHERE poi.id = NEW.purchase_order_item_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order item does not exist.';
  END IF;

  IF v_delivery_po_id IS DISTINCT FROM v_po_item_po_id THEN
    RAISE EXCEPTION
      'Delivery item must belong to the delivery purchase order.';
  END IF;

  IF v_po_item_variant_id IS DISTINCT FROM NEW.variant_id THEN
    RAISE EXCEPTION
      'Delivery item variant must match the purchase order item variant.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_supplier_delivery_item
  BEFORE INSERT OR UPDATE OF
    delivery_id,
    purchase_order_item_id,
    variant_id
  ON public.supplier_delivery_items
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_supplier_delivery_item();

REVOKE ALL ON FUNCTION public.validate_supplier_delivery_item()
  FROM PUBLIC, anon, authenticated;
