import { test, expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { loginViaUi } from './auth-helper';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

interface ControlResult {
  area: string;
  control: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const results: ControlResult[] = [];

function record(area: string, control: string, status: ControlResult['status'], detail: string) {
  results.push({ area, control, status, detail });
}

interface Creds {
  email: string;
  password: string;
}

function loadCreds(gym: 'Alpha' | 'Beta', role: 'Owner' | 'Trainer' | 'Member'): Creds {
  const qaFile = path.resolve(process.cwd(), 'QA_CREDENTIALS.md');
  if (fs.existsSync(qaFile)) {
    const content = fs.readFileSync(qaFile, 'utf8');
    const re = new RegExp(
      `\\*\\*FitGym Demo ${gym}\\*\\*\\s*\\|\\s*${role}\\s*\\|[^|]+\\|\\s*\`([^\`]+)\`\\s*\\|\\s*\`([^\`]+)\``
    );
    const match = content.match(re);
    if (match) return { email: match[1], password: match[2] };
  }
  throw new Error(`Missing FitGym Demo ${gym} ${role} credentials.`);
}

interface RuntimeIssues {
  pageErrors: string[];
  consoleErrors: string[];
  hydrationWarnings: string[];
  failedResponses: string[];
}

function attachRuntimeMonitors(page: Page): RuntimeIssues {
  const issues: RuntimeIssues = {
    pageErrors: [],
    consoleErrors: [],
    hydrationWarnings: [],
    failedResponses: [],
  };

  page.on('pageerror', (err) => {
    issues.pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    const text = msg.text();
    const lower = text.toLowerCase();
    const isHydration =
      lower.includes('hydration') ||
      lower.includes('did not match') ||
      lower.includes('text content does not match') ||
      lower.includes('cannot be a descendant of') ||
      lower.includes('nested inside');

    if (isHydration) {
      issues.hydrationWarnings.push(`[${msg.type()}] ${text}`);
    } else if (msg.type() === 'error') {
      issues.consoleErrors.push(text);
    }
  });

  page.on('response', (res) => {
    if (res.status() >= 400) {
      issues.failedResponses.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  return issues;
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return null;
  return createClient(url, secret, { auth: { persistSession: false } });
}

test.describe('FitGym Workout & Diet Templates CRUD + Assignments Smoke Suite', () => {
  let trainerAlpha: Creds;
  let ownerBeta: Creds;
  let memberAlpha: Creds;

  const createdWorkoutIds: string[] = [];
  const createdDietIds: string[] = [];
  let originalWorkoutPlanId: string | null = null;
  let originalAssignmentId: string | null = null;
  let priyaMemberId: string | null = null;
  let alphaGymId: string | null = null;

  test.beforeAll(async () => {
    trainerAlpha = loadCreds('Alpha', 'Trainer');
    ownerBeta = loadCreds('Beta', 'Owner');
    memberAlpha = loadCreds('Alpha', 'Member');

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: alphaGym } = await admin
        .from('gym_profiles')
        .select('gym_id')
        .eq('name', 'FitGym Demo Alpha')
        .single();
      alphaGymId = alphaGym?.gym_id ?? null;

      if (alphaGymId) {
        const { data: priya } = await admin
          .from('gym_members')
          .select('id')
          .eq('gym_id', alphaGymId)
          .eq('name', 'Priya Sharma')
          .single();
        priyaMemberId = priya?.id ?? null;

        const { data: starter } = await admin
          .from('workout_plans')
          .select('id')
          .eq('gym_id', alphaGymId)
          .eq('name', 'QA Strength Starter')
          .maybeSingle();
        originalWorkoutPlanId = starter?.id ?? null;

        if (priyaMemberId && originalWorkoutPlanId) {
          const { data: origAssign } = await admin
            .from('assigned_workout_plans')
            .select('id')
            .eq('gym_id', alphaGymId)
            .eq('member_id', priyaMemberId)
            .eq('workout_plan_id', originalWorkoutPlanId)
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle();
          originalAssignmentId = origAssign?.id ?? null;
        }
      }
    }
  });

  test.afterAll(async () => {
    const admin = getSupabaseAdmin();
    if (admin) {
      // Delete any synthetic workout/diet templates created during tests
      if (createdWorkoutIds.length > 0) {
        await admin.from('workout_plans').delete().in('id', createdWorkoutIds);
      }
      if (createdDietIds.length > 0) {
        await admin.from('diet_plans').delete().in('id', createdDietIds);
      }
      // Idempotently restore Priya Sharma's exact original workout assignment row (no duplicates)
      if (alphaGymId && priyaMemberId && originalAssignmentId) {
        await admin
          .from('assigned_workout_plans')
          .delete()
          .eq('gym_id', alphaGymId)
          .eq('member_id', priyaMemberId)
          .neq('id', originalAssignmentId);
        await admin
          .from('assigned_workout_plans')
          .update({ is_active: true })
          .eq('id', originalAssignmentId);
      }
    }

    console.log('\n================ FITGYM TEMPLATES SMOKE SUMMARY ================');
    for (const r of results) {
      console.log(`[${r.status}] ${r.area} :: ${r.control} -> ${r.detail}`);
    }
    const fails = results.filter((r) => r.status === 'FAIL').length;
    const passes = results.filter((r) => r.status === 'PASS').length;
    console.log(`Totals: ${passes} PASS, ${fails} FAIL`);
    console.log('================================================================\n');
  });

  test('1. Workout plans CRUD, assign to Priya Sharma, verify on /trainer & delete', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginViaUi(page, trainerAlpha, '/trainer');

    await page.goto('/workout-plans', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Workout Templates' })).toBeVisible();
    await expect(page.getByText('QA Strength Starter')).toBeVisible();
    const mockGone = (await page.getByText('Full Body Fundamentals').count()) === 0;
    record(
      'Workout Plans Load',
      'Live Supabase templates loaded',
      mockGone ? 'PASS' : 'FAIL',
      mockGone ? 'Loaded QA Strength Starter without mock rows' : 'Mock template still present'
    );
    expect(mockGone).toBe(true);

    // Inline validation on empty submit
    await page.getByRole('button', { name: 'Create Workout Plan' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Create Template' }).click();
    await expect(dialog.getByText('Template name is required.')).toBeVisible();
    record('Workout Plans Create', 'Empty submit validation', 'PASS', 'Inline validation blocked empty submit');

    // Create workout plan
    const suffix = Date.now().toString().slice(-6);
    const createdName = `QA Smoke Workout ${suffix}`;
    const editedName = `QA Edited Workout ${suffix}`;
    await dialog.getByLabel('Template Name').fill(createdName);
    await dialog.getByLabel('Difficulty Level').selectOption('intermediate');
    await dialog.getByLabel(/Schedule/).fill('Monday: Bench Press 3x8, Rows 3x10\nWednesday: Squats 3x8, Plank 3x60s');
    await dialog.getByRole('button', { name: 'Create Template' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    const createdCard = page.locator('[data-workout-plan-id]').filter({ hasText: createdName }).first();
    await expect(createdCard).toBeVisible();
    const workoutId = await createdCard.getAttribute('data-workout-plan-id');
    if (workoutId) createdWorkoutIds.push(workoutId);

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-workout-plan-id]').filter({ hasText: createdName }).first()).toBeVisible();
    record('Workout Plans Create', 'Create persists across reload', 'PASS', `id=${workoutId}`);

    // Edit workout plan
    await page.locator('[data-workout-plan-id]').filter({ hasText: createdName }).first().getByRole('button', { name: 'Edit' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Template Name').fill(editedName);
    await dialog.getByLabel('Difficulty Level').selectOption('advanced');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    const editedCard = page.locator('[data-workout-plan-id]').filter({ hasText: editedName }).first();
    await expect(editedCard).toBeVisible();
    await expect(editedCard).toContainText('Advanced');
    record('Workout Plans Edit', 'Edit persists across reload', 'PASS', `Renamed to ${editedName} (Advanced)`);

    // Assign to Priya Sharma (verify unassigned Ananya Rao is NOT in trainer's dropdown)
    await editedCard.getByRole('button', { name: 'Assign to Member' }).click();
    await expect(dialog).toBeVisible();
    const optionsText = await dialog.getByLabel('Select Member').innerText();
    expect(optionsText).toContain('Priya Sharma');
    expect(optionsText).not.toContain('Ananya Rao');
    await dialog.getByRole('button', { name: 'Assign Plan' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    record('Workout Plans Assign', 'Assigned to Priya Sharma only', 'PASS', 'Trainer dropdown excluded unassigned member');

    // Verify assigned workout plan shows up on /trainer across reload
    await page.goto('/trainer', { waitUntil: 'domcontentloaded' });
    const priyaRow = page.locator('[data-assigned-member-id]').filter({ hasText: 'Priya Sharma' }).first();
    await expect(priyaRow).toContainText(editedName);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-assigned-member-id]').filter({ hasText: 'Priya Sharma' }).first()).toContainText(editedName);
    record('Trainer Sync', 'Assigned workout shown on /trainer', 'PASS', `${editedName} visible after reload`);

    // Re-assign original QA Strength Starter back to Priya Sharma
    await page.goto('/workout-plans', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-workout-plan-id]').filter({ hasText: 'QA Strength Starter' }).first().getByRole('button', { name: 'Assign to Member' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Assign Plan' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    // Cancel delete leaves template intact, then confirm delete persists across reload
    const cardToDelete = page.locator('[data-workout-plan-id]').filter({ hasText: editedName }).first();
    await cardToDelete.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(cardToDelete).toBeVisible();

    await cardToDelete.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete Template' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('QA Strength Starter')).toBeVisible();
    const deletedCount = await page.locator('[data-workout-plan-id]').filter({ hasText: editedName }).count();
    expect(deletedCount).toBe(0);
    record('Workout Plans Delete', 'Cancel & delete persist across reload', 'PASS', 'Deleted cleanly');

    if (workoutId) {
      const i = createdWorkoutIds.indexOf(workoutId);
      if (i >= 0) createdWorkoutIds.splice(i, 1);
    }

    expect.soft(issues.pageErrors).toEqual([]);
    expect.soft(issues.consoleErrors).toEqual([]);
    expect.soft(issues.hydrationWarnings).toEqual([]);
    expect.soft(issues.failedResponses).toEqual([]);
  });

  test('2. Diet plans CRUD, assign to Priya Sharma, verify on /trainer & delete', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginViaUi(page, trainerAlpha, '/trainer');

    await page.goto('/diet-plans', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Diet Templates' })).toBeVisible();

    // Inline validation on empty submit
    await page.getByRole('button', { name: 'Create Diet Plan' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Create Template' }).click();
    await expect(dialog.getByText('Template name is required.')).toBeVisible();
    record('Diet Plans Create', 'Empty submit validation', 'PASS', 'Inline validation blocked empty submit');

    // Create diet plan
    const suffix = Date.now().toString().slice(-6);
    const createdName = `QA Smoke Diet ${suffix}`;
    const editedName = `QA Edited Diet ${suffix}`;
    await dialog.getByLabel('Template Name').fill(createdName);
    await dialog.getByLabel('Goal').selectOption('muscle_gain');
    await dialog.getByLabel('Calories (kcal)').fill('2600');
    await dialog.getByLabel('Protein (g)').fill('170');
    await dialog.getByLabel('Carbs (g)').fill('280');
    await dialog.getByLabel('Fat (g)').fill('75');
    await dialog.getByLabel(/Meals/).fill('Breakfast: Oats, Eggs\nLunch: Chicken, Rice, Broccoli');
    await dialog.getByRole('button', { name: 'Create Template' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    const createdCard = page.locator('[data-diet-plan-id]').filter({ hasText: createdName }).first();
    await expect(createdCard).toBeVisible();
    const dietId = await createdCard.getAttribute('data-diet-plan-id');
    if (dietId) createdDietIds.push(dietId);

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-diet-plan-id]').filter({ hasText: createdName }).first()).toBeVisible();
    record('Diet Plans Create', 'Create persists across reload', 'PASS', `id=${dietId}`);

    // Edit diet plan
    await page.locator('[data-diet-plan-id]').filter({ hasText: createdName }).first().getByRole('button', { name: 'Edit' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Template Name').fill(editedName);
    await dialog.getByLabel('Calories (kcal)').fill('2200');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    const editedCard = page.locator('[data-diet-plan-id]').filter({ hasText: editedName }).first();
    await expect(editedCard).toBeVisible();
    await expect(editedCard).toContainText('2200 kcal');
    record('Diet Plans Edit', 'Edit persists across reload', 'PASS', `Renamed to ${editedName} (2200 kcal)`);

    // Assign to Priya Sharma
    await editedCard.getByRole('button', { name: 'Assign to Member' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Assign Plan' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    record('Diet Plans Assign', 'Assigned to Priya Sharma', 'PASS', `Assigned ${editedName}`);

    // Verify assigned diet plan shows up on /trainer across reload
    await page.goto('/trainer', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-assigned-member-id]').filter({ hasText: 'Priya Sharma' }).first()).toContainText(editedName);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-assigned-member-id]').filter({ hasText: 'Priya Sharma' }).first()).toContainText(editedName);
    record('Trainer Sync', 'Assigned diet shown on /trainer', 'PASS', `${editedName} visible after reload`);

    // Delete diet template (cascades assignment cleanly)
    await page.goto('/diet-plans', { waitUntil: 'domcontentloaded' });
    const cardToDelete = page.locator('[data-diet-plan-id]').filter({ hasText: editedName }).first();
    await cardToDelete.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete Template' }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    const deletedCount = await page.locator('[data-diet-plan-id]').filter({ hasText: editedName }).count();
    expect(deletedCount).toBe(0);
    record('Diet Plans Delete', 'Delete persists across reload', 'PASS', 'Deleted cleanly');

    if (dietId) {
      const i = createdDietIds.indexOf(dietId);
      if (i >= 0) createdDietIds.splice(i, 1);
    }

    expect.soft(issues.pageErrors).toEqual([]);
    expect.soft(issues.consoleErrors).toEqual([]);
    expect.soft(issues.hydrationWarnings).toEqual([]);
    expect.soft(issues.failedResponses).toEqual([]);
  });

  test('3. Cross-gym & member RBAC isolate workout and diet template APIs', async ({ page }) => {
    // Owner Beta cannot see or mutate Alpha's QA Strength Starter
    await loginViaUi(page, ownerBeta, '/dashboard');
    const betaWpGet = await page.request.get('/api/workout-plans');
    expect(betaWpGet.status()).toBe(200);
    const betaWpBody = (await betaWpGet.json()) as { plans?: Array<{ name: string }> };
    expect((betaWpBody.plans ?? []).some((p) => p.name === 'QA Strength Starter')).toBe(false);

    if (originalWorkoutPlanId) {
      const betaPatch = await page.request.patch(`/api/workout-plans/${originalWorkoutPlanId}`, {
        data: { name: 'Hacked', level: 'beginner', days: [{ day: 'Mon', exercises: ['X'] }] },
      });
      const betaDel = await page.request.delete(`/api/workout-plans/${originalWorkoutPlanId}`);
      expect(betaPatch.status()).toBe(404);
      expect(betaDel.status()).toBe(404);
    }
    record('Templates Isolation', 'Owner Beta isolated from Alpha', 'PASS', 'GET excluded Alpha; PATCH/DELETE returned 404');

    // Member cannot access staff template APIs
    await page.request.post('/api/auth/logout');
    await loginViaUi(page, memberAlpha, '/member');
    const memWp = await page.request.get('/api/workout-plans');
    const memDp = await page.request.get('/api/diet-plans');
    expect(memWp.status()).toBe(403);
    expect(memDp.status()).toBe(403);
    record('Templates RBAC', 'Member blocked from staff APIs', 'PASS', `workout=${memWp.status()}, diet=${memDp.status()}`);
  });
});
