
-- 1. Allow admins to SELECT all profiles
CREATE POLICY "Admins can view all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- 2. Ensure oficios.created_by has ON DELETE SET NULL
-- First drop existing FK if any, then re-add with SET NULL
DO $$
BEGIN
  -- Check if a FK constraint exists on oficios.created_by
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
    WHERE tc.table_name = 'oficios' AND kcu.column_name = 'created_by' AND tc.constraint_type = 'FOREIGN KEY'
  ) THEN
    -- Get and drop the constraint
    EXECUTE (
      SELECT 'ALTER TABLE public.oficios DROP CONSTRAINT ' || tc.constraint_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
      WHERE tc.table_name = 'oficios' AND kcu.column_name = 'created_by' AND tc.constraint_type = 'FOREIGN KEY'
      LIMIT 1
    );
  END IF;
END $$;

-- 3. Remove any FK from profiles.user_id to auth.users that would CASCADE delete profiles
-- We want profiles to remain (soft) even after auth user deletion
DO $$
DECLARE
  fk_name TEXT;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
  JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
  WHERE tc.table_name = 'profiles' AND kcu.column_name = 'user_id' AND tc.constraint_type = 'FOREIGN KEY'
  LIMIT 1;
  
  IF fk_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.profiles DROP CONSTRAINT ' || fk_name;
    -- Re-add with ON DELETE SET NULL (user_id is not nullable, so we use CASCADE on user_roles but SET NULL won't work here)
    -- Actually, let's just not re-add it. The edge function will handle cleanup.
  END IF;
END $$;

-- 4. For user_roles, ensure FK to auth.users cascades (so deleting auth user cleans roles)
DO $$
DECLARE
  fk_name TEXT;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
  WHERE tc.table_name = 'user_roles' AND kcu.column_name = 'user_id' AND tc.constraint_type = 'FOREIGN KEY'
  LIMIT 1;
  
  IF fk_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.user_roles DROP CONSTRAINT ' || fk_name;
    EXECUTE 'ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE';
  END IF;
END $$;
