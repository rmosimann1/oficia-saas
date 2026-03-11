-- Fix ambiguous reference in create_organization function
-- caused by RETURNS TABLE output variable names clashing with column references.

CREATE OR REPLACE FUNCTION public.create_organization(
  p_name TEXT,
  p_slug TEXT,
  p_owner_user_id UUID,
  p_plan TEXT DEFAULT 'trial',
  p_trial_oficio_limit INTEGER DEFAULT 3,
  p_trial_days INTEGER DEFAULT 14
)
RETURNS TABLE (organization_id UUID, organization_slug TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_slug TEXT;
  v_trial_ends_at TIMESTAMP WITH TIME ZONE;
  v_is_allowed BOOLEAN;
BEGIN
  v_is_allowed := (auth.role() = 'service_role')
                  OR COALESCE(public.has_role(auth.uid(), 'admin'), false);

  IF NOT v_is_allowed THEN
    RAISE EXCEPTION 'Not authorized to create organization';
  END IF;

  IF p_name IS NULL OR btrim(p_name) = '' THEN
    RAISE EXCEPTION 'Organization name is required';
  END IF;

  IF p_slug IS NULL OR btrim(p_slug) = '' THEN
    RAISE EXCEPTION 'Organization slug is required';
  END IF;

  IF p_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'Owner user is required';
  END IF;

  IF p_plan NOT IN ('trial', 'paid') THEN
    RAISE EXCEPTION 'Invalid plan';
  END IF;

  IF p_trial_oficio_limit < 0 THEN
    RAISE EXCEPTION 'Invalid trial limit';
  END IF;

  IF p_plan = 'trial' THEN
    v_trial_ends_at := now() + make_interval(days => GREATEST(p_trial_days, 0));
  ELSE
    v_trial_ends_at := NULL;
  END IF;

  v_slug := lower(regexp_replace(btrim(p_slug), '[^a-z0-9-]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);

  IF v_slug = '' THEN
    RAISE EXCEPTION 'Organization slug is invalid';
  END IF;

  INSERT INTO public.organizations (
    name,
    slug,
    plan,
    trial_oficio_limit,
    trial_ends_at,
    created_by
  ) VALUES (
    btrim(p_name),
    v_slug,
    p_plan,
    p_trial_oficio_limit,
    v_trial_ends_at,
    p_owner_user_id
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (v_org_id, p_owner_user_id, 'admin')
  ON CONFLICT ON CONSTRAINT organization_members_organization_id_user_id_key
  DO UPDATE SET role = EXCLUDED.role;

  UPDATE public.profiles
  SET current_organization_id = v_org_id
  WHERE user_id = p_owner_user_id
    AND current_organization_id IS NULL;

  RETURN QUERY SELECT v_org_id, v_slug;
END;
$$;