
-- Migration 0005: Admin-Managed Website Content,
-- Configurable Settings & Audit Logs
-- Currency: PHP

-- =========================================================
-- 1. SITE SETTINGS
-- Admin-managed storefront and commerce configuration.
-- Never store passwords, API keys, payment secrets, or
-- other confidential credentials in this table.
-- =========================================================

CREATE TABLE public.site_settings (
  key text PRIMARY KEY
    CHECK (char_length(btrim(key)) > 0),

  category text NOT NULL
    CHECK (char_length(btrim(category)) > 0),

  value jsonb NOT NULL
    CHECK (jsonb_typeof(value) = 'object'),

  is_public boolean NOT NULL DEFAULT true,

  updated_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_site_settings_category_public
  ON public.site_settings (category, is_public);

CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Validate important commerce settings before saving.

CREATE OR REPLACE FUNCTION public.validate_site_setting()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF jsonb_typeof(NEW.value) <> 'object' THEN
    RAISE EXCEPTION 'Site setting value must be a JSON object.';
  END IF;

  -- Currency is fixed to Philippine Peso.

  IF NEW.key = 'currency_config' THEN

    IF NEW.value->>'code' IS DISTINCT FROM 'PHP' THEN
      RAISE EXCEPTION 'The configured currency must remain PHP.';
    END IF;

    IF NEW.value->>'symbol' IS DISTINCT FROM '₱' THEN
      RAISE EXCEPTION 'The PHP currency symbol must be ₱.';
    END IF;

    IF jsonb_typeof(NEW.value->'decimal_places') <> 'number'
       OR (NEW.value->>'decimal_places')::numeric <> 2 THEN
      RAISE EXCEPTION 'PHP currency must use two decimal places.';
    END IF;

  END IF;

  -- Tax configuration has no assumed tax rate.
  -- The administrator must configure it explicitly.

  IF NEW.key = 'tax_config' THEN

    IF jsonb_typeof(NEW.value->'enabled') <> 'boolean' THEN
      RAISE EXCEPTION 'Tax enabled must be a boolean.';
    END IF;

    IF jsonb_typeof(NEW.value->'rate_percent') <> 'number' THEN
      RAISE EXCEPTION 'Tax rate must be a valid number.';
    END IF;

    IF (NEW.value->>'rate_percent')::numeric < 0
       OR (NEW.value->>'rate_percent')::numeric > 100 THEN
      RAISE EXCEPTION 'Tax rate must be between 0 and 100 percent.';
    END IF;

    IF NEW.value->>'mode' NOT IN ('inclusive', 'exclusive') THEN
      RAISE EXCEPTION 'Tax mode must be inclusive or exclusive.';
    END IF;

    IF NEW.value->>'label' IS NULL
       OR char_length(btrim(NEW.value->>'label')) = 0 THEN
      RAISE EXCEPTION 'Tax label cannot be empty.';
    END IF;

  END IF;

  -- Brand identity must contain valid text fields.

  IF NEW.key = 'brand_identity' THEN

    IF jsonb_typeof(NEW.value->'name') <> 'string'
       OR char_length(btrim(NEW.value->>'name')) = 0 THEN
      RAISE EXCEPTION 'Brand name cannot be empty.';
    END IF;

    IF jsonb_typeof(NEW.value->'tagline') <> 'string' THEN
      RAISE EXCEPTION 'Brand tagline must be text.';
    END IF;

  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_site_setting
  BEFORE INSERT OR UPDATE ON public.site_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_site_setting();

REVOKE ALL ON FUNCTION public.validate_site_setting()
  FROM PUBLIC, anon, authenticated;

-- Default baseline settings.
-- PHP currency, disabled tax, and GLOWELLE brand identity.

INSERT INTO public.site_settings (
  key,
  category,
  value,
  is_public
)
VALUES
  (
    'currency_config',
    'commerce',
    '{"code": "PHP", "symbol": "₱", "decimal_places": 2}'::jsonb,
    true
  ),
  (
    'tax_config',
    'commerce',
    '{"enabled": false, "rate_percent": 0, "mode": "exclusive", "label": "Tax"}'::jsonb,
    true
  ),
  (
    'brand_identity',
    'brand',
    '{"name": "GLOWELLE BEAUTY & CARE", "tagline": "Your Glow, Your Beauty, Your Confidence."}'::jsonb,
    true
  )
ON CONFLICT (key) DO NOTHING;

COMMENT ON TABLE public.site_settings IS
  'Administrator-managed website and commerce settings. Never store secrets or credentials here. Public settings must contain only information safe for public access.';

-- =========================================================
-- 2. WEBSITE CONTENT BLOCKS / CMS SECTIONS
-- =========================================================

CREATE TABLE public.website_contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  slug text NOT NULL UNIQUE
    CHECK (char_length(btrim(slug)) > 0),

  section_key text NOT NULL
    CHECK (char_length(btrim(section_key)) > 0),

  title text NOT NULL,

  subtitle text,
  body text,

  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),

  media_storage_path text,

  sort_order integer NOT NULL DEFAULT 0,

  is_published boolean NOT NULL DEFAULT false,

  published_at timestamptz,

  updated_by uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_website_contents_section_published
  ON public.website_contents (
    section_key,
    is_published,
    sort_order
  );

CREATE TRIGGER trg_website_contents_updated_at
  BEFORE UPDATE ON public.website_contents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically record the first publication time.

CREATE OR REPLACE FUNCTION public.validate_website_content()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF jsonb_typeof(NEW.metadata) <> 'object' THEN
    RAISE EXCEPTION 'Website content metadata must be a JSON object.';
  END IF;

  IF NEW.is_published = true AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_website_content
  BEFORE INSERT OR UPDATE ON public.website_contents
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_website_content();

REVOKE ALL ON FUNCTION public.validate_website_content()
  FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.website_contents IS
  'Administrator-managed website content. Publication visibility and editing permissions are enforced through Row Level Security.';

-- =========================================================
-- 3. AUDIT LOGS
-- Append-only activity and security audit trail.
-- Actor ID is retained as a historical identifier even
-- if the associated profile is later deleted.
-- =========================================================

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  actor_id uuid,

  actor_role public.app_role,

  action text NOT NULL
    CHECK (char_length(btrim(action)) > 0),

  entity_type text NOT NULL
    CHECK (char_length(btrim(entity_type)) > 0),

  entity_id uuid,

  old_values jsonb
    CHECK (
      old_values IS NULL
      OR jsonb_typeof(old_values) = 'object'
    ),

  new_values jsonb
    CHECK (
      new_values IS NULL
      OR jsonb_typeof(new_values) = 'object'
    ),

  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_entity
  ON public.audit_logs (
    entity_type,
    entity_id,
    created_at DESC
  );

CREATE INDEX idx_audit_logs_actor
  ON public.audit_logs (
    actor_id,
    created_at DESC
  );

CREATE INDEX idx_audit_logs_created
  ON public.audit_logs (created_at DESC);

-- Prevent changes or deletion of audit history.

CREATE OR REPLACE FUNCTION public.prevent_audit_log_modification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION
    'Audit logs are immutable and cannot be updated or deleted.';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_modification();

REVOKE ALL ON FUNCTION public.prevent_audit_log_modification()
  FROM PUBLIC, anon, authenticated;

-- =========================================================
-- 4. INTERNAL AUDIT LOG WRITER
-- Used by trusted database functions and atomic RPCs.
-- Ordinary authenticated clients cannot execute this helper.
-- =========================================================

CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_action text,
  p_entity_type text,
  p_entity_id uuid DEFAULT NULL,
  p_old_values jsonb DEFAULT NULL,
  p_new_values jsonb DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role public.app_role;
BEGIN

  IF p_action IS NULL OR char_length(btrim(p_action)) = 0 THEN
    RAISE EXCEPTION 'Audit action cannot be empty.';
  END IF;

  IF p_entity_type IS NULL
     OR char_length(btrim(p_entity_type)) = 0 THEN
    RAISE EXCEPTION 'Audit entity type cannot be empty.';
  END IF;

  IF p_old_values IS NOT NULL
     AND jsonb_typeof(p_old_values) <> 'object' THEN
    RAISE EXCEPTION 'Old audit values must be a JSON object or NULL.';
  END IF;

  IF p_new_values IS NOT NULL
     AND jsonb_typeof(p_new_values) <> 'object' THEN
    RAISE EXCEPTION 'New audit values must be a JSON object or NULL.';
  END IF;

  IF p_metadata IS NULL
     OR jsonb_typeof(p_metadata) <> 'object' THEN
    RAISE EXCEPTION 'Audit metadata must be a JSON object.';
  END IF;

  IF v_actor_id IS NOT NULL THEN
    SELECT p.role
    INTO v_actor_role
    FROM public.profiles AS p
    WHERE p.id = v_actor_id;
  END IF;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    old_values,
    new_values,
    metadata
  )
  VALUES (
    v_actor_id,
    v_actor_role,
    p_action,
    p_entity_type,
    p_entity_id,
    p_old_values,
    p_new_values,
    p_metadata
  );

END;
$$;

REVOKE ALL ON FUNCTION public.write_audit_log(
  text,
  text,
  uuid,
  jsonb,
  jsonb,
  jsonb
)
FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.write_audit_log(
  text,
  text,
  uuid,
  jsonb,
  jsonb,
  jsonb
) IS
  'Internal trusted audit writer. Never include passwords, authentication tokens, API keys, payment secrets, or other confidential credentials in audit values or metadata.';
