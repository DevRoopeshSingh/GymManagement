# Gym Management & Member Fitness Platform

A comprehensive two-sided web application built to streamline gym operations for owners and trainers while providing a unified fitness tracking experience for members.

## 🚀 Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: Vanilla CSS with CSS Modules (Dark mode ready, Glassmorphism aesthetics)
- **Database & Auth**: [Supabase](https://supabase.com/) (PostgreSQL & `@supabase/ssr`)
- **Icons**: [Lucide React](https://lucide.dev/)

## ✨ Features

### Owner / Admin Experience
- **Dashboard**: Track KPIs (total members, revenue) and monitor upcoming membership renewals.
- **Member Management**: Add new members, view detailed profiles, and manually record payments.
- **Plan Management**: Create flexible gym membership plans with specific durations and features.
- **Attendance**: Quickly search members and mark daily attendance.
- **Templates**: Build reusable Workout and Diet templates to assign to members.

### Member Experience
- **Member Dashboard**: View active membership plan, expiration date, and recent payments.
- **Workout Logs**: Log daily assigned workouts (sets, reps, weights).
- **Diet Logs**: Track daily meals and water intake against goals.
- **Progress Tracking**: Log body weight daily and view historical progress.

## 🛠️ Getting Started

### Prerequisites
- Node.js 18+ and npm installed
- A [Supabase](https://supabase.com/) account and project

### Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd GymManagement
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up Supabase Environment Variables:**
   Create a `.env.local` file in the root directory and add your development Supabase credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project-id>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
   DATABASE_URL=postgresql://postgres.<your-project-id>:<your-password>@aws-0-<region>.pooler.supabase.com:6543/postgres
   ```
   *(Never put a service-role or secret key in any `NEXT_PUBLIC_` variable.)*

4. **Run Database Migrations:**
   Apply all numbered migrations in `supabase/migrations/` to your development database:
   ```bash
   npm run db:migrate
   ```
   *(Safe to re-run — applied migrations are recorded in `public.schema_migrations`.)*

5. **Verify Row Level Security (optional, recommended after migrations):**
   Run the two-gym RLS test suite as `anon` and `authenticated` roles (all test data is rolled back automatically):
   ```bash
   npm run test:rls
   ```

6. **Start the development server:**
   ```bash
   npm run dev
   ```

7. Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## 💡 Usage flow
1. Go to `/signup` and create an account. Select **Owner** to initialize a new Gym Profile.
2. Go to `/plans` and create your first membership plan.
3. Once the setup is complete, you can start onboarding members or creating workout/diet templates!

## 📄 License
MIT License
