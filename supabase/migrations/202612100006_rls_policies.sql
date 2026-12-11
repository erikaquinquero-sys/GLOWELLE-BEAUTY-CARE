
-- Migration 0006: Row Level Security (RLS) Policies
-- Admin, Staff, Customer & Storage
-- Security-first access control

-- =========================================================
-- 1. ENABLE ROW LEVEL SECURITY ON ALL PUBLIC TABLES
-- =========================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_permissions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_delivery_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;


-- =========================================================
-- 2. PROFILES
-- Users can view their own profile.
-- Authorized staff can view customer profiles.
-- Only admins can change privileged profile fields.
-- Migration 0001 provides the privilege protection trigger.
-- =========================================================

CREATE POLICY profiles_select_own_or_authorized
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_admin()
    OR (
      role = 'customer'
      AND public.has_permission('customers.view')
    )
  );

CREATE POLICY profiles_update_own_or_admin
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_admin()
  )
  WITH CHECK (
    id = auth.uid()
    OR public.is_admin()
  );


-- =========================================================
-- 3. STAFF ACCOUNTS AND PERMISSIONS
-- Staff can view their own account.
-- Staff permission assignments are ADMIN-ONLY.
-- =========================================================

CREATE POLICY staff_accounts_select
  ON public.staff_accounts
  FOR SELECT
  TO authenticated
  USING (
    profile_id = auth.uid()
    OR public.is_admin()
    OR public.has_permission('staff.manage')
  );

CREATE POLICY staff_accounts_manage
  ON public.staff_accounts
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('staff.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('staff.manage')
  );

CREATE POLICY permissions_select_staff_admin
  ON public.permissions
  FOR SELECT
  TO authenticated
  USING (
    public.is_staff_or_admin()
  );

CREATE POLICY permissions_manage_admin
  ON public.permissions
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY staff_permissions_select
  ON public.staff_permissions
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('staff.manage')
    OR EXISTS (
      SELECT 1
      FROM public.staff_accounts AS sa
      WHERE sa.id = staff_permissions.staff_account_id
        AND sa.profile_id = auth.uid()
    )
  );

-- Only administrators can assign or revoke permissions.
CREATE POLICY staff_permissions_manage_admin
  ON public.staff_permissions
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- =========================================================
-- 4. PRODUCT CATALOG
-- Public users can only view active catalog information.
-- Authorized administrators and catalog staff can manage it.
-- =========================================================

-- Categories: public access.

CREATE POLICY categories_public_select
  ON public.categories
  FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY categories_authenticated_select
  ON public.categories
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR public.is_admin()
    OR public.has_permission('catalog.manage')
  );

CREATE POLICY categories_manage
  ON public.categories
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  );


-- Brands: public access.

CREATE POLICY brands_public_select
  ON public.brands
  FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY brands_authenticated_select
  ON public.brands
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR public.is_admin()
    OR public.has_permission('catalog.manage')
  );

CREATE POLICY brands_manage
  ON public.brands
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  );


-- Products: public users only see active products.

CREATE POLICY products_public_select
  ON public.products
  FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY products_authenticated_select
  ON public.products
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR public.is_admin()
    OR public.has_permission('catalog.manage')
    OR public.has_permission('pos.operate')
  );

CREATE POLICY products_manage
  ON public.products
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  );


-- Product variants: active variants of active products are public.

CREATE POLICY product_variants_public_select
  ON public.product_variants
  FOR SELECT
  TO anon
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.products AS p
      WHERE p.id = product_variants.product_id
        AND p.is_active = true
    )
  );

CREATE POLICY product_variants_authenticated_select
  ON public.product_variants
  FOR SELECT
  TO authenticated
  USING (
    (
      is_active = true
      AND EXISTS (
        SELECT 1
        FROM public.products AS p
        WHERE p.id = product_variants.product_id
          AND p.is_active = true
      )
    )
    OR public.is_admin()
    OR public.has_permission('catalog.manage')
    OR public.has_permission('pos.operate')
  );

CREATE POLICY product_variants_manage
  ON public.product_variants
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  );


-- Product images: public only for active products.

CREATE POLICY product_images_public_select
  ON public.product_images
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.products AS p
      WHERE p.id = product_images.product_id
        AND p.is_active = true
    )
  );

CREATE POLICY product_images_authenticated_select
  ON public.product_images
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.products AS p
      WHERE p.id = product_images.product_id
        AND p.is_active = true
    )
    OR public.is_admin()
    OR public.has_permission('catalog.manage')
  );

CREATE POLICY product_images_manage
  ON public.product_images
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('catalog.manage')
  );


-- =========================================================
-- 5. INVENTORY AND STOCK MOVEMENTS
-- Direct inventory modifications are not allowed.
-- Changes must use secure atomic RPC functions.
-- =========================================================

CREATE POLICY inventory_items_select_staff
  ON public.inventory_items
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('inventory.adjust')
    OR public.has_permission('pos.operate')
    OR public.has_permission('orders.manage')
    OR public.has_permission('catalog.manage')
    OR public.has_permission('suppliers.manage')
  );

CREATE POLICY stock_movements_select_staff
  ON public.stock_movements
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('inventory.adjust')
    OR public.has_permission('reports.view')
  );

-- No direct INSERT, UPDATE, or DELETE policies are created.


-- =========================================================
-- 6. SUPPLIERS, PURCHASE ORDERS AND DELIVERIES
-- =========================================================

CREATE POLICY suppliers_select
  ON public.suppliers
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
    OR public.has_permission('inventory.adjust')
  );

CREATE POLICY suppliers_manage
  ON public.suppliers
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
  );


CREATE POLICY purchase_orders_select
  ON public.purchase_orders
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
    OR public.has_permission('inventory.adjust')
  );

CREATE POLICY purchase_orders_manage
  ON public.purchase_orders
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
  );


CREATE POLICY purchase_order_items_select
  ON public.purchase_order_items
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
    OR public.has_permission('inventory.adjust')
  );

CREATE POLICY purchase_order_items_manage
  ON public.purchase_order_items
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
  );


-- Supplier deliveries are created and changed only through RPCs.

CREATE POLICY supplier_deliveries_select
  ON public.supplier_deliveries
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
    OR public.has_permission('inventory.adjust')
  );

CREATE POLICY supplier_delivery_items_select
  ON public.supplier_delivery_items
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('suppliers.manage')
    OR public.has_permission('inventory.adjust')
  );


-- =========================================================
-- 7. CUSTOMERS AND CUSTOMER ADDRESSES
-- Customers access their own records.
-- customers.view is READ-ONLY.
-- customers.manage is required for staff management.
-- =========================================================

CREATE POLICY customers_select_isolated
  ON public.customers
  FOR SELECT
  TO authenticated
  USING (
    profile_id = auth.uid()
    OR public.is_admin()
    OR public.has_permission('customers.view')
    OR public.has_permission('customers.manage')
    OR public.has_permission('pos.operate')
  );

CREATE POLICY customers_insert_authorized
  ON public.customers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    profile_id = auth.uid()
    OR public.is_admin()
    OR public.has_permission('customers.manage')
    OR public.has_permission('pos.operate')
  );

CREATE POLICY customers_update_authorized
  ON public.customers
  FOR UPDATE
  TO authenticated
  USING (
    profile_id = auth.uid()
    OR public.is_admin()
    OR public.has_permission('customers.manage')
  )
  WITH CHECK (
    profile_id = auth.uid()
    OR public.is_admin()
    OR public.has_permission('customers.manage')
  );

CREATE POLICY customers_delete_admin
  ON public.customers
  FOR DELETE
  TO authenticated
  USING (public.is_admin());


-- Customer addresses.

CREATE POLICY customer_addresses_select_isolated
  ON public.customer_addresses
  FOR SELECT
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
    OR public.is_admin()
    OR public.has_permission('customers.view')
    OR public.has_permission('customers.manage')
    OR public.has_permission('orders.manage')
  );

CREATE POLICY customer_addresses_insert_authorized
  ON public.customer_addresses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    customer_id = public.current_customer_id()
    OR public.is_admin()
    OR public.has_permission('customers.manage')
  );

CREATE POLICY customer_addresses_update_authorized
  ON public.customer_addresses
  FOR UPDATE
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
    OR public.is_admin()
    OR public.has_permission('customers.manage')
  )
  WITH CHECK (
    customer_id = public.current_customer_id()
    OR public.is_admin()
    OR public.has_permission('customers.manage')
  );

CREATE POLICY customer_addresses_delete_authorized
  ON public.customer_addresses
  FOR DELETE
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
    OR public.is_admin()
    OR public.has_permission('customers.manage')
  );


-- =========================================================
-- 8. SHOPPING CARTS AND CART ITEMS
-- Strict customer isolation.
-- =========================================================

CREATE POLICY shopping_carts_select_own_or_staff
  ON public.shopping_carts
  FOR SELECT
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
    OR public.is_admin()
    OR public.has_permission('orders.manage')
  );

CREATE POLICY shopping_carts_insert_own
  ON public.shopping_carts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    customer_id = public.current_customer_id()
  );

CREATE POLICY shopping_carts_update_own
  ON public.shopping_carts
  FOR UPDATE
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
  )
  WITH CHECK (
    customer_id = public.current_customer_id()
  );

CREATE POLICY shopping_carts_delete_own_or_admin
  ON public.shopping_carts
  FOR DELETE
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
    OR public.is_admin()
  );


CREATE POLICY cart_items_select_own_or_staff
  ON public.cart_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.shopping_carts AS sc
      WHERE sc.id = cart_items.cart_id
        AND (
          sc.customer_id = public.current_customer_id()
          OR public.is_admin()
          OR public.has_permission('orders.manage')
        )
    )
  );

CREATE POLICY cart_items_insert_own
  ON public.cart_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.shopping_carts AS sc
      WHERE sc.id = cart_items.cart_id
        AND sc.customer_id = public.current_customer_id()
        AND sc.status = 'active'
    )
  );

CREATE POLICY cart_items_update_own
  ON public.cart_items
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.shopping_carts AS sc
      WHERE sc.id = cart_items.cart_id
        AND sc.customer_id = public.current_customer_id()
        AND sc.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.shopping_carts AS sc
      WHERE sc.id = cart_items.cart_id
        AND sc.customer_id = public.current_customer_id()
        AND sc.status = 'active'
    )
  );

CREATE POLICY cart_items_delete_own
  ON public.cart_items
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.shopping_carts AS sc
      WHERE sc.id = cart_items.cart_id
        AND (
          sc.customer_id = public.current_customer_id()
          OR public.is_admin()
        )
    )
  );


-- =========================================================
-- 9. ORDERS, POS, PAYMENTS AND RECEIPTS
-- Financial records are read-only through direct table access.
-- Creation and financial updates must use trusted atomic RPCs.
-- =========================================================

CREATE POLICY sales_orders_select_isolated
  ON public.sales_orders
  FOR SELECT
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
    OR public.is_admin()
    OR public.has_permission('orders.manage')
    OR public.has_permission('pos.operate')
    OR public.has_permission('reports.view')
  );


CREATE POLICY sales_order_items_select_isolated
  ON public.sales_order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.sales_orders AS so
      WHERE so.id = sales_order_items.order_id
        AND (
          so.customer_id = public.current_customer_id()
          OR public.is_admin()
          OR public.has_permission('orders.manage')
          OR public.has_permission('pos.operate')
          OR public.has_permission('reports.view')
        )
    )
  );


CREATE POLICY pos_transactions_select_staff
  ON public.pos_transactions
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('pos.operate')
    OR public.has_permission('reports.view')
  );


CREATE POLICY payments_select_isolated
  ON public.payments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.sales_orders AS so
      WHERE so.id = payments.order_id
        AND (
          so.customer_id = public.current_customer_id()
          OR public.is_admin()
          OR public.has_permission('orders.manage')
          OR public.has_permission('pos.operate')
          OR public.has_permission('reports.view')
        )
    )
  );


CREATE POLICY receipts_select_isolated
  ON public.receipts
  FOR SELECT
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
    OR public.is_admin()
    OR public.has_permission('orders.manage')
    OR public.has_permission('pos.operate')
    OR public.has_permission('reports.view')
  );

-- No direct INSERT, UPDATE, or DELETE policies are created
-- for financial records. Trusted RPCs handle these operations.


-- =========================================================
-- 10. WEBSITE CONTENT AND SITE SETTINGS
-- Public users see only public settings and published content.
-- Private settings and unpublished content remain restricted.
-- =========================================================

-- Site settings: public users.

CREATE POLICY site_settings_public_select
  ON public.site_settings
  FOR SELECT
  TO anon
  USING (is_public = true);

CREATE POLICY site_settings_authenticated_select
  ON public.site_settings
  FOR SELECT
  TO authenticated
  USING (
    is_public = true
    OR public.is_admin()
    OR public.has_permission('cms.manage')
  );

CREATE POLICY site_settings_manage_admin
  ON public.site_settings
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- Website contents: public users.

CREATE POLICY website_contents_public_select
  ON public.website_contents
  FOR SELECT
  TO anon
  USING (is_published = true);

CREATE POLICY website_contents_authenticated_select
  ON public.website_contents
  FOR SELECT
  TO authenticated
  USING (
    is_published = true
    OR public.is_admin()
    OR public.has_permission('cms.manage')
  );

CREATE POLICY website_contents_manage
  ON public.website_contents
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('cms.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_permission('cms.manage')
  );


-- =========================================================
-- 11. AUDIT LOGS
-- Only administrators or users with audit.view can read logs.
-- Writing is handled by the trusted audit RPC.
-- =========================================================

CREATE POLICY audit_logs_select
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('audit.view')
  );

-- No direct INSERT, UPDATE, or DELETE policies are created.


-- =========================================================
-- 12. STORAGE POLICIES
-- Buckets:
--   product-media       (public)
--   receipt-documents   (private)
-- =========================================================

-- Product images are publicly readable.

CREATE POLICY storage_product_media_public_read
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (
    bucket_id = 'product-media'
  );

-- Only administrators or authorized catalog/CMS staff
-- can upload, replace, or delete product media.

CREATE POLICY storage_product_media_manage
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'product-media'
    AND (
      public.is_admin()
      OR public.has_permission('catalog.manage')
      OR public.has_permission('cms.manage')
    )
  )
  WITH CHECK (
    bucket_id = 'product-media'
    AND (
      public.is_admin()
      OR public.has_permission('catalog.manage')
      OR public.has_permission('cms.manage')
    )
  );


-- Private receipt documents:
-- Customers can only read their own receipt PDF files.
-- Authorized staff can read receipt documents.

CREATE POLICY storage_receipt_documents_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'receipt-documents'
    AND (
      public.is_admin()
      OR public.has_permission('orders.manage')
      OR public.has_permission('pos.operate')
      OR public.has_permission('reports.view')
      OR EXISTS (
        SELECT 1
        FROM public.receipts AS r
        WHERE r.storage_bucket = 'receipt-documents'
          AND r.storage_path = storage.objects.name
          AND r.customer_id = public.current_customer_id()
      )
    )
  );


-- Only authorized staff can upload receipt documents.
-- Uploads must use the receipts/ folder.

CREATE POLICY storage_receipt_documents_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'receipt-documents'
    AND name LIKE 'receipts/%'
    AND (
      public.is_admin()
      OR public.has_permission('orders.manage')
      OR public.has_permission('pos.operate')
    )
  );

-- No direct UPDATE or DELETE policies for receipt documents.
-- Existing receipt documents cannot be replaced or deleted
-- through ordinary authenticated client access.

