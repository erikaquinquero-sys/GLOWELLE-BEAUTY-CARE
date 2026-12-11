
-- Migration 0007: Atomic Transactional RPC Functions & Document Sequences
-- GLOWELLE BEAUTY & CARE
-- Apply only after migrations 0001–0006 have been reviewed and saved.

-- =========================================================
-- 1. CONCURRENCY-SAFE DOCUMENT NUMBER SEQUENCES
-- =========================================================

CREATE SEQUENCE IF NOT EXISTS public.seq_order_number START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_pos_tx_number START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_receipt_number START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_delivery_number START 1;

CREATE OR REPLACE FUNCTION public.next_document_number(
  p_prefix text,
  p_seq regclass
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_seq_val bigint;
BEGIN
  IF p_prefix IS NULL OR btrim(p_prefix) = '' OR p_seq IS NULL THEN
    RAISE EXCEPTION 'A valid document prefix and sequence are required.';
  END IF;

  v_seq_val := nextval(p_seq);

  RETURN p_prefix || '-' ||
    to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD') || '-' ||
    lpad(v_seq_val::text, 6, '0');
END;
$$;


-- =========================================================
-- 2. ADMIN-CONFIGURABLE TAX CALCULATION
-- No assumed tax rate. Tax settings come from site_settings.
-- Shipping is treated as non-taxable in this migration.
-- =========================================================

CREATE OR REPLACE FUNCTION public.calculate_configured_tax(
  p_net_amount numeric
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_config jsonb;
  v_enabled boolean := false;
  v_rate numeric := 0;
  v_mode text := 'exclusive';
BEGIN
  IF p_net_amount IS NULL OR p_net_amount <= 0 THEN
    RETURN 0.00;
  END IF;

  SELECT s.value
  INTO v_config
  FROM public.site_settings AS s
  WHERE s.key = 'tax_config'
  LIMIT 1;

  IF v_config IS NULL THEN
    RETURN 0.00;
  END IF;

  IF jsonb_typeof(v_config -> 'enabled') <> 'boolean'
     OR jsonb_typeof(v_config -> 'rate_percent') <> 'number'
     OR jsonb_typeof(v_config -> 'mode') <> 'string' THEN
    RAISE EXCEPTION 'Tax configuration is incomplete or invalid.';
  END IF;

  v_enabled := (v_config ->> 'enabled')::boolean;
  v_rate := (v_config ->> 'rate_percent')::numeric;
  v_mode := v_config ->> 'mode';

  IF v_rate < 0 OR v_rate > 100 THEN
    RAISE EXCEPTION 'Invalid tax rate: %', v_rate;
  END IF;

  IF v_mode NOT IN ('inclusive', 'exclusive') THEN
    RAISE EXCEPTION 'Invalid tax calculation mode: %', v_mode;
  END IF;

  IF NOT v_enabled OR v_rate = 0 THEN
    RETURN 0.00;
  END IF;

  v_rate := v_rate / 100.0;

  IF v_mode = 'inclusive' THEN
    RETURN round(p_net_amount - (p_net_amount / (1 + v_rate)), 2);
  END IF;

  RETURN round(p_net_amount * v_rate, 2);
END;
$$;


-- =========================================================
-- 3. CUSTOMER CART CHECKOUT
-- Locks cart, product, variant, and inventory records.
-- Reserves stock and creates the online order atomically.
-- =========================================================

CREATE OR REPLACE FUNCTION public.checkout_cart(
  p_shipping_address_id uuid,
  p_billing_address_id uuid DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_customer_id uuid;
  v_cart_id uuid;
  v_shipping_snapshot jsonb;
  v_billing_snapshot jsonb;
  v_subtotal numeric(12, 2) := 0.00;
  v_tax_amount numeric(12, 2) := 0.00;
  v_shipping_amount numeric(12, 2) := 0.00;
  v_total_amount numeric(12, 2) := 0.00;
  v_order_id uuid;
  v_order_number text;
  v_item_count integer := 0;
  v_cart_item_count integer := 0;
  v_line record;
  v_available integer;
  v_new_reserved integer;
  v_tax_mode text := 'exclusive';
  v_tax_enabled boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required for checkout.';
  END IF;

  SELECT c.id
  INTO v_customer_id
  FROM public.customers AS c
  JOIN public.profiles AS p ON p.id = c.profile_id
  WHERE c.profile_id = v_uid
    AND p.is_active = true
  LIMIT 1;

  IF v_customer_id IS NULL THEN
    RAISE EXCEPTION 'Customer profile not found or inactive.';
  END IF;

  SELECT to_jsonb(ca.*)
  INTO v_shipping_snapshot
  FROM public.customer_addresses AS ca
  WHERE ca.id = p_shipping_address_id
    AND ca.customer_id = v_customer_id;

  IF v_shipping_snapshot IS NULL THEN
    RAISE EXCEPTION 'Invalid or unauthorized shipping address.';
  END IF;

  IF p_billing_address_id IS NOT NULL THEN
    SELECT to_jsonb(ca.*)
    INTO v_billing_snapshot
    FROM public.customer_addresses AS ca
    WHERE ca.id = p_billing_address_id
      AND ca.customer_id = v_customer_id;

    IF v_billing_snapshot IS NULL THEN
      RAISE EXCEPTION 'Invalid or unauthorized billing address.';
    END IF;
  ELSE
    v_billing_snapshot := v_shipping_snapshot;
  END IF;

  SELECT sc.id
  INTO v_cart_id
  FROM public.shopping_carts AS sc
  WHERE sc.customer_id = v_customer_id
    AND sc.status = 'active'
  FOR UPDATE;

  IF v_cart_id IS NULL THEN
    RAISE EXCEPTION 'No active shopping cart found.';
  END IF;

  SELECT count(*)
  INTO v_cart_item_count
  FROM public.cart_items
  WHERE cart_id = v_cart_id;

  IF v_cart_item_count = 0 THEN
    RAISE EXCEPTION 'Shopping cart is empty.';
  END IF;

  FOR v_line IN
    SELECT
      ci.variant_id,
      ci.quantity,
      pv.price AS authoritative_price,
      pv.sku,
      pv.variant_name,
      pv.is_active AS variant_active,
      pr.name AS product_name,
      pr.is_active AS product_active,
      ii.quantity_on_hand,
      ii.quantity_reserved
    FROM public.cart_items AS ci
    JOIN public.product_variants AS pv ON pv.id = ci.variant_id
    JOIN public.products AS pr ON pr.id = pv.product_id
    JOIN public.inventory_items AS ii ON ii.variant_id = ci.variant_id
    WHERE ci.cart_id = v_cart_id
    ORDER BY ci.variant_id
    FOR UPDATE OF ci, pv, pr, ii
  LOOP
    IF NOT v_line.product_active OR NOT v_line.variant_active THEN
      RAISE EXCEPTION 'Product variant % (%) is no longer available.',
        v_line.product_name, v_line.sku;
    END IF;

    IF v_line.quantity IS NULL OR v_line.quantity <= 0 THEN
      RAISE EXCEPTION 'Invalid quantity for variant %.', v_line.variant_id;
    END IF;

    IF v_line.authoritative_price IS NULL OR v_line.authoritative_price < 0 THEN
      RAISE EXCEPTION 'Invalid product price for variant %.', v_line.variant_id;
    END IF;

    v_available := v_line.quantity_on_hand - v_line.quantity_reserved;

    IF v_available < v_line.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for % (%). Available: %, requested: %.',
        v_line.product_name, v_line.sku, v_available, v_line.quantity;
    END IF;

    v_item_count := v_item_count + 1;
    v_subtotal := round(
      v_subtotal + (v_line.quantity * v_line.authoritative_price), 2
    );
  END LOOP;

  IF v_item_count <> v_cart_item_count THEN
    RAISE EXCEPTION 'One or more cart items have missing product or inventory records.';
  END IF;

  -- Optional flat shipping fee. Shipping is non-taxable here.
  SELECT
    CASE
      WHEN COALESCE((s.value ->> 'enabled')::boolean, false)
      THEN COALESCE((s.value ->> 'flat_fee')::numeric, 0)
      ELSE 0
    END
  INTO v_shipping_amount
  FROM public.site_settings AS s
  WHERE s.key = 'shipping_config'
  LIMIT 1;

  v_shipping_amount := COALESCE(v_shipping_amount, 0.00);

  IF v_shipping_amount < 0 THEN
    RAISE EXCEPTION 'Shipping fee cannot be negative.';
  END IF;

  SELECT
    COALESCE((s.value ->> 'enabled')::boolean, false),
    COALESCE(s.value ->> 'mode', 'exclusive')
  INTO v_tax_enabled, v_tax_mode
  FROM public.site_settings AS s
  WHERE s.key = 'tax_config'
  LIMIT 1;

  v_tax_enabled := COALESCE(v_tax_enabled, false);
  v_tax_mode := COALESCE(v_tax_mode, 'exclusive');

  IF v_tax_mode NOT IN ('inclusive', 'exclusive') THEN
    RAISE EXCEPTION 'Invalid tax calculation mode.';
  END IF;

  v_tax_amount := public.calculate_configured_tax(v_subtotal);

  IF v_tax_enabled AND v_tax_mode = 'inclusive' THEN
    v_total_amount := round(v_subtotal + v_shipping_amount, 2);
  ELSE
    v_total_amount := round(
      v_subtotal + v_tax_amount + v_shipping_amount, 2
    );
  END IF;

  v_order_number := public.next_document_number(
    'ORD', 'public.seq_order_number'
  );

  INSERT INTO public.sales_orders (
    order_number,
    channel,
    customer_id,
    shipping_address_snapshot,
    billing_address_snapshot,
    status,
    payment_status,
    currency,
    subtotal_amount,
    discount_amount,
    tax_amount,
    shipping_amount,
    total_amount,
    notes
  )
  VALUES (
    v_order_number,
    'online',
    v_customer_id,
    v_shipping_snapshot,
    v_billing_snapshot,
    'pending_payment',
    'unpaid',
    'PHP',
    v_subtotal,
    0.00,
    v_tax_amount,
    v_shipping_amount,
    v_total_amount,
    p_notes
  )
  RETURNING id INTO v_order_id;

  FOR v_line IN
    SELECT
      ci.variant_id,
      ci.quantity,
      pv.price AS authoritative_price,
      pv.sku,
      pv.variant_name,
      pr.name AS product_name,
      ii.quantity_on_hand,
      ii.quantity_reserved
    FROM public.cart_items AS ci
    JOIN public.product_variants AS pv ON pv.id = ci.variant_id
    JOIN public.products AS pr ON pr.id = pv.product_id
    JOIN public.inventory_items AS ii ON ii.variant_id = ci.variant_id
    WHERE ci.cart_id = v_cart_id
    ORDER BY ci.variant_id
  LOOP
    INSERT INTO public.sales_order_items (
      order_id,
      variant_id,
      product_name_snapshot,
      variant_name_snapshot,
      sku_snapshot,
      quantity,
      unit_price,
      discount_amount
    )
    VALUES (
      v_order_id,
      v_line.variant_id,
      v_line.product_name,
      v_line.variant_name,
      v_line.sku,
      v_line.quantity,
      v_line.authoritative_price,
      0.00
    );

    v_new_reserved := v_line.quantity_reserved + v_line.quantity;

    UPDATE public.inventory_items
    SET quantity_reserved = v_new_reserved
    WHERE variant_id = v_line.variant_id;

    INSERT INTO public.stock_movements (
      variant_id,
      movement_type,
      quantity_delta,
      balance_after,
      reference_type,
      reference_id,
      reason,
      performed_by
    )
    VALUES (
      v_line.variant_id,
      'reservation',
      -v_line.quantity,
      v_line.quantity_on_hand - v_new_reserved,
      'sales_order',
      v_order_id,
      'Reserved during online checkout',
      v_uid
    );
  END LOOP;

  UPDATE public.shopping_carts
  SET status = 'converted'
  WHERE id = v_cart_id;

  PERFORM public.write_audit_log(
    'order.checkout_created',
    'sales_order',
    v_order_id,
    NULL,
    jsonb_build_object(
      'order_number', v_order_number,
      'channel', 'online',
      'currency', 'PHP',
      'total_amount', v_total_amount
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'currency', 'PHP',
    'subtotal_amount', v_subtotal,
    'tax_amount', v_tax_amount,
    'shipping_amount', v_shipping_amount,
    'total_amount', v_total_amount
  );
END;
$$;


-- =========================================================
-- 4. POINT-OF-SALE SALE
-- Payment entries are recorded by authorized staff.
-- Non-cash payments require a provider/terminal reference.
-- This does not integrate or automatically verify gateways.
-- =========================================================

CREATE OR REPLACE FUNCTION public.create_pos_sale(
  p_items jsonb,
  p_payments jsonb,
  p_customer_id uuid DEFAULT NULL,
  p_register_id text DEFAULT 'MAIN-POS',
  p_discount_amount numeric DEFAULT 0.00,
  p_cash_tendered numeric DEFAULT 0.00,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order_id uuid;
  v_pos_tx_id uuid;
  v_receipt_id uuid;
  v_order_number text;
  v_tx_number text;
  v_receipt_number text;
  v_subtotal numeric(12, 2) := 0.00;
  v_discount numeric(12, 2) := round(COALESCE(p_discount_amount, 0.00), 2);
  v_tax_amount numeric(12, 2) := 0.00;
  v_taxable_amount numeric(12, 2) := 0.00;
  v_total_amount numeric(12, 2) := 0.00;
  v_total_paid numeric(12, 2) := 0.00;
  v_cash_paid numeric(12, 2) := 0.00;
  v_cash_tendered numeric(12, 2) := round(COALESCE(p_cash_tendered, 0.00), 2);
  v_change_due numeric(12, 2) := 0.00;
  v_item_count integer := 0;
  v_expected_count integer := 0;
  v_processed_count integer := 0;
  v_line record;
  v_pay record;
  v_available integer;
  v_new_on_hand integer;
  v_receipt_items jsonb := '[]'::jsonb;
  v_receipt_snapshot jsonb;
  v_business_name text := 'GLOWELLE BEAUTY & CARE';
  v_tax_enabled boolean := false;
  v_tax_mode text := 'exclusive';
BEGIN
  IF v_uid IS NULL OR NOT public.has_permission('pos.operate') THEN
    RAISE EXCEPTION 'Permission denied: pos.operate permission is required.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one item is required for a POS sale.';
  END IF;

  IF p_payments IS NULL OR jsonb_typeof(p_payments) <> 'array'
     OR jsonb_array_length(p_payments) = 0 THEN
    RAISE EXCEPTION 'At least one payment entry is required for a POS sale.';
  END IF;

  IF v_discount < 0 THEN
    RAISE EXCEPTION 'Discount amount cannot be negative.';
  END IF;

  IF v_cash_tendered < 0 THEN
    RAISE EXCEPTION 'Cash tendered cannot be negative.';
  END IF;

  IF v_discount > 0 AND NOT public.has_permission('pos.discount') THEN
    RAISE EXCEPTION 'Permission denied: pos.discount permission is required.';
  END IF;

  IF p_customer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.customers
    WHERE id = p_customer_id
  ) THEN
    RAISE EXCEPTION 'Referenced customer does not exist.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS elem
    WHERE elem ->> 'variant_id' IS NULL
       OR elem ->> 'quantity' IS NULL
       OR (elem ->> 'quantity') !~ '^[0-9]+$'
       OR (elem ->> 'quantity')::integer <= 0
  ) THEN
    RAISE EXCEPTION 'Every POS item requires a valid variant and positive whole-number quantity.';
  END IF;

  SELECT count(DISTINCT (elem ->> 'variant_id')::uuid)
  INTO v_expected_count
  FROM jsonb_array_elements(p_items) AS elem;

  FOR v_line IN
    WITH requested AS (
      SELECT
        (elem ->> 'variant_id')::uuid AS variant_id,
        sum((elem ->> 'quantity')::integer)::integer AS quantity
      FROM jsonb_array_elements(p_items) AS elem
      GROUP BY (elem ->> 'variant_id')::uuid
    )
    SELECT
      r.variant_id,
      r.quantity,
      pv.price AS authoritative_price,
      pv.sku,
      pv.variant_name,
      pv.is_active AS variant_active,
      pr.name AS product_name,
      pr.is_active AS product_active,
      ii.quantity_on_hand,
      ii.quantity_reserved
    FROM requested AS r
    JOIN public.product_variants AS pv ON pv.id = r.variant_id
    JOIN public.products AS pr ON pr.id = pv.product_id
    JOIN public.inventory_items AS ii ON ii.variant_id = r.variant_id
    ORDER BY r.variant_id
    FOR UPDATE OF pv, pr, ii
  LOOP
    IF NOT v_line.product_active OR NOT v_line.variant_active THEN
      RAISE EXCEPTION 'Variant % (%) is inactive.',
        v_line.product_name, v_line.sku;
    END IF;

    IF v_line.authoritative_price IS NULL OR v_line.authoritative_price < 0 THEN
      RAISE EXCEPTION 'Invalid price for variant %.', v_line.variant_id;
    END IF;

    v_available := v_line.quantity_on_hand - v_line.quantity_reserved;

    IF v_available < v_line.quantity THEN
      RAISE EXCEPTION 'Insufficient available stock for % (%). Available: %, requested: %.',
        v_line.product_name, v_line.sku, v_available, v_line.quantity;
    END IF;

    v_item_count := v_item_count + 1;
    v_subtotal := round(
      v_subtotal + (v_line.quantity * v_line.authoritative_price), 2
    );
  END LOOP;

  IF v_item_count <> v_expected_count THEN
    RAISE EXCEPTION 'One or more POS variants or inventory records were not found.';
  END IF;

  IF v_discount > v_subtotal THEN
    RAISE EXCEPTION 'Discount amount cannot exceed subtotal.';
  END IF;

  v_taxable_amount := round(v_subtotal - v_discount, 2);
  v_tax_amount := public.calculate_configured_tax(v_taxable_amount);

  SELECT
    COALESCE((s.value ->> 'enabled')::boolean, false),
    COALESCE(s.value ->> 'mode', 'exclusive')
  INTO v_tax_enabled, v_tax_mode
  FROM public.site_settings AS s
  WHERE s.key = 'tax_config'
  LIMIT 1;

  v_tax_enabled := COALESCE(v_tax_enabled, false);
  v_tax_mode := COALESCE(v_tax_mode, 'exclusive');

  IF v_tax_mode NOT IN ('inclusive', 'exclusive') THEN
    RAISE EXCEPTION 'Invalid tax calculation mode.';
  END IF;

  IF v_tax_enabled AND v_tax_mode = 'inclusive' THEN
    v_total_amount := v_taxable_amount;
  ELSE
    v_total_amount := round(v_taxable_amount + v_tax_amount, 2);
  END IF;

  -- Validate all payment rows before recording them.
  FOR v_pay IN
    SELECT
      (elem ->> 'payment_method')::public.payment_method AS payment_method,
      round((elem ->> 'amount')::numeric, 2) AS amount,
      NULLIF(btrim(elem ->> 'provider_reference'), '') AS provider_reference
    FROM jsonb_array_elements(p_payments) AS elem
  LOOP
    IF v_pay.amount IS NULL OR v_pay.amount <= 0 THEN
      RAISE EXCEPTION 'Each payment amount must be greater than zero.';
    END IF;

    IF v_pay.payment_method::text <> 'cash'
       AND v_pay.provider_reference IS NULL THEN
      RAISE EXCEPTION 'A provider or terminal reference is required for non-cash POS payments.';
    END IF;

    v_total_paid := round(v_total_paid + v_pay.amount, 2);

    IF v_pay.payment_method::text = 'cash' THEN
      v_cash_paid := round(v_cash_paid + v_pay.amount, 2);
    END IF;
  END LOOP;

  IF v_total_paid <> v_total_amount THEN
    RAISE EXCEPTION 'Total payments (PHP %) must equal the computed order total (PHP %).',
      v_total_paid, v_total_amount;
  END IF;

  IF v_cash_paid > 0 THEN
    IF v_cash_tendered < v_cash_paid THEN
      RAISE EXCEPTION 'Cash tendered cannot be less than the cash payment portion.';
    END IF;

    v_change_due := round(v_cash_tendered - v_cash_paid, 2);
  ELSE
    v_cash_tendered := 0.00;
    v_change_due := 0.00;
  END IF;

  v_order_number := public.next_document_number(
    'ORD', 'public.seq_order_number'
  );
  v_tx_number := public.next_document_number(
    'POS', 'public.seq_pos_tx_number'
  );
  v_receipt_number := public.next_document_number(
    'RCP', 'public.seq_receipt_number'
  );

  INSERT INTO public.sales_orders (
    order_number,
    channel,
    customer_id,
    status,
    payment_status,
    currency,
    subtotal_amount,
    discount_amount,
    tax_amount,
    shipping_amount,
    total_amount,
    notes,
    handled_by,
    completed_at
  )
  VALUES (
    v_order_number,
    'pos',
    p_customer_id,
    'completed',
    'paid',
    'PHP',
    v_subtotal,
    v_discount,
    v_tax_amount,
    0.00,
    v_total_amount,
    p_notes,
    v_uid,
    now()
  )
  RETURNING id INTO v_order_id;

  INSERT INTO public.pos_transactions (
    transaction_number,
    order_id,
    cashier_id,
    register_id,
    currency,
    cash_tendered,
    change_due,
    status
  )
  VALUES (
    v_tx_number,
    v_order_id,
    v_uid,
    COALESCE(NULLIF(btrim(p_register_id), ''), 'MAIN-POS'),
    'PHP',
    v_cash_tendered,
    v_change_due,
    'completed'
  )
  RETURNING id INTO v_pos_tx_id;

  FOR v_line IN
    WITH requested AS (
      SELECT
        (elem ->> 'variant_id')::uuid AS variant_id,
        sum((elem ->> 'quantity')::integer)::integer AS quantity
      FROM jsonb_array_elements(p_items) AS elem
      GROUP BY (elem ->> 'variant_id')::uuid
    )
    SELECT
      r.variant_id,
      r.quantity,
      pv.price AS authoritative_price,
      pv.sku,
      pv.variant_name,
      pr.name AS product_name,
      ii.quantity_on_hand,
      ii.quantity_reserved
    FROM requested AS r
    JOIN public.product_variants AS pv ON pv.id = r.variant_id
    JOIN public.products AS pr ON pr.id = pv.product_id
    JOIN public.inventory_items AS ii ON ii.variant_id = r.variant_id
    ORDER BY r.variant_id
  LOOP
    v_processed_count := v_processed_count + 1;

    INSERT INTO public.sales_order_items (
      order_id,
      variant_id,
      product_name_snapshot,
      variant_name_snapshot,
      sku_snapshot,
      quantity,
      unit_price,
      discount_amount
    )
    VALUES (
      v_order_id,
      v_line.variant_id,
      v_line.product_name,
      v_line.variant_name,
      v_line.sku,
      v_line.quantity,
      v_line.authoritative_price,
      0.00
    );

    v_new_on_hand := v_line.quantity_on_hand - v_line.quantity;

    UPDATE public.inventory_items
    SET quantity_on_hand = v_new_on_hand
    WHERE variant_id = v_line.variant_id;

    INSERT INTO public.stock_movements (
      variant_id,
      movement_type,
      quantity_delta,
      balance_after,
      reference_type,
      reference_id,
      reason,
      performed_by
    )
    VALUES (
      v_line.variant_id,
      'pos_sale',
      -v_line.quantity,
      v_new_on_hand - v_line.quantity_reserved,
      'pos_transaction',
      v_pos_tx_id,
      'POS sale ' || v_tx_number,
      v_uid
    );

    v_receipt_items := v_receipt_items || jsonb_build_array(
      jsonb_build_object(
        'sku', v_line.sku,
        'product_name', v_line.product_name,
        'variant_name', v_line.variant_name,
        'quantity', v_line.quantity,
        'unit_price', v_line.authoritative_price,
        'line_total', round(v_line.quantity * v_line.authoritative_price, 2)
      )
    );
  END LOOP;

  IF v_processed_count <> v_expected_count THEN
    RAISE EXCEPTION 'A POS item could not be processed. Transaction cancelled.';
  END IF;

  FOR v_pay IN
    SELECT
      (elem ->> 'payment_method')::public.payment_method AS payment_method,
      round((elem ->> 'amount')::numeric, 2) AS amount,
      NULLIF(btrim(elem ->> 'provider_reference'), '') AS provider_reference
    FROM jsonb_array_elements(p_payments) AS elem
  LOOP
    INSERT INTO public.payments (
      order_id,
      pos_transaction_id,
      payment_method,
      currency,
      amount,
      status,
      provider_reference,
      paid_at,
      recorded_by
    )
    VALUES (
      v_order_id,
      v_pos_tx_id,
      v_pay.payment_method,
      'PHP',
      v_pay.amount,
      'captured',
      v_pay.provider_reference,
      now(),
      v_uid
    );
  END LOOP;

  SELECT COALESCE(s.value ->> 'name', v_business_name)
  INTO v_business_name
  FROM public.site_settings AS s
  WHERE s.key = 'brand_identity'
  LIMIT 1;

  v_receipt_snapshot := jsonb_build_object(
    'business_name', COALESCE(v_business_name, 'GLOWELLE BEAUTY & CARE'),
    'receipt_number', v_receipt_number,
    'order_number', v_order_number,
    'transaction_number', v_tx_number,
    'currency', 'PHP',
    'subtotal_amount', v_subtotal,
    'discount_amount', v_discount,
    'tax_amount', v_tax_amount,
    'total_amount', v_total_amount,
    'cash_tendered', v_cash_tendered,
    'change_due', v_change_due,
    'items', v_receipt_items,
    'issued_at', now()
  );

  INSERT INTO public.receipts (
    receipt_number,
    order_id,
    pos_transaction_id,
    customer_id,
    issued_by,
    currency,
    total_amount,
    receipt_snapshot
  )
  VALUES (
    v_receipt_number,
    v_order_id,
    v_pos_tx_id,
    p_customer_id,
    v_uid,
    'PHP',
    v_total_amount,
    v_receipt_snapshot
  )
  RETURNING id INTO v_receipt_id;

  PERFORM public.write_audit_log(
    'pos.sale_completed',
    'pos_transaction',
    v_pos_tx_id,
    NULL,
    jsonb_build_object(
      'transaction_number', v_tx_number,
      'order_number', v_order_number,
      'receipt_number', v_receipt_number,
      'currency', 'PHP',
      'total_amount', v_total_amount
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'pos_transaction_id', v_pos_tx_id,
    'transaction_number', v_tx_number,
    'receipt_id', v_receipt_id,
    'receipt_number', v_receipt_number,
    'currency', 'PHP',
    'total_amount', v_total_amount,
    'change_due', v_change_due
  );
END;
$$;


-- =========================================================
-- 5. RECEIVE SUPPLIER DELIVERY AGAINST PURCHASE ORDER
-- Prevents over-receiving and updates stock/cost atomically.
-- =========================================================

CREATE OR REPLACE FUNCTION public.receive_supplier_delivery(
  p_purchase_order_id uuid,
  p_items jsonb,
  p_supplier_invoice_number text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_po record;
  v_delivery_id uuid;
  v_delivery_number text;
  v_item record;
  v_po_item record;
  v_inv record;
  v_new_on_hand integer;
  v_new_avg_cost numeric(12, 2);
  v_unit_cost numeric(12, 2);
  v_remaining_open integer;
  v_new_po_status public.purchase_order_status;
BEGIN
  IF v_uid IS NULL OR (
    NOT public.has_permission('suppliers.manage')
    AND NOT public.has_permission('inventory.adjust')
  ) THEN
    RAISE EXCEPTION 'Permission denied: suppliers.manage or inventory.adjust is required.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one delivery item is required.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS elem
    WHERE elem ->> 'purchase_order_item_id' IS NULL
       OR elem ->> 'quantity_received' IS NULL
       OR (elem ->> 'quantity_received') !~ '^[0-9]+$'
       OR (elem ->> 'quantity_received')::integer <= 0
  ) THEN
    RAISE EXCEPTION 'Each delivery item requires a valid PO item and positive whole-number quantity.';
  END IF;

  IF (
    SELECT count(*) <> count(DISTINCT (elem ->> 'purchase_order_item_id')::uuid)
    FROM jsonb_array_elements(p_items) AS elem
  ) THEN
    RAISE EXCEPTION 'Duplicate purchase_order_item_id entries are not allowed.';
  END IF;

  SELECT *
  INTO v_po
  FROM public.purchase_orders
  WHERE id = p_purchase_order_id
  FOR UPDATE;

  IF v_po.id IS NULL THEN
    RAISE EXCEPTION 'Purchase order not found.';
  END IF;

  IF v_po.status NOT IN ('submitted', 'partially_received') THEN
    RAISE EXCEPTION 'Purchase order % cannot receive deliveries in status %.',
      v_po.po_number, v_po.status;
  END IF;

  v_delivery_number := public.next_document_number(
    'DEL', 'public.seq_delivery_number'
  );

  INSERT INTO public.supplier_deliveries (
    delivery_number,
    purchase_order_id,
    supplier_id,
    status,
    supplier_invoice_number,
    received_by,
    notes
  )
  VALUES (
    v_delivery_number,
    v_po.id,
    v_po.supplier_id,
    'received',
    NULLIF(btrim(p_supplier_invoice_number), ''),
    v_uid,
    p_notes
  )
  RETURNING id INTO v_delivery_id;

  FOR v_item IN
    SELECT
      (elem ->> 'purchase_order_item_id')::uuid AS po_item_id,
      (elem ->> 'quantity_received')::integer AS qty,
      (elem ->> 'unit_cost')::numeric AS override_cost,
      NULLIF(btrim(elem ->> 'batch_number'), '') AS batch_number,
      NULLIF(btrim(elem ->> 'expiry_date'), '')::date AS expiry_date
    FROM jsonb_array_elements(p_items) AS elem
    ORDER BY (elem ->> 'purchase_order_item_id')::uuid
  LOOP
    SELECT *
    INTO v_po_item
    FROM public.purchase_order_items
    WHERE id = v_item.po_item_id
      AND purchase_order_id = v_po.id
    FOR UPDATE;

    IF v_po_item.id IS NULL THEN
      RAISE EXCEPTION 'Purchase order item % does not belong to PO %.',
        v_item.po_item_id, v_po.po_number;
    END IF;

    IF (v_po_item.quantity_received + v_item.qty) > v_po_item.quantity_ordered THEN
      RAISE EXCEPTION 'Received quantity exceeds ordered quantity for PO item %.',
        v_po_item.id;
    END IF;

    v_unit_cost := round(
      COALESCE(v_item.override_cost, v_po_item.unit_cost), 2
    );

    IF v_unit_cost < 0 THEN
      RAISE EXCEPTION 'Unit cost cannot be negative.';
    END IF;

    SELECT *
    INTO v_inv
    FROM public.inventory_items
    WHERE variant_id = v_po_item.variant_id
    FOR UPDATE;

    IF v_inv.variant_id IS NULL THEN
      RAISE EXCEPTION 'Inventory record not found for variant %.',
        v_po_item.variant_id;
    END IF;

    v_new_on_hand := v_inv.quantity_on_hand + v_item.qty;

    IF v_new_on_hand > 0 THEN
      v_new_avg_cost := round(
        (
          (v_inv.quantity_on_hand * v_inv.average_cost) +
          (v_item.qty * v_unit_cost)
        ) / v_new_on_hand,
        2
      );
    ELSE
      v_new_avg_cost := v_unit_cost;
    END IF;

    INSERT INTO public.supplier_delivery_items (
      delivery_id,
      purchase_order_item_id,
      variant_id,
      quantity_received,
      unit_cost,
      batch_number,
      expiry_date
    )
    VALUES (
      v_delivery_id,
      v_po_item.id,
      v_po_item.variant_id,
      v_item.qty,
      v_unit_cost,
      v_item.batch_number,
      v_item.expiry_date
    );

    UPDATE public.purchase_order_items
    SET quantity_received = quantity_received + v_item.qty
    WHERE id = v_po_item.id;

    UPDATE public.inventory_items
    SET
      quantity_on_hand = v_new_on_hand,
      average_cost = v_new_avg_cost
    WHERE variant_id = v_po_item.variant_id;

    INSERT INTO public.stock_movements (
      variant_id,
      movement_type,
      quantity_delta,
      balance_after,
      unit_cost,
      reference_type,
      reference_id,
      reason,
      performed_by
    )
    VALUES (
      v_po_item.variant_id,
      'purchase_delivery',
      v_item.qty,
      v_new_on_hand - v_inv.quantity_reserved,
      v_unit_cost,
      'supplier_delivery',
      v_delivery_id,
      'Delivery ' || v_delivery_number || ' for PO ' || v_po.po_number,
      v_uid
    );
  END LOOP;

  SELECT count(*)
  INTO v_remaining_open
  FROM public.purchase_order_items
  WHERE purchase_order_id = v_po.id
    AND quantity_received < quantity_ordered;

  v_new_po_status := CASE
    WHEN v_remaining_open = 0
      THEN 'received'::public.purchase_order_status
    ELSE 'partially_received'::public.purchase_order_status
  END;

  UPDATE public.purchase_orders
  SET status = v_new_po_status
  WHERE id = v_po.id;

  PERFORM public.write_audit_log(
    'procurement.delivery_received',
    'supplier_delivery',
    v_delivery_id,
    NULL,
    jsonb_build_object(
      'delivery_number', v_delivery_number,
      'po_number', v_po.po_number,
      'po_status', v_new_po_status
    )
  );

  RETURN jsonb_build_object(
    'delivery_id', v_delivery_id,
    'delivery_number', v_delivery_number,
    'purchase_order_id', v_po.id,
    'po_status', v_new_po_status
  );
END;
$$;


-- =========================================================
-- 6. MANUAL INVENTORY ADJUSTMENT / DAMAGE / RETURN RESTOCK
-- balance_after always means available stock:
-- quantity_on_hand minus quantity_reserved.
-- =========================================================

CREATE OR REPLACE FUNCTION public.adjust_inventory_stock(
  p_variant_id uuid,
  p_movement_type public.stock_movement_type,
  p_quantity_delta integer,
  p_reason text,
  p_is_physical_count boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_inv record;
  v_new_on_hand integer;
  v_movement_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.has_permission('inventory.adjust') THEN
    RAISE EXCEPTION 'Permission denied: inventory.adjust permission is required.';
  END IF;

  IF p_movement_type NOT IN (
    'manual_adjustment',
    'damage_loss',
    'return_restock'
  ) THEN
    RAISE EXCEPTION 'Invalid movement_type for manual adjustment.';
  END IF;

  IF p_quantity_delta IS NULL OR p_quantity_delta = 0 THEN
    RAISE EXCEPTION 'quantity_delta must be a non-zero integer.';
  END IF;

  IF p_movement_type = 'damage_loss' AND p_quantity_delta > 0 THEN
    RAISE EXCEPTION 'damage_loss adjustments must have a negative quantity_delta.';
  END IF;

  IF p_movement_type = 'return_restock' AND p_quantity_delta < 0 THEN
    RAISE EXCEPTION 'return_restock adjustments must have a positive quantity_delta.';
  END IF;

  IF char_length(btrim(COALESCE(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'A reason is required for inventory adjustments.';
  END IF;

  SELECT *
  INTO v_inv
  FROM public.inventory_items
  WHERE variant_id = p_variant_id
  FOR UPDATE;

  IF v_inv.variant_id IS NULL THEN
    RAISE EXCEPTION 'Inventory record not found for variant %.', p_variant_id;
  END IF;

  v_new_on_hand := v_inv.quantity_on_hand + p_quantity_delta;

  IF v_new_on_hand < 0 THEN
    RAISE EXCEPTION 'Adjustment would result in negative stock on hand.';
  END IF;

  IF v_new_on_hand < v_inv.quantity_reserved THEN
    RAISE EXCEPTION 'On-hand stock cannot fall below reserved quantity.';
  END IF;

  UPDATE public.inventory_items
  SET
    quantity_on_hand = v_new_on_hand,
    last_counted_at = CASE
      WHEN p_is_physical_count THEN now()
      ELSE last_counted_at
    END
  WHERE id = v_inv.id;

  INSERT INTO public.stock_movements (
    variant_id,
    movement_type,
    quantity_delta,
    balance_after,
    unit_cost,
    reference_type,
    reference_id,
    reason,
    performed_by
  )
  VALUES (
    p_variant_id,
    p_movement_type,
    p_quantity_delta,
    v_new_on_hand - v_inv.quantity_reserved,
    v_inv.average_cost,
    'inventory_item',
    v_inv.id,
    btrim(p_reason),
    v_uid
  )
  RETURNING id INTO v_movement_id;

  PERFORM public.write_audit_log(
    'inventory.adjusted',
    'inventory_item',
    v_inv.id,
    jsonb_build_object(
      'quantity_on_hand', v_inv.quantity_on_hand
    ),
    jsonb_build_object(
      'quantity_on_hand', v_new_on_hand,
      'movement_type', p_movement_type,
      'quantity_delta', p_quantity_delta,
      'reason', btrim(p_reason),
      'physical_count_recorded', p_is_physical_count
    )
  );

  RETURN jsonb_build_object(
    'movement_id', v_movement_id,
    'variant_id', p_variant_id,
    'previous_on_hand', v_inv.quantity_on_hand,
    'new_on_hand', v_new_on_hand
  );
END;
$$;


-- =========================================================
-- 7. CONFIRM ONLINE ORDER PAYMENT
-- This is manual staff confirmation, not gateway verification.
-- A non-cash payment requires a provider/reference number.
-- =========================================================

CREATE OR REPLACE FUNCTION public.confirm_online_order_payment(
  p_order_id uuid,
  p_payment_method public.payment_method,
  p_provider_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order record;
  v_line record;
  v_new_on_hand integer;
  v_new_reserved integer;
  v_receipt_id uuid;
  v_receipt_number text;
  v_receipt_items jsonb := '[]'::jsonb;
  v_expected_count integer := 0;
  v_processed_count integer := 0;
  v_business_name text := 'GLOWELLE BEAUTY & CARE';
BEGIN
  IF v_uid IS NULL OR NOT public.has_permission('orders.manage') THEN
    RAISE EXCEPTION 'Permission denied: orders.manage permission is required.';
  END IF;

  IF p_payment_method::text <> 'cash'
     AND NULLIF(btrim(p_provider_reference), '') IS NULL THEN
    RAISE EXCEPTION 'A provider or transaction reference is required for non-cash payment confirmation.';
  END IF;

  SELECT *
  INTO v_order
  FROM public.sales_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'Sales order not found.';
  END IF;

  IF v_order.channel <> 'online' THEN
    RAISE EXCEPTION 'Only online orders can be confirmed here.';
  END IF;

  IF v_order.payment_status = 'paid'
     OR v_order.status <> 'pending_payment' THEN
    RAISE EXCEPTION 'Order % cannot be paid in status % / %.',
      v_order.order_number, v_order.status, v_order.payment_status;
  END IF;

  SELECT count(*)
  INTO v_expected_count
  FROM public.sales_order_items
  WHERE order_id = v_order.id;

  IF v_expected_count = 0 THEN
    RAISE EXCEPTION 'The order has no items.';
  END IF;

  FOR v_line IN
    SELECT
      soi.variant_id,
      soi.quantity,
      soi.sku_snapshot,
      soi.product_name_snapshot,
      soi.variant_name_snapshot,
      soi.unit_price,
      soi.line_total,
      ii.quantity_on_hand,
      ii.quantity_reserved
    FROM public.sales_order_items AS soi
    JOIN public.inventory_items AS ii ON ii.variant_id = soi.variant_id
    WHERE soi.order_id = v_order.id
    ORDER BY soi.variant_id
    FOR UPDATE OF ii
  LOOP
    v_processed_count := v_processed_count + 1;

    IF v_line.quantity_on_hand < v_line.quantity
       OR v_line.quantity_reserved < v_line.quantity THEN
      RAISE EXCEPTION 'Inventory reservation mismatch for SKU %.',
        v_line.sku_snapshot;
    END IF;

    v_new_on_hand := v_line.quantity_on_hand - v_line.quantity;
    v_new_reserved := v_line.quantity_reserved - v_line.quantity;

    UPDATE public.inventory_items
    SET
      quantity_on_hand = v_new_on_hand,
      quantity_reserved = v_new_reserved
    WHERE variant_id = v_line.variant_id;

    INSERT INTO public.stock_movements (
      variant_id,
      movement_type,
      quantity_delta,
      balance_after,
      reference_type,
      reference_id,
      reason,
      performed_by
    )
    VALUES (
      v_line.variant_id,
      'sale',
      -v_line.quantity,
      v_new_on_hand - v_new_reserved,
      'sales_order',
      v_order.id,
      'Online order payment confirmed ' || v_order.order_number,
      v_uid
    );

    v_receipt_items := v_receipt_items || jsonb_build_array(
      jsonb_build_object(
        'sku', v_line.sku_snapshot,
        'product_name', v_line.product_name_snapshot,
        'variant_name', v_line.variant_name_snapshot,
        'quantity', v_line.quantity,
        'unit_price', v_line.unit_price,
        'line_total', v_line.line_total
      )
    );
  END LOOP;

  IF v_processed_count <> v_expected_count THEN
    RAISE EXCEPTION 'One or more order items have missing inventory records.';
  END IF;

  INSERT INTO public.payments (
    order_id,
    payment_method,
    currency,
    amount,
    status,
    provider_reference,
    paid_at,
    recorded_by
  )
  VALUES (
    v_order.id,
    p_payment_method,
    'PHP',
    v_order.total_amount,
    'captured',
    NULLIF(btrim(p_provider_reference), ''),
    now(),
    v_uid
  );

  UPDATE public.sales_orders
  SET
    status = 'paid',
    payment_status = 'paid',
    handled_by = v_uid
  WHERE id = v_order.id;

  v_receipt_number := public.next_document_number(
    'RCP', 'public.seq_receipt_number'
  );

  SELECT COALESCE(s.value ->> 'name', v_business_name)
  INTO v_business_name
  FROM public.site_settings AS s
  WHERE s.key = 'brand_identity'
  LIMIT 1;

  INSERT INTO public.receipts (
    receipt_number,
    order_id,
    customer_id,
    issued_by,
    currency,
    total_amount,
    receipt_snapshot
  )
  VALUES (
    v_receipt_number,
    v_order.id,
    v_order.customer_id,
    v_uid,
    'PHP',
    v_order.total_amount,
    jsonb_build_object(
      'business_name', COALESCE(v_business_name, 'GLOWELLE BEAUTY & CARE'),
      'receipt_number', v_receipt_number,
      'order_number', v_order.order_number,
      'currency', 'PHP',
      'subtotal_amount', v_order.subtotal_amount,
      'discount_amount', v_order.discount_amount,
      'tax_amount', v_order.tax_amount,
      'shipping_amount', v_order.shipping_amount,
      'total_amount', v_order.total_amount,
      'items', v_receipt_items,
      'issued_at', now()
    )
  )
  RETURNING id INTO v_receipt_id;

  PERFORM public.write_audit_log(
    'order.payment_confirmed',
    'sales_order',
    v_order.id,
    jsonb_build_object(
      'status', v_order.status,
      'payment_status', v_order.payment_status
    ),
    jsonb_build_object(
      'status', 'paid',
      'payment_status', 'paid',
      'receipt_number', v_receipt_number
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'receipt_id', v_receipt_id,
    'receipt_number', v_receipt_number,
    'currency', 'PHP',
    'total_amount', v_order.total_amount
  );
END;
$$;


-- =========================================================
-- 8. CANCEL UNPAID ONLINE ORDER AND RELEASE RESERVED STOCK
-- =========================================================

CREATE OR REPLACE FUNCTION public.cancel_unpaid_online_order(
  p_order_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_customer_id uuid := public.current_customer_id();
  v_order record;
  v_line record;
  v_new_reserved integer;
  v_expected_count integer := 0;
  v_processed_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT *
  INTO v_order
  FROM public.sales_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'Sales order not found.';
  END IF;

  IF v_order.customer_id IS DISTINCT FROM v_customer_id
     AND NOT public.has_permission('orders.manage') THEN
    RAISE EXCEPTION 'Permission denied to cancel this order.';
  END IF;

  IF v_order.channel <> 'online'
     OR v_order.status <> 'pending_payment'
     OR v_order.payment_status <> 'unpaid' THEN
    RAISE EXCEPTION 'Only unpaid pending online orders can be cancelled.';
  END IF;

  SELECT count(*)
  INTO v_expected_count
  FROM public.sales_order_items
  WHERE order_id = v_order.id;

  IF v_expected_count = 0 THEN
    RAISE EXCEPTION 'The order has no items to release.';
  END IF;

  FOR v_line IN
    SELECT
      soi.variant_id,
      soi.quantity,
      ii.quantity_on_hand,
      ii.quantity_reserved
    FROM public.sales_order_items AS soi
    JOIN public.inventory_items AS ii ON ii.variant_id = soi.variant_id
    WHERE soi.order_id = v_order.id
    ORDER BY soi.variant_id
    FOR UPDATE OF ii
  LOOP
    v_processed_count := v_processed_count + 1;

    IF v_line.quantity_reserved < v_line.quantity THEN
      RAISE EXCEPTION 'Reservation mismatch for variant %.',
        v_line.variant_id;
    END IF;

    v_new_reserved := v_line.quantity_reserved - v_line.quantity;

    UPDATE public.inventory_items
    SET quantity_reserved = v_new_reserved
    WHERE variant_id = v_line.variant_id;

    INSERT INTO public.stock_movements (
      variant_id,
      movement_type,
      quantity_delta,
      balance_after,
      reference_type,
      reference_id,
      reason,
      performed_by
    )
    VALUES (
      v_line.variant_id,
      'reservation_release',
      v_line.quantity,
      v_line.quantity_on_hand - v_new_reserved,
      'sales_order',
      v_order.id,
      COALESCE(
        NULLIF(btrim(p_reason), ''),
        'Cancelled unpaid order ' || v_order.order_number
      ),
      v_uid
    );
  END LOOP;

  IF v_processed_count <> v_expected_count THEN
    RAISE EXCEPTION 'One or more order items have missing inventory records.';
  END IF;

  UPDATE public.sales_orders
  SET
    status = 'cancelled',
    payment_status = 'voided'
  WHERE id = v_order.id;

  PERFORM public.write_audit_log(
    'order.cancelled',
    'sales_order',
    v_order.id,
    jsonb_build_object(
      'status', v_order.status,
      'payment_status', v_order.payment_status
    ),
    jsonb_build_object(
      'status', 'cancelled',
      'payment_status', 'voided',
      'reason', p_reason
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', 'cancelled'
  );
END;
$$;


-- =========================================================
-- 9. ADVANCE PAID ONLINE ORDER FULFILLMENT STATUS
-- =========================================================

CREATE OR REPLACE FUNCTION public.update_online_order_status(
  p_order_id uuid,
  p_new_status public.order_status
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order record;
BEGIN
  IF v_uid IS NULL OR NOT public.has_permission('orders.manage') THEN
    RAISE EXCEPTION 'Permission denied: orders.manage permission is required.';
  END IF;

  IF p_new_status NOT IN ('processing', 'shipped', 'completed') THEN
    RAISE EXCEPTION 'Use payment/cancellation functions for this status.';
  END IF;

  SELECT *
  INTO v_order
  FROM public.sales_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'Sales order not found.';
  END IF;

  IF v_order.channel <> 'online' OR v_order.payment_status <> 'paid' THEN
    RAISE EXCEPTION 'Only paid online orders can advance fulfillment status.';
  END IF;

  IF NOT (
    (v_order.status = 'paid' AND p_new_status = 'processing')
    OR (v_order.status = 'processing' AND p_new_status = 'shipped')
    OR (v_order.status IN ('processing', 'shipped') AND p_new_status = 'completed')
  ) THEN
    RAISE EXCEPTION 'Invalid fulfillment transition from % to %.',
      v_order.status, p_new_status;
  END IF;

  UPDATE public.sales_orders
  SET
    status = p_new_status,
    handled_by = v_uid,
    completed_at = CASE
      WHEN p_new_status = 'completed' THEN now()
      ELSE completed_at
    END
  WHERE id = v_order.id;

  PERFORM public.write_audit_log(
    'order.fulfillment_updated',
    'sales_order',
    v_order.id,
    jsonb_build_object('status', v_order.status),
    jsonb_build_object('status', p_new_status)
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', p_new_status
  );
END;
$$;


-- =========================================================
-- 10. FUNCTION EXECUTION PRIVILEGES
-- Authenticated users may call business RPCs.
-- Each RPC checks the user's role/permissions internally.
-- Internal helper functions are not directly callable.
-- =========================================================

REVOKE ALL ON FUNCTION
  public.next_document_number(text, regclass)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
  public.calculate_configured_tax(numeric)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
  public.checkout_cart(uuid, uuid, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.checkout_cart(uuid, uuid, text)
TO authenticated;

REVOKE ALL ON FUNCTION
  public.create_pos_sale(jsonb, jsonb, uuid, text, numeric, numeric, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.create_pos_sale(jsonb, jsonb, uuid, text, numeric, numeric, text)
TO authenticated;

REVOKE ALL ON FUNCTION
  public.receive_supplier_delivery(uuid, jsonb, text, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.receive_supplier_delivery(uuid, jsonb, text, text)
TO authenticated;

REVOKE ALL ON FUNCTION
  public.adjust_inventory_stock(uuid, public.stock_movement_type, integer, text, boolean)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.adjust_inventory_stock(uuid, public.stock_movement_type, integer, text, boolean)
TO authenticated;

REVOKE ALL ON FUNCTION
  public.confirm_online_order_payment(uuid, public.payment_method, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.confirm_online_order_payment(uuid, public.payment_method, text)
TO authenticated;

REVOKE ALL ON FUNCTION
  public.cancel_unpaid_online_order(uuid, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.cancel_unpaid_online_order(uuid, text)
TO authenticated;

REVOKE ALL ON FUNCTION
  public.update_online_order_status(uuid, public.order_status)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.update_online_order_status(uuid, public.order_status)
TO authenticated;

-- END OF MIGRATION 0007
