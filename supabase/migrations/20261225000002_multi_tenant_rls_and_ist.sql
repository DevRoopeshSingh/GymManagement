-- Migration 2: Multi-tenant staff/members/invites, Asia/Kolkata dates, strict RLS & triggers
-- Preserves existing data. Safe on an empty or populated database created from migration 1.

-- =============================================================================
-- 1. Timezone helpers (Asia/Kolkata)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.ist_today()
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date;
$$;

CREATE OR REPLACE FUNCTION public.to_ist_date(p_ts timestamptz)
RETURNS date
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT (p_ts AT TIME ZONE 'Asia/Kolkata')::date;
$$;

-- =============================================================================
-- 2. Existing table adjustments (preserving data)
-- =============================================================================

-- Email + password auth: phone is an optional profile field
ALTER TABLE public.users
  ALTER COLUMN phone DROP NOT NULL;

-- Use explicit IANA timezone name
ALTER TABLE public.gym_profiles
  ALTER COLUMN timezone SET DEFAULT 'Asia/Kolkata';

UPDATE public.gym_profiles
  SET timezone = 'Asia/Kolkata'
  WHERE timezone = 'IST' OR timezone IS NULL;

-- Add creator tracking to templates
ALTER TABLE public.workout_plans
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.diet_plans
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.users(id) ON DELETE SET NULL;

-- =============================================================================
-- 3. New multi-tenant tables
-- =============================================================================

-- Gym staff (owners & trainers per gym)
CREATE TABLE public.gym_staff (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'trainer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  UNIQUE (gym_id, user_id)
);

-- Backfill existing owners into gym_staff
INSERT INTO public.gym_staff (gym_id, user_id, role, status)
SELECT gym_id, owner_user_id, 'owner', 'active'
FROM public.gym_profiles
ON CONFLICT (gym_id, user_id) DO NOTHING;

-- Gym members (supports pre-signup records where user_id IS NULL)
CREATE TABLE public.gym_members (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  phone text,
  email text,
  dob date,
  gender text CHECK (gender IS NULL OR gender IN ('male', 'female', 'other')),
  emergency_contact_name text,
  emergency_contact_phone text,
  fitness_goals text,
  daily_water_goal_ml integer NOT NULL DEFAULT 2500 CHECK (daily_water_goal_ml > 0),
  daily_calorie_goal integer CHECK (daily_calorie_goal IS NULL OR daily_calorie_goal > 0),
  daily_protein_goal integer CHECK (daily_protein_goal IS NULL OR daily_protein_goal >= 0),
  daily_carbs_goal integer CHECK (daily_carbs_goal IS NULL OR daily_carbs_goal >= 0),
  daily_fat_goal integer CHECK (daily_fat_goal IS NULL OR daily_fat_goal >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  joined_at date NOT NULL DEFAULT public.ist_today(),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  UNIQUE (gym_id, user_id)
);

-- Backfill any pre-existing member_user_id rows from memberships
INSERT INTO public.gym_members (gym_id, user_id, name, phone, email, joined_at)
SELECT DISTINCT m.gym_id, u.id, u.name, u.phone, u.email, MIN(m.start_date)
FROM public.memberships m
JOIN public.users u ON u.id = m.member_user_id
GROUP BY m.gym_id, u.id, u.name, u.phone, u.email
ON CONFLICT (gym_id, user_id) DO NOTHING;

-- Trainer-to-member assignments within a gym
CREATE TABLE public.trainer_assignments (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  trainer_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.gym_members(id) ON DELETE CASCADE,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  UNIQUE (gym_id, trainer_user_id, member_id)
);

-- Single-use expiring invites (owner creates; server verifies & consumes)
CREATE TABLE public.invites (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('trainer', 'member')),
  member_id uuid REFERENCES public.gym_members(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamp with time zone NOT NULL,
  accepted_at timestamp with time zone,
  accepted_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  revoked_at timestamp with time zone,
  created_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT invites_role_member_check CHECK (
    (role = 'member' AND member_id IS NOT NULL)
    OR (role = 'trainer' AND member_id IS NULL)
  )
);

-- Assigned workout templates
CREATE TABLE public.assigned_workout_plans (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.gym_members(id) ON DELETE CASCADE,
  workout_plan_id uuid NOT NULL REFERENCES public.workout_plans(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  start_date date NOT NULL DEFAULT public.ist_today(),
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Assigned diet templates
CREATE TABLE public.assigned_diet_plans (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.gym_members(id) ON DELETE CASCADE,
  diet_plan_id uuid NOT NULL REFERENCES public.diet_plans(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  start_date date NOT NULL DEFAULT public.ist_today(),
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- =============================================================================
-- 4. Link existing operational & tracking tables to gym_members & gym_id
-- =============================================================================

-- memberships (support pre-signup members)
ALTER TABLE public.memberships
  ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES public.gym_members(id) ON DELETE CASCADE;

ALTER TABLE public.memberships
  ALTER COLUMN member_user_id DROP NOT NULL;

UPDATE public.memberships m
  SET member_id = gm.id
  FROM public.gym_members gm
  WHERE m.member_id IS NULL
    AND gm.gym_id = m.gym_id
    AND gm.user_id = m.member_user_id;

ALTER TABLE public.memberships
  ADD CONSTRAINT memberships_date_range_check CHECK (end_date >= start_date);

-- payments (add gym_id & member_id for strict RLS without cross-gym spoofing)
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS gym_id uuid REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES public.gym_members(id) ON DELETE CASCADE;

UPDATE public.payments p
  SET gym_id = m.gym_id,
      member_id = m.member_id
  FROM public.memberships m
  WHERE p.membership_id = m.id
    AND (p.gym_id IS NULL OR p.member_id IS NULL);

ALTER TABLE public.payments
  ALTER COLUMN gym_id SET NOT NULL;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_amount_non_negative_check CHECK (amount >= 0);

-- attendance (support pre-signup members + IST attendance_date)
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES public.gym_members(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS attendance_date date NOT NULL DEFAULT public.ist_today();

ALTER TABLE public.attendance
  ALTER COLUMN member_user_id DROP NOT NULL;

UPDATE public.attendance a
  SET member_id = gm.id,
      attendance_date = public.to_ist_date(a.check_in_at)
  FROM public.gym_members gm
  WHERE a.member_id IS NULL
    AND gm.gym_id = a.gym_id
    AND gm.user_id = a.member_user_id;

-- workout_logs (add gym_id & member_id, IST default date)
ALTER TABLE public.workout_logs
  ADD COLUMN IF NOT EXISTS gym_id uuid REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES public.gym_members(id) ON DELETE CASCADE;

ALTER TABLE public.workout_logs
  ALTER COLUMN member_user_id DROP NOT NULL,
  ALTER COLUMN date SET DEFAULT public.ist_today();

UPDATE public.workout_logs wl
  SET gym_id = gm.gym_id,
      member_id = gm.id
  FROM public.gym_members gm
  WHERE wl.member_id IS NULL
    AND gm.user_id = wl.member_user_id;

-- diet_logs (add gym_id & member_id, IST default date)
ALTER TABLE public.diet_logs
  ADD COLUMN IF NOT EXISTS gym_id uuid REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES public.gym_members(id) ON DELETE CASCADE;

ALTER TABLE public.diet_logs
  ALTER COLUMN member_user_id DROP NOT NULL,
  ALTER COLUMN date SET DEFAULT public.ist_today();

UPDATE public.diet_logs dl
  SET gym_id = gm.gym_id,
      member_id = gm.id
  FROM public.gym_members gm
  WHERE dl.member_id IS NULL
    AND gm.user_id = dl.member_user_id;

-- member_progress (add gym_id & member_id, IST default date)
ALTER TABLE public.member_progress
  ADD COLUMN IF NOT EXISTS gym_id uuid REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES public.gym_members(id) ON DELETE CASCADE;

ALTER TABLE public.member_progress
  ALTER COLUMN member_user_id DROP NOT NULL,
  ALTER COLUMN date SET DEFAULT public.ist_today();

UPDATE public.member_progress mp
  SET gym_id = gm.gym_id,
      member_id = gm.id
  FROM public.gym_members gm
  WHERE mp.member_id IS NULL
    AND gm.user_id = mp.member_user_id;

-- notifications (add gym_id)
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS gym_id uuid REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE;

UPDATE public.notifications n
  SET gym_id = gm.gym_id
  FROM public.gym_members gm
  WHERE n.gym_id IS NULL
    AND gm.user_id = n.user_id;

-- =============================================================================
-- 5. Indexes for multi-tenant queries & RLS performance
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_gym_profiles_owner ON public.gym_profiles(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_gym_staff_gym_user ON public.gym_staff(gym_id, user_id);
CREATE INDEX IF NOT EXISTS idx_gym_staff_user ON public.gym_staff(user_id);
CREATE INDEX IF NOT EXISTS idx_gym_members_gym ON public.gym_members(gym_id);
CREATE INDEX IF NOT EXISTS idx_gym_members_user ON public.gym_members(user_id);
CREATE INDEX IF NOT EXISTS idx_trainer_assignments_trainer ON public.trainer_assignments(gym_id, trainer_user_id);
CREATE INDEX IF NOT EXISTS idx_trainer_assignments_member ON public.trainer_assignments(member_id);
CREATE INDEX IF NOT EXISTS idx_invites_gym ON public.invites(gym_id);
CREATE INDEX IF NOT EXISTS idx_invites_email ON public.invites(lower(email));
CREATE INDEX IF NOT EXISTS idx_plans_gym ON public.plans(gym_id);
CREATE INDEX IF NOT EXISTS idx_memberships_gym_status_end ON public.memberships(gym_id, status, end_date);
CREATE INDEX IF NOT EXISTS idx_memberships_member ON public.memberships(member_id);
CREATE INDEX IF NOT EXISTS idx_payments_gym_paid ON public.payments(gym_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_membership ON public.payments(membership_id);
CREATE INDEX IF NOT EXISTS idx_payments_member ON public.payments(member_id);
CREATE INDEX IF NOT EXISTS idx_attendance_gym_date ON public.attendance(gym_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_member_date ON public.attendance(member_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_workout_plans_gym ON public.workout_plans(gym_id);
CREATE INDEX IF NOT EXISTS idx_diet_plans_gym ON public.diet_plans(gym_id);
CREATE INDEX IF NOT EXISTS idx_assigned_wp_member ON public.assigned_workout_plans(member_id, is_active);
CREATE INDEX IF NOT EXISTS idx_assigned_wp_gym ON public.assigned_workout_plans(gym_id);
CREATE INDEX IF NOT EXISTS idx_assigned_dp_member ON public.assigned_diet_plans(member_id, is_active);
CREATE INDEX IF NOT EXISTS idx_assigned_dp_gym ON public.assigned_diet_plans(gym_id);
CREATE INDEX IF NOT EXISTS idx_workout_logs_member_date ON public.workout_logs(member_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_workout_logs_gym_date ON public.workout_logs(gym_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_diet_logs_member_date ON public.diet_logs(member_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_diet_logs_gym_date ON public.diet_logs(gym_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_member_progress_member_date ON public.member_progress(member_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_member_progress_gym_date ON public.member_progress(gym_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications(user_id, read_at);
CREATE INDEX IF NOT EXISTS idx_notifications_gym ON public.notifications(gym_id);

-- =============================================================================
-- 6. Integrity & Immutability Triggers
-- =============================================================================

-- Prevent authenticated users from changing their own id or role
CREATE OR REPLACE FUNCTION public.protect_users_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('role', true) = 'authenticated' THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Cannot change user id';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Cannot change user role';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_users_immutable
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_users_immutable();

-- Prevent authenticated users from changing gym ownership or gym_id
CREATE OR REPLACE FUNCTION public.protect_gym_profiles_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('role', true) = 'authenticated' THEN
    IF NEW.gym_id IS DISTINCT FROM OLD.gym_id THEN
      RAISE EXCEPTION 'Cannot change gym_id';
    END IF;
    IF NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id THEN
      RAISE EXCEPTION 'Cannot change gym owner_user_id';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_gym_profiles_immutable
  BEFORE UPDATE ON public.gym_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_gym_profiles_immutable();

-- Prevent authenticated users from changing gym_staff identity/gym/role
CREATE OR REPLACE FUNCTION public.protect_gym_staff_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('role', true) = 'authenticated' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.gym_id IS DISTINCT FROM OLD.gym_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Cannot change staff gym, user, or role';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_gym_staff_immutable
  BEFORE UPDATE ON public.gym_staff
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_gym_staff_immutable();

-- Prevent authenticated users from changing gym_members gym_id or linked user_id
-- (Linking user_id happens server-side during invite acceptance)
CREATE OR REPLACE FUNCTION public.protect_gym_members_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('role', true) = 'authenticated' THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Cannot change member id';
    END IF;
    IF NEW.gym_id IS DISTINCT FROM OLD.gym_id THEN
      RAISE EXCEPTION 'Cannot change member gym_id';
    END IF;
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Cannot change linked user_id directly';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_gym_members_immutable
  BEFORE UPDATE ON public.gym_members
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_gym_members_immutable();

-- Keep member_user_id synced across operational tables when an invite links a login
CREATE OR REPLACE FUNCTION public.sync_member_user_id_on_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id AND NEW.user_id IS NOT NULL THEN
    UPDATE public.memberships SET member_user_id = NEW.user_id WHERE member_id = NEW.id;
    UPDATE public.attendance SET member_user_id = NEW.user_id WHERE member_id = NEW.id;
    UPDATE public.workout_logs SET member_user_id = NEW.user_id WHERE member_id = NEW.id;
    UPDATE public.diet_logs SET member_user_id = NEW.user_id WHERE member_id = NEW.id;
    UPDATE public.member_progress SET member_user_id = NEW.user_id WHERE member_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_member_user_id_on_link
  AFTER UPDATE OF user_id ON public.gym_members
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_member_user_id_on_link();

-- Validate & sync gym_id/member_user_id from gym_members on member-scoped tables
CREATE OR REPLACE FUNCTION public.sync_member_refs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_gym_id uuid;
  v_user_id uuid;
BEGIN
  IF NEW.member_id IS NOT NULL THEN
    SELECT gm.gym_id, gm.user_id
      INTO v_gym_id, v_user_id
      FROM public.gym_members gm
      WHERE gm.id = NEW.member_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invalid member_id';
    END IF;

    IF NEW.gym_id IS NOT NULL AND NEW.gym_id IS DISTINCT FROM v_gym_id THEN
      RAISE EXCEPTION 'gym_id does not match member gym';
    END IF;

    NEW.gym_id := v_gym_id;
    NEW.member_user_id := v_user_id;
  ELSIF NEW.member_user_id IS NOT NULL THEN
    -- Fallback when inserting with member_user_id + gym_id
    SELECT gm.id, gm.gym_id
      INTO NEW.member_id, v_gym_id
      FROM public.gym_members gm
      WHERE gm.user_id = NEW.member_user_id
        AND (NEW.gym_id IS NULL OR gm.gym_id = NEW.gym_id)
      LIMIT 1;

    IF NEW.member_id IS NULL THEN
      RAISE EXCEPTION 'No gym_members record found for member_user_id';
    END IF;

    NEW.gym_id := v_gym_id;
  ELSE
    RAISE EXCEPTION 'Either member_id or member_user_id is required';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_member_refs_memberships
  BEFORE INSERT OR UPDATE ON public.memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_member_refs();

CREATE TRIGGER trg_sync_member_refs_attendance
  BEFORE INSERT OR UPDATE ON public.attendance
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_member_refs();

CREATE TRIGGER trg_sync_member_refs_workout_logs
  BEFORE INSERT OR UPDATE ON public.workout_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_member_refs();

CREATE TRIGGER trg_sync_member_refs_diet_logs
  BEFORE INSERT OR UPDATE ON public.diet_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_member_refs();

CREATE TRIGGER trg_sync_member_refs_member_progress
  BEFORE INSERT OR UPDATE ON public.member_progress
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_member_refs();

-- Validate memberships.plan_id belongs to the same gym
CREATE OR REPLACE FUNCTION public.validate_membership_plan_gym()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan_gym_id uuid;
BEGIN
  SELECT gym_id INTO v_plan_gym_id FROM public.plans WHERE id = NEW.plan_id;
  IF NOT FOUND OR v_plan_gym_id IS DISTINCT FROM NEW.gym_id THEN
    RAISE EXCEPTION 'Plan does not belong to this gym';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_membership_plan_gym
  BEFORE INSERT OR UPDATE ON public.memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_membership_plan_gym();

-- Derive & lock payments.gym_id and payments.member_id from memberships
CREATE OR REPLACE FUNCTION public.sync_payment_refs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_gym_id uuid;
  v_member_id uuid;
BEGIN
  SELECT m.gym_id, m.member_id
    INTO v_gym_id, v_member_id
    FROM public.memberships m
    WHERE m.id = NEW.membership_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid membership_id';
  END IF;

  IF NEW.gym_id IS NOT NULL AND NEW.gym_id IS DISTINCT FROM v_gym_id THEN
    RAISE EXCEPTION 'Payment gym_id does not match membership gym';
  END IF;

  NEW.gym_id := v_gym_id;
  NEW.member_id := v_member_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_payment_refs
  BEFORE INSERT OR UPDATE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_payment_refs();

-- Always compute attendance_date in Asia/Kolkata
CREATE OR REPLACE FUNCTION public.set_attendance_ist_date()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.check_in_at IS NULL THEN
    NEW.check_in_at := now();
  END IF;
  NEW.attendance_date := public.to_ist_date(NEW.check_in_at);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_attendance_ist_date
  BEFORE INSERT OR UPDATE OF check_in_at ON public.attendance
  FOR EACH ROW
  EXECUTE FUNCTION public.set_attendance_ist_date();

-- Validate trainer_assignments belong to the same gym and trainer is active
CREATE OR REPLACE FUNCTION public.validate_trainer_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_member_gym_id uuid;
  v_is_trainer boolean;
BEGIN
  SELECT gym_id INTO v_member_gym_id FROM public.gym_members WHERE id = NEW.member_id;
  IF NOT FOUND OR v_member_gym_id IS DISTINCT FROM NEW.gym_id THEN
    RAISE EXCEPTION 'Member does not belong to this gym';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.gym_staff gs
    WHERE gs.gym_id = NEW.gym_id
      AND gs.user_id = NEW.trainer_user_id
      AND gs.role = 'trainer'
      AND gs.status = 'active'
  ) INTO v_is_trainer;

  IF NOT v_is_trainer THEN
    RAISE EXCEPTION 'User is not an active trainer in this gym';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_trainer_assignment
  BEFORE INSERT OR UPDATE ON public.trainer_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_trainer_assignment();

-- Validate invite member_id belongs to invite gym_id
CREATE OR REPLACE FUNCTION public.validate_invite_gym()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_member_gym_id uuid;
BEGIN
  IF NEW.member_id IS NOT NULL THEN
    SELECT gym_id INTO v_member_gym_id FROM public.gym_members WHERE id = NEW.member_id;
    IF NOT FOUND OR v_member_gym_id IS DISTINCT FROM NEW.gym_id THEN
      RAISE EXCEPTION 'Invite member_id does not belong to invite gym';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_invite_gym
  BEFORE INSERT OR UPDATE ON public.invites
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_invite_gym();

-- Validate assigned workout plans belong to the same gym
CREATE OR REPLACE FUNCTION public.validate_assigned_workout_plan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_member_gym_id uuid;
  v_plan_gym_id uuid;
BEGIN
  SELECT gym_id INTO v_member_gym_id FROM public.gym_members WHERE id = NEW.member_id;
  SELECT gym_id INTO v_plan_gym_id FROM public.workout_plans WHERE id = NEW.workout_plan_id;
  IF v_member_gym_id IS NULL OR v_plan_gym_id IS NULL
     OR v_member_gym_id IS DISTINCT FROM NEW.gym_id
     OR v_plan_gym_id IS DISTINCT FROM NEW.gym_id THEN
    RAISE EXCEPTION 'Assigned workout plan and member must belong to the same gym';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_assigned_workout_plan
  BEFORE INSERT OR UPDATE ON public.assigned_workout_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_assigned_workout_plan();

-- Validate assigned diet plans belong to the same gym
CREATE OR REPLACE FUNCTION public.validate_assigned_diet_plan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_member_gym_id uuid;
  v_plan_gym_id uuid;
BEGIN
  SELECT gym_id INTO v_member_gym_id FROM public.gym_members WHERE id = NEW.member_id;
  SELECT gym_id INTO v_plan_gym_id FROM public.diet_plans WHERE id = NEW.diet_plan_id;
  IF v_member_gym_id IS NULL OR v_plan_gym_id IS NULL
     OR v_member_gym_id IS DISTINCT FROM NEW.gym_id
     OR v_plan_gym_id IS DISTINCT FROM NEW.gym_id THEN
    RAISE EXCEPTION 'Assigned diet plan and member must belong to the same gym';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_assigned_diet_plan
  BEFORE INSERT OR UPDATE ON public.assigned_diet_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_assigned_diet_plan();

-- Non-owners may only update read_at on their own notifications
CREATE OR REPLACE FUNCTION public.protect_notifications_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting('role', true) = 'authenticated' THEN
    IF OLD.gym_id IS NULL OR NOT public.is_gym_owner(OLD.gym_id) THEN
      IF NEW.id IS DISTINCT FROM OLD.id
         OR NEW.user_id IS DISTINCT FROM OLD.user_id
         OR NEW.gym_id IS DISTINCT FROM OLD.gym_id
         OR NEW.type IS DISTINCT FROM OLD.type
         OR NEW.title IS DISTINCT FROM OLD.title
         OR NEW.body IS DISTINCT FROM OLD.body
         OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Members and trainers may only mark notifications as read';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 7. SECURITY DEFINER RLS Helper Functions (never trust user_metadata)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_gym_owner(p_gym_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.gym_profiles gp
    WHERE gp.gym_id = p_gym_id
      AND gp.owner_user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_gym_trainer(p_gym_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.gym_staff gs
    WHERE gs.gym_id = p_gym_id
      AND gs.user_id = auth.uid()
      AND gs.role = 'trainer'
      AND gs.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_gym_member(p_gym_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.gym_members gm
    WHERE gm.gym_id = p_gym_id
      AND gm.user_id = auth.uid()
      AND gm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_trainer_assigned_to_member(p_member_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.trainer_assignments ta
    JOIN public.gym_staff gs
      ON gs.gym_id = ta.gym_id
     AND gs.user_id = auth.uid()
     AND gs.role = 'trainer'
     AND gs.status = 'active'
    WHERE ta.member_id = p_member_id
      AND ta.trainer_user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_own_member_record(p_member_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.gym_members gm
    WHERE gm.id = p_member_id
      AND gm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_assigned_workout_plan(p_plan_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.assigned_workout_plans awp
    JOIN public.gym_members gm ON gm.id = awp.member_id
    WHERE awp.workout_plan_id = p_plan_id
      AND gm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_assigned_diet_plan(p_plan_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.assigned_diet_plans adp
    JOIN public.gym_members gm ON gm.id = adp.member_id
    WHERE adp.diet_plan_id = p_plan_id
      AND gm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_user_profile(p_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    p_target_user_id = auth.uid()
    -- Owner can see staff and members in their own gym
    OR EXISTS (
      SELECT 1 FROM public.gym_profiles gp
      WHERE gp.owner_user_id = auth.uid()
        AND (
          EXISTS (SELECT 1 FROM public.gym_staff gs WHERE gs.gym_id = gp.gym_id AND gs.user_id = p_target_user_id)
          OR EXISTS (SELECT 1 FROM public.gym_members gm WHERE gm.gym_id = gp.gym_id AND gm.user_id = p_target_user_id)
        )
    )
    -- Active trainer can see their assigned members and their gym's owner
    OR EXISTS (
      SELECT 1 FROM public.gym_staff gs
      JOIN public.trainer_assignments ta
        ON ta.gym_id = gs.gym_id
       AND ta.trainer_user_id = auth.uid()
      JOIN public.gym_members gm
        ON gm.id = ta.member_id
      WHERE gs.user_id = auth.uid()
        AND gs.role = 'trainer'
        AND gs.status = 'active'
        AND gm.user_id = p_target_user_id
    )
    OR EXISTS (
      SELECT 1 FROM public.gym_staff gs
      JOIN public.gym_profiles gp ON gp.gym_id = gs.gym_id
      WHERE gs.user_id = auth.uid()
        AND gs.role = 'trainer'
        AND gs.status = 'active'
        AND gp.owner_user_id = p_target_user_id
    )
  );
$$;

-- Attach notifications update trigger (defined after is_gym_owner)
CREATE TRIGGER trg_protect_notifications_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_notifications_update();

-- =============================================================================
-- 8. Enable RLS on all new tables & lock down privileges
-- =============================================================================
ALTER TABLE public.gym_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assigned_workout_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assigned_diet_plans ENABLE ROW LEVEL SECURITY;

-- Logged-out (anon) gets ZERO access to every table in public schema
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

-- Exact grants for authenticated role (RLS policies enforce row-level access)
GRANT SELECT, UPDATE ON public.users TO authenticated;
GRANT SELECT, UPDATE ON public.gym_profiles TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.gym_staff TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gym_members TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.trainer_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invites TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memberships TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.payments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workout_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diet_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assigned_workout_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assigned_diet_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workout_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diet_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_progress TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;

-- =============================================================================
-- 9. Row Level Security Policies (authenticated only; anon blocked everywhere)
-- =============================================================================

-- --- users ---
CREATE POLICY users_select ON public.users
  FOR SELECT TO authenticated
  USING (public.can_read_user_profile(id));

CREATE POLICY users_update_self ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- --- gym_profiles ---
CREATE POLICY gym_profiles_select ON public.gym_profiles
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR public.is_gym_trainer(gym_id)
    OR public.is_gym_member(gym_id)
  );

CREATE POLICY gym_profiles_update_owner ON public.gym_profiles
  FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

-- --- gym_staff ---
CREATE POLICY gym_staff_select ON public.gym_staff
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR user_id = auth.uid()
  );

CREATE POLICY gym_staff_update_owner ON public.gym_staff
  FOR UPDATE TO authenticated
  USING (public.is_gym_owner(gym_id) AND role = 'trainer')
  WITH CHECK (public.is_gym_owner(gym_id) AND role = 'trainer');

CREATE POLICY gym_staff_delete_owner ON public.gym_staff
  FOR DELETE TO authenticated
  USING (public.is_gym_owner(gym_id) AND role = 'trainer');

-- --- gym_members ---
CREATE POLICY gym_members_select ON public.gym_members
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(id)
    OR user_id = auth.uid()
  );

CREATE POLICY gym_members_insert_owner ON public.gym_members
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gym_owner(gym_id) AND user_id IS NULL);

CREATE POLICY gym_members_update_owner ON public.gym_members
  FOR UPDATE TO authenticated
  USING (public.is_gym_owner(gym_id))
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY gym_members_delete_owner ON public.gym_members
  FOR DELETE TO authenticated
  USING (public.is_gym_owner(gym_id));

-- --- trainer_assignments ---
CREATE POLICY trainer_assignments_select ON public.trainer_assignments
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR (trainer_user_id = auth.uid() AND public.is_gym_trainer(gym_id))
  );

CREATE POLICY trainer_assignments_insert_owner ON public.trainer_assignments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY trainer_assignments_delete_owner ON public.trainer_assignments
  FOR DELETE TO authenticated
  USING (public.is_gym_owner(gym_id));

-- --- invites (owner only; token verified server-side) ---
CREATE POLICY invites_select_owner ON public.invites
  FOR SELECT TO authenticated
  USING (public.is_gym_owner(gym_id));

CREATE POLICY invites_insert_owner ON public.invites
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gym_owner(gym_id) AND created_by = auth.uid());

CREATE POLICY invites_update_owner ON public.invites
  FOR UPDATE TO authenticated
  USING (public.is_gym_owner(gym_id))
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY invites_delete_owner ON public.invites
  FOR DELETE TO authenticated
  USING (public.is_gym_owner(gym_id));

-- --- plans (owner CRUD; member read own gym; trainer NONE) ---
CREATE POLICY plans_select ON public.plans
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_gym_member(gym_id)
  );

CREATE POLICY plans_insert_owner ON public.plans
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY plans_update_owner ON public.plans
  FOR UPDATE TO authenticated
  USING (public.is_gym_owner(gym_id))
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY plans_delete_owner ON public.plans
  FOR DELETE TO authenticated
  USING (public.is_gym_owner(gym_id));

-- --- memberships (owner CRUD; member read-only own; trainer NONE) ---
CREATE POLICY memberships_select ON public.memberships
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_own_member_record(member_id)
  );

CREATE POLICY memberships_insert_owner ON public.memberships
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY memberships_update_owner ON public.memberships
  FOR UPDATE TO authenticated
  USING (public.is_gym_owner(gym_id))
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY memberships_delete_owner ON public.memberships
  FOR DELETE TO authenticated
  USING (public.is_gym_owner(gym_id));

-- --- payments (owner SELECT/INSERT/UPDATE; member read-only own; trainer NONE) ---
CREATE POLICY payments_select ON public.payments
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_own_member_record(member_id)
  );

CREATE POLICY payments_insert_owner ON public.payments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY payments_update_owner ON public.payments
  FOR UPDATE TO authenticated
  USING (public.is_gym_owner(gym_id))
  WITH CHECK (public.is_gym_owner(gym_id));

-- --- attendance (owner CRUD; trainer read assigned; member read own) ---
CREATE POLICY attendance_select ON public.attendance
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
    OR public.is_own_member_record(member_id)
  );

CREATE POLICY attendance_insert_owner ON public.attendance
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY attendance_update_owner ON public.attendance
  FOR UPDATE TO authenticated
  USING (public.is_gym_owner(gym_id))
  WITH CHECK (public.is_gym_owner(gym_id));

CREATE POLICY attendance_delete_owner ON public.attendance
  FOR DELETE TO authenticated
  USING (public.is_gym_owner(gym_id));

-- --- workout_plans (owner CRUD; trainer read/create/edit gym & delete own; member read assigned) ---
CREATE POLICY workout_plans_select ON public.workout_plans
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_gym_trainer(gym_id)
    OR public.has_assigned_workout_plan(id)
  );

CREATE POLICY workout_plans_insert ON public.workout_plans
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_gym_owner(gym_id)
    OR (public.is_gym_trainer(gym_id) AND created_by = auth.uid())
  );

CREATE POLICY workout_plans_update ON public.workout_plans
  FOR UPDATE TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_gym_trainer(gym_id)
  )
  WITH CHECK (
    public.is_gym_owner(gym_id)
    OR public.is_gym_trainer(gym_id)
  );

CREATE POLICY workout_plans_delete ON public.workout_plans
  FOR DELETE TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR (public.is_gym_trainer(gym_id) AND created_by = auth.uid())
  );

-- --- diet_plans (owner CRUD; trainer read/create/edit gym & delete own; member read assigned) ---
CREATE POLICY diet_plans_select ON public.diet_plans
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_gym_trainer(gym_id)
    OR public.has_assigned_diet_plan(id)
  );

CREATE POLICY diet_plans_insert ON public.diet_plans
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_gym_owner(gym_id)
    OR (public.is_gym_trainer(gym_id) AND created_by = auth.uid())
  );

CREATE POLICY diet_plans_update ON public.diet_plans
  FOR UPDATE TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_gym_trainer(gym_id)
  )
  WITH CHECK (
    public.is_gym_owner(gym_id)
    OR public.is_gym_trainer(gym_id)
  );

CREATE POLICY diet_plans_delete ON public.diet_plans
  FOR DELETE TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR (public.is_gym_trainer(gym_id) AND created_by = auth.uid())
  );

-- --- assigned_workout_plans (owner CRUD; trainer CRUD assigned; member read-only own) ---
CREATE POLICY assigned_wp_select ON public.assigned_workout_plans
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
    OR public.is_own_member_record(member_id)
  );

CREATE POLICY assigned_wp_insert ON public.assigned_workout_plans
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
  );

CREATE POLICY assigned_wp_update ON public.assigned_workout_plans
  FOR UPDATE TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
  )
  WITH CHECK (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
  );

CREATE POLICY assigned_wp_delete ON public.assigned_workout_plans
  FOR DELETE TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
  );

-- --- assigned_diet_plans (owner CRUD; trainer CRUD assigned; member read-only own) ---
CREATE POLICY assigned_dp_select ON public.assigned_diet_plans
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
    OR public.is_own_member_record(member_id)
  );

CREATE POLICY assigned_dp_insert ON public.assigned_diet_plans
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
  );

CREATE POLICY assigned_dp_update ON public.assigned_diet_plans
  FOR UPDATE TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
  )
  WITH CHECK (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
  );

CREATE POLICY assigned_dp_delete ON public.assigned_diet_plans
  FOR DELETE TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
  );

-- --- workout_logs (owner read; trainer read assigned; member CRUD own) ---
CREATE POLICY workout_logs_select ON public.workout_logs
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
    OR public.is_own_member_record(member_id)
  );

CREATE POLICY workout_logs_insert_member ON public.workout_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_own_member_record(member_id));

CREATE POLICY workout_logs_update_member ON public.workout_logs
  FOR UPDATE TO authenticated
  USING (public.is_own_member_record(member_id))
  WITH CHECK (public.is_own_member_record(member_id));

CREATE POLICY workout_logs_delete_member ON public.workout_logs
  FOR DELETE TO authenticated
  USING (public.is_own_member_record(member_id));

-- --- diet_logs (owner read; trainer read assigned; member CRUD own) ---
CREATE POLICY diet_logs_select ON public.diet_logs
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
    OR public.is_own_member_record(member_id)
  );

CREATE POLICY diet_logs_insert_member ON public.diet_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_own_member_record(member_id));

CREATE POLICY diet_logs_update_member ON public.diet_logs
  FOR UPDATE TO authenticated
  USING (public.is_own_member_record(member_id))
  WITH CHECK (public.is_own_member_record(member_id));

CREATE POLICY diet_logs_delete_member ON public.diet_logs
  FOR DELETE TO authenticated
  USING (public.is_own_member_record(member_id));

-- --- member_progress (owner read; trainer read assigned; member CRUD own) ---
CREATE POLICY member_progress_select ON public.member_progress
  FOR SELECT TO authenticated
  USING (
    public.is_gym_owner(gym_id)
    OR public.is_trainer_assigned_to_member(member_id)
    OR public.is_own_member_record(member_id)
  );

CREATE POLICY member_progress_insert_member ON public.member_progress
  FOR INSERT TO authenticated
  WITH CHECK (public.is_own_member_record(member_id));

CREATE POLICY member_progress_update_member ON public.member_progress
  FOR UPDATE TO authenticated
  USING (public.is_own_member_record(member_id))
  WITH CHECK (public.is_own_member_record(member_id));

CREATE POLICY member_progress_delete_member ON public.member_progress
  FOR DELETE TO authenticated
  USING (public.is_own_member_record(member_id));

-- --- notifications (owner CRUD own gym; user read own & update read_at only) ---
CREATE POLICY notifications_select ON public.notifications
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (gym_id IS NOT NULL AND public.is_gym_owner(gym_id))
  );

CREATE POLICY notifications_insert_owner ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (gym_id IS NOT NULL AND public.is_gym_owner(gym_id));

CREATE POLICY notifications_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR (gym_id IS NOT NULL AND public.is_gym_owner(gym_id))
  )
  WITH CHECK (
    user_id = auth.uid()
    OR (gym_id IS NOT NULL AND public.is_gym_owner(gym_id))
  );

CREATE POLICY notifications_delete_owner ON public.notifications
  FOR DELETE TO authenticated
  USING (gym_id IS NOT NULL AND public.is_gym_owner(gym_id));
