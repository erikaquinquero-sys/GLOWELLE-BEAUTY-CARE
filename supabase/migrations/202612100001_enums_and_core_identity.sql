
-- Migration 0001: Enums, Core Identity, Staff Accounts & Permissions
-- Password storage and authentication are handled exclusively by Supabase Auth.

-- =========================================================
-- 1. CUSTOM ENUM TYPES
-- =========================================================

CREATE TYPE public.app_role AS ENUM ('admin', 'staff', 'customer');

CREATE TYPE public.staff_status AS ENUM ('active', 'suspended', 'terminated');

CREATE TYPE public.stock_movement_type AS ENUM (
  'purchase_delivery',
  'sale',
  'pos_sale',
  'return_restock',
  'manual_adjustment',
  'damage_loss',
  'reservation',
  'reservation_release'
);

CREATE TYPE public.purchase_order_status AS ENUM (
  'draft',
  'submitted',
  'partially_received',
  'received',
  'cancelled'
);

CREATE TYPE public.delivery_status AS ENUM (
  'pending_inspection',
  'received',
  'rejected'
);

CREATE TYPE public.cart_status AS ENUM ('active', 'converted', 'abandoned');

CREATE TYPE public.sales_channel AS ENUM ('online', 'pos');

CREATE TYPE public.order_status AS ENUM (
  'pending_payment',
  'paid',
  'processing',
  'shipped',
  'completed',
  'cancelled',
  'refunded'
);

CREATE TYPE public.payment_status AS ENUM (
  'unpaid',
  'partially_paid',
  'paid',
  'refunded',
  'voided'
);

CREATE TYPE public.pos_tx_status AS ENUM ('completed', 'voided', 'refunded');

CREATE TYPE public.payment_method AS ENUM (
  'cash',
  'card',
  'gcash',
  'maya',
  'bank_transfer',
  'online_gateway'
);

CREATE TYPE public.payment_tx_status AS ENUM (
  'pending',
  'captured',
  'failed',
  'refunded'
);

-- =========================================================
-- 2. UPDATED_AT TRIGGER FUNCTION
-- =========================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =========================================================
-- 3. USER PROFILES
-- =========================================================

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'customer',
  full_name text NOT NULL
    CHECK (char_length(btrim(full_name)) > 0),
  phone text,
  avatar_storage_path text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_role_active
  ON public.profiles (role, is_active);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically create customer profiles for new Auth users.
-- Admin and Staff accounts must be provisioned through a trusted
-- administrative process, never through customer signup metadata.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_full_name text;
BEGIN
  v_full_name := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Glowelle User'
  );

  INSERT INTO public.profiles (id, role, full_name, phone)
  VALUES (
    NEW.id,
    'customer',
    v_full_name,
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'phone'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- =========================================================
-- 4. STAFF ACCOUNTS AND PERMISSIONS
-- =========================================================

CREATE TABLE public.staff_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE
    REFERENCES public.profiles (id) ON DELETE CASCADE,
  employee_code text NOT NULL UNIQUE
    CHECK (char_length(btrim(employee_code)) > 0),
  job_title text NOT NULL
    CHECK (char_length(btrim(job_title)) > 0),
  employment_status public.staff_status NOT NULL DEFAULT 'active',
  hired_at date,
  deactivated_at timestamptz,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_staff_accounts_status
  ON public.staff_accounts (employment_status);

CREATE TRIGGER trg_staff_accounts_updated_at
  BEFORE UPDATE ON public.staff_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE
    CHECK (char_length(btrim(code)) > 0),
  module text NOT NULL
    CHECK (char_length(btrim(module)) > 0),
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.staff_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_account_id uuid NOT NULL
    REFERENCES public.staff_accounts (id) ON DELETE CASCADE,
  permission_id uuid NOT NULL
    REFERENCES public.permissions (id) ON DELETE CASCADE,
  granted_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_account_id, permission_id)
);

CREATE INDEX idx_staff_permissions_staff
  ON public.staff_permissions (staff_account_id);

CREATE INDEX idx_staff_permissions_permission
  ON public.staff_permissions (permission_id);

-- Permission definitions only. No sample accounts are created.

INSERT INTO public.permissions (code, module, description)
VALUES
  ('catalog.manage', 'catalog',
   'Manage categories, brands, products, variants, and images'),

  ('inventory.adjust', 'inventory',
   'View stock and perform authorized stock adjustments'),

  ('suppliers.manage', 'procurement',
   'Manage suppliers, purchase orders, and deliveries'),

  ('customers.view', 'customers',
   'View customer profiles and delivery addresses'),

  ('customers.manage', 'customers',
   'Create and update customer records when authorized'),

  ('orders.manage', 'orders',
   'View and update online order fulfillment statuses'),

  ('pos.operate', 'pos',
   'Operate POS, record authorized payments, and issue receipts'),

  ('pos.discount', 'pos',
   'Apply authorized manual POS discounts'),

  ('pos.void', 'pos',
   'Perform authorized POS void and refund operations'),

  ('reports.view', 'reports',
   'View authorized sales and inventory reports'),

  ('audit.view', 'audit',
   'View restricted system audit logs'),

  ('cms.manage', 'cms',
   'Manage website content and storefront configuration'),

  ('staff.manage', 'staff',
   'Manage staff account information'),

  ('staff.permissions.manage', 'staff',
   'Manage staff permission assignments')
ON CONFLICT (code) DO NOTHING;

-- =========================================================
-- 5. SECURITY HELPER FUNCTIONS
-- =========================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.role
  FROM public.profiles AS p
  WHERE p.id = auth.uid()
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(public.current_user_role() = 'admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_staff_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    public.current_user_role() IN ('admin', 'staff'),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    CASE
      WHEN auth.uid() IS NULL THEN false
      WHEN public.is_admin() THEN true
      ELSE EXISTS (
        SELECT 1
        FROM public.profiles AS p
        JOIN public.staff_accounts AS sa
          ON sa.profile_id = p.id
        JOIN public.staff_permissions AS sp
          ON sp.staff_account_id = sa.id
        JOIN public.permissions AS perm
          ON perm.id = sp.permission_id
        WHERE p.id = auth.uid()
          AND p.is_active = true
          AND p.role = 'staff'
          AND sa.employment_status = 'active'
          AND perm.code = p_code
      )
    END;
$$;

-- =========================================================
-- 6. PROTECT PROFILE PRIVILEGE FIELDS
-- =========================================================

-- Ordinary authenticated users cannot insert or update profiles
-- with elevated roles or deactivate accounts.
--
-- Trusted server-side administrative provisioning can create
-- Admin and Staff accounts. Never expose the service-role key
-- in frontend code.

CREATE OR REPLACE FUNCTION public.guard_profile_privilege_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN

    IF TG_OP = 'INSERT' THEN
      IF NEW.role <> 'customer' OR NEW.is_active <> true THEN
        RAISE EXCEPTION
          'Only an administrator can create elevated or inactive profiles.';
      END IF;

    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.role IS DISTINCT FROM OLD.role
         OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
        RAISE EXCEPTION
          'Only an administrator can modify role or active status.';
      END IF;
    END IF;

  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_profile_privilege_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privilege_fields();

-- =========================================================
-- 7. FUNCTION EXECUTION PRIVILEGES
-- =========================================================

-- Trigger functions are callable by their installed triggers,
-- not directly by ordinary application users.

REVOKE ALL ON FUNCTION public.set_updated_at()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.handle_new_user()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.guard_profile_privilege_fields()
  FROM PUBLIC, anon, authenticated;

-- RLS and RPC helper functions are available to authenticated
-- users because later policies and application RPCs require them.

REVOKE ALL ON FUNCTION public.current_user_role()
  FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.is_admin()
  FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.is_staff_or_admin()
  FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.has_permission(text)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.current_user_role()
  TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_admin()
  TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_staff_or_admin()
  TO authenticated;

GRANT EXECUTE ON FUNCTION public.has_permission(text)
  TO authenticated;
