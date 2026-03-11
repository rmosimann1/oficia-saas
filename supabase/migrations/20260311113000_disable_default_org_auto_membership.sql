-- Disable automatic default organization membership for every new auth user.
-- Membership assignment must be explicit (invite flow or provisioning).

DROP TRIGGER IF EXISTS on_auth_user_created_default_org_member ON auth.users;