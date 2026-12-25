-- Core Tables for Gym Management & Member Fitness App

-- 1. users
CREATE TABLE public.users (
  id uuid NOT NULL PRIMARY KEY, -- maps to auth.users
  role text NOT NULL CHECK (role IN ('owner', 'trainer', 'member')),
  name text NOT NULL,
  phone text UNIQUE NOT NULL,
  email text,
  avatar_url text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 2. gym_profiles
CREATE TABLE public.gym_profiles (
  gym_id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  owner_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text NOT NULL,
  timezone text DEFAULT 'IST',
  currency text DEFAULT 'INR',
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 3. plans
CREATE TABLE public.plans (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  name text NOT NULL,
  duration_days integer NOT NULL,
  price numeric NOT NULL,
  features_json jsonb DEFAULT '[]'::jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 4. memberships
CREATE TABLE public.memberships (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  member_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'expired', 'paused')),
  auto_renew boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 5. payments
CREATE TABLE public.payments (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  membership_id uuid NOT NULL REFERENCES public.memberships(id) ON DELETE CASCADE,
  amount numeric NOT NULL,
  method text NOT NULL CHECK (method IN ('cash', 'upi', 'card', 'other')),
  status text NOT NULL CHECK (status IN ('success', 'failed', 'pending')),
  paid_at timestamp with time zone DEFAULT now(),
  receipt_url text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 6. attendance
CREATE TABLE public.attendance (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  check_in_at timestamp with time zone DEFAULT now() NOT NULL,
  check_out_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 7. workout_plans
CREATE TABLE public.workout_plans (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  name text NOT NULL,
  level text CHECK (level IN ('beginner', 'intermediate', 'advanced')),
  days_json jsonb NOT NULL, -- e.g. [{day: "Mon", exercises: [...]}]
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 8. workout_logs
CREATE TABLE public.workout_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  exercises_json jsonb NOT NULL, -- e.g. [{name, sets, reps, weight, notes}]
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 9. diet_plans
CREATE TABLE public.diet_plans (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES public.gym_profiles(gym_id) ON DELETE CASCADE,
  name text NOT NULL,
  goal text CHECK (goal IN ('weight_loss', 'muscle_gain', 'maintenance')),
  meals_json jsonb NOT NULL, -- e.g. [{meal: "Breakfast", items: [...], calories, protein, carbs, fat}]
  macros_json jsonb, -- daily targets
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 10. diet_logs
CREATE TABLE public.diet_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  meals_json jsonb NOT NULL,
  water_ml integer DEFAULT 0,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 11. member_progress
CREATE TABLE public.member_progress (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  weight_kg numeric,
  notes text,
  photos_json jsonb, -- [{url, caption}]
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 12. notifications
CREATE TABLE public.notifications (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('payment_due', 'plan_expiry', 'plan_assigned', 'other')),
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Set up Row Level Security (RLS)

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diet_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diet_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Note: The actual policies (who can read/write what) will need to be defined based on the auth.users UUID.
-- For MVP, a simple policy allowing authenticated users to read their own data is recommended.
