
-- Migration 0002: Product Categories, Brands, Products,
-- Variants, Images & Storage Buckets

-- =========================================================
-- 1. CATEGORIES
-- =========================================================

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.categories (id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (char_length(btrim(slug)) > 0),
  description text,
  image_storage_path text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_categories_no_self_parent
    CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX idx_categories_parent_sort
  ON public.categories (parent_id, sort_order);

CREATE INDEX idx_categories_active
  ON public.categories (is_active);

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 2. BRANDS
-- =========================================================

CREATE TABLE public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(btrim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (char_length(btrim(slug)) > 0),
  description text,
  logo_storage_path text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_brands_active
  ON public.brands (is_active);

CREATE TRIGGER trg_brands_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 3. PRODUCTS
-- =========================================================

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL
    REFERENCES public.categories (id) ON DELETE RESTRICT,
  brand_id uuid
    REFERENCES public.brands (id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (char_length(btrim(slug)) > 0),
  short_description text,
  description text,
  ingredients text,
  how_to_use text,
  is_active boolean NOT NULL DEFAULT true,
  is_featured boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_products_category_active
  ON public.products (category_id, is_active);

CREATE INDEX idx_products_brand_active
  ON public.products (brand_id, is_active);

CREATE INDEX idx_products_featured
  ON public.products (is_featured)
  WHERE is_featured = true;

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 4. PRODUCT VARIANTS
-- All monetary values use PHP and NUMERIC(12,2).
-- =========================================================

CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  product_id uuid NOT NULL
    REFERENCES public.products (id) ON DELETE CASCADE,

  sku text NOT NULL UNIQUE
    CHECK (char_length(btrim(sku)) > 0),

  barcode text UNIQUE
    CHECK (barcode IS NULL OR char_length(btrim(barcode)) > 0),

  variant_name text NOT NULL
    CHECK (char_length(btrim(variant_name)) > 0),

  attributes jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(attributes) = 'object'),

  currency text NOT NULL DEFAULT 'PHP'
    CHECK (currency = 'PHP'),

  price numeric(12, 2) NOT NULL
    CHECK (price >= 0),

  compare_at_price numeric(12, 2)
    CHECK (compare_at_price IS NULL OR compare_at_price >= 0),

  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_variants_product_active
  ON public.product_variants (product_id, is_active);

CREATE UNIQUE INDEX uidx_product_variants_default_per_product
  ON public.product_variants (product_id)
  WHERE is_default = true;

CREATE TRIGGER trg_product_variants_updated_at
  BEFORE UPDATE ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- 5. PRODUCT IMAGES
-- Images are stored in the product-media bucket.
-- =========================================================

CREATE TABLE public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  product_id uuid NOT NULL
    REFERENCES public.products (id) ON DELETE CASCADE,

  variant_id uuid
    REFERENCES public.product_variants (id) ON DELETE SET NULL,

  storage_bucket text NOT NULL DEFAULT 'product-media'
    CHECK (storage_bucket = 'product-media'),

  storage_path text NOT NULL UNIQUE
    CHECK (char_length(btrim(storage_path)) > 0),

  storage_object_id uuid
    REFERENCES storage.objects (id) ON DELETE SET NULL,

  alt_text text,
  sort_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_images_product_sort
  ON public.product_images (product_id, sort_order);

CREATE INDEX idx_product_images_variant
  ON public.product_images (variant_id)
  WHERE variant_id IS NOT NULL;

CREATE UNIQUE INDEX uidx_product_images_primary_per_product
  ON public.product_images (product_id)
  WHERE is_primary = true;

-- =========================================================
-- 6. VALIDATE PRODUCT IMAGE / VARIANT RELATIONSHIP
-- A variant image must belong to the same product.
-- =========================================================

CREATE OR REPLACE FUNCTION public.validate_product_image_variant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.variant_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.product_variants AS pv
      WHERE pv.id = NEW.variant_id
        AND pv.product_id = NEW.product_id
    ) THEN
      RAISE EXCEPTION
        'The selected product variant does not belong to this product.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_product_image_variant
  BEFORE INSERT OR UPDATE OF product_id, variant_id
  ON public.product_images
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_product_image_variant();

-- Prevent changing a variant's product while images still
-- reference it under the previous product.

CREATE OR REPLACE FUNCTION public.prevent_variant_product_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.product_id IS DISTINCT FROM OLD.product_id
     AND EXISTS (
       SELECT 1
       FROM public.product_images AS pi
       WHERE pi.variant_id = OLD.id
     ) THEN
    RAISE EXCEPTION
      'Cannot move a variant to another product while product images reference it.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_variant_product_change
  BEFORE UPDATE OF product_id
  ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_variant_product_change();

REVOKE ALL ON FUNCTION public.validate_product_image_variant()
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.prevent_variant_product_change()
  FROM PUBLIC, anon, authenticated;

-- =========================================================
-- 7. STORAGE BUCKETS
-- Product images are public.
-- Receipt documents are private.
-- =========================================================

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES
(
  'product-media',
  'product-media',
  true,
  5242880,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif'
  ]
),
(
  'receipt-documents',
  'receipt-documents',
  false,
  10485760,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
