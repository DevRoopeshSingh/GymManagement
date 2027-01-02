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

function loadAlphaCreds(role: 'Owner' | 'Trainer' | 'Member'): Creds {
  const qaFile = path.resolve(process.cwd(), 'QA_CREDENTIALS.md');
  if (fs.existsSync(qaFile)) {
    const content = fs.readFileSync(qaFile, 'utf8');
    const re = new RegExp(
      `\\*\\*FitGym Demo Alpha\\*\\*\\s*\\|\\s*${role}\\s*\\|[^|]+\\|\\s*\`([^\`]+)\`\\s*\\|\\s*\`([^\`]+)\``
    );
    const match = content.match(re);
    if (match) return { email: match[1], password: match[2] };
  }
  throw new Error(`Missing FitGym Demo Alpha ${role} credentials.`);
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

test.describe('FitGym Member Portal Smoke Suite', () => {
  let ownerCreds: Creds;
  let trainerCreds: Creds;
  let memberCreds: Creds;

  let alphaGymId: string | null = null;
  let priyaMemberId: string | null = null;
  const createdWorkoutLogIds: string[] = [];
  const createdDietLogIds: string[] = [];
  const createdProgressIds: string[] = [];

  test.beforeAll(async () => {
    ownerCreds = loadAlphaCreds('Owner');
    trainerCreds = loadAlphaCreds('Trainer');
    memberCreds = loadAlphaCreds('Member');

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: gym } = await admin
        .from('gym_profiles')
        .select('gym_id')
        .eq('name', 'FitGym Demo Alpha')
        .single();
      alphaGymId = gym?.gym_id ?? null;

      if (alphaGymId) {
        const { data: priya } = await admin
          .from('gym_members')
          .select('id')
          .eq('gym_id', alphaGymId)
          .eq('name', 'Priya Sharma')
          .single();
        priyaMemberId = priya?.id ?? null;
      }
    }
  });

  test.afterAll(async () => {
    const admin = getSupabaseAdmin();
    if (admin) {
      if (createdWorkoutLogIds.length > 0) {
        await admin.from('workout_logs').delete().in('id', createdWorkoutLogIds);
      }
      if (createdDietLogIds.length > 0) {
        await admin.from('diet_logs').delete().in('id', createdDietLogIds);
      }
      if (createdProgressIds.length > 0) {
        await admin.from('member_progress').delete().in('id', createdProgressIds);
      }
      if (alphaGymId && priyaMemberId) {
        await admin
          .from('notifications')
          .delete()
          .eq('gym_id', alphaGymId)
          .eq('type', 'payment_due')
          .ilike('body', `%[ref:${priyaMemberId}]%`);
      }
    }

    console.log('\n================ FITGYM MEMBER PORTAL SMOKE SUMMARY ================');
    for (const r of results) {
      console.log(`[${r.status}] ${r.area} :: ${r.control} -> ${r.detail}`);
    }
    const fails = results.filter((r) => r.status === 'FAIL').length;
    const passes = results.filter((r) => r.status === 'PASS').length;
    console.log(`Totals: ${passes} PASS, ${fails} FAIL`);
    console.log('====================================================================\n');
  });

  test('1. /member, /member/workouts, /member/diet, and /member/progress persist to Supabase', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginViaUi(page, memberCreds, '/member');

    const admin = getSupabaseAdmin();

    // --- /member overview & renewal request ---
    await expect(page.getByRole('heading', { name: 'Hi, Priya!' })).toBeVisible();
    await expect(page.getByText('3 Months Pro')).toBeVisible();
    await expect(page.getByText('₹4,000', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Renew Plan/i }).click();
    await expect(page.getByRole('button', { name: 'Renewal Request Pending' })).toBeVisible();

    // Idempotent duplicate safety
    const dupRes = await page.request.post('/api/member/renewal-request');
    expect(dupRes.status()).toBe(200);
    const dupJson = (await dupRes.json()) as { deduped?: boolean };
    expect(dupJson.deduped).toBe(true);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Renewal Request Pending' })).toBeVisible();
    record('Member Overview', 'Live plan/payment & renewal request', 'PASS', '3 Months Pro, ₹4,000, pending request persisted & deduped');

    // --- /member/workouts ---
    await page.goto('/member/workouts', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: "Today's Workout" })).toBeVisible();
    await expect(page.getByText(/QA Strength Starter/)).toBeVisible();
    const weightInput = page.getByLabel('Barbell Squat weight');
    await expect(weightInput).toBeVisible();
    await weightInput.fill('52.5');
    await page.getByRole('button', { name: 'Save Workout Log' }).click();
    await expect(page.getByText('Workout Logged!')).toBeVisible();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Workout Logged!')).toBeVisible();
    await page.getByRole('button', { name: 'Edit Log' }).click();
    await expect(page.getByLabel('Barbell Squat weight')).toHaveValue('52.5');
    record('Member Workouts', 'Assigned plan & log persistence', 'PASS', 'Saved Barbell Squat 52.5kg and persisted across reload');

    if (admin && priyaMemberId) {
      const { data: wl } = await admin
        .from('workout_logs')
        .select('id')
        .eq('member_id', priyaMemberId);
      if (wl) createdWorkoutLogIds.push(...wl.map((r) => r.id));
    }

    // --- /member/diet ---
    await page.goto('/member/diet', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: "Today's Diet" })).toBeVisible();
    const incWater = page.getByRole('button', { name: 'Increase water glasses' });
    await incWater.click();
    await incWater.click();
    await incWater.click();
    await expect(page.getByTestId('water-count')).toHaveText('3');
    await page.getByRole('button', { name: 'Save Daily Log' }).click();
    await expect(page.getByText('Daily Log Saved!')).toBeVisible();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Daily Log Saved!')).toBeVisible();
    await expect(page.getByText('3 /')).toBeVisible();
    record('Member Diet', 'Water intake & daily log persistence', 'PASS', 'Saved 3 glasses (750 ml) and persisted across reload');

    if (admin && priyaMemberId) {
      const { data: dl } = await admin
        .from('diet_logs')
        .select('id')
        .eq('member_id', priyaMemberId);
      if (dl) createdDietLogIds.push(...dl.map((r) => r.id));
    }

    // --- /member/progress ---
    await page.goto('/member/progress', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Progress Tracking' })).toBeVisible();

    // Empty submit inline validation
    await page.getByRole('button', { name: 'Log Progress' }).click();
    await expect(page.getByText(/Enter a valid weight in kg/i)).toBeVisible();

    const suffix = Date.now().toString().slice(-5);
    const noteText = `QA Progress ${suffix}`;
    await page.getByLabel('Weight (kg)').fill('62.5');
    await page.getByLabel('Notes (Optional)').fill(noteText);
    await page.getByRole('button', { name: 'Log Progress' }).click();

    const entryRow = page.locator('[data-progress-id]').filter({ hasText: noteText }).first();
    await expect(entryRow).toBeVisible();
    const entryId = await entryRow.getAttribute('data-progress-id');
    if (entryId) createdProgressIds.push(entryId);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-progress-id]').filter({ hasText: noteText }).first()).toContainText('62.5 kg');
    record('Member Progress', 'Validation & log persistence', 'PASS', `Logged 62.5 kg (${noteText}) and persisted`);

    expect.soft(issues.pageErrors, `Page errors:\n${issues.pageErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.consoleErrors, `Console errors:\n${issues.consoleErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.hydrationWarnings, `Hydration warnings:\n${issues.hydrationWarnings.join('\n')}`).toEqual([]);
    expect.soft(issues.failedResponses, `Failed HTTP responses:\n${issues.failedResponses.join('\n')}`).toEqual([]);
  });

  test('2. RBAC blocks unauthenticated, owner, and trainer from /member APIs', async ({ page }) => {
    // Unauthenticated
    const anonOverview = await page.request.get('/api/member/overview');
    const anonProgress = await page.request.post('/api/member/progress', { data: { weightKg: 70 } });
    expect(anonOverview.status()).toBe(401);
    expect(anonProgress.status()).toBe(401);
    record('Member RBAC', 'Unauthenticated blocked', 'PASS', `overview=${anonOverview.status()}, progress=${anonProgress.status()}`);

    // Owner blocked
    await loginViaUi(page, ownerCreds, '/dashboard');
    const ownerOverview = await page.request.get('/api/member/overview');
    const ownerRenew = await page.request.post('/api/member/renewal-request');
    const ownerWorkout = await page.request.post('/api/member/workouts', { data: { exercises: [{ name: 'X', sets: 1, reps: 1 }] } });
    const ownerDiet = await page.request.post('/api/member/diet', { data: { waterGlasses: 1 } });
    const ownerProgress = await page.request.post('/api/member/progress', { data: { weightKg: 70 } });
    expect(ownerOverview.status()).toBe(403);
    expect(ownerRenew.status()).toBe(403);
    expect(ownerWorkout.status()).toBe(403);
    expect(ownerDiet.status()).toBe(403);
    expect(ownerProgress.status()).toBe(403);
    record('Member RBAC', 'Owner blocked from member APIs', 'PASS', 'All 5 member endpoints returned 403');

    // Trainer blocked
    await page.request.post('/api/auth/logout');
    await loginViaUi(page, trainerCreds, '/trainer');
    const trainerOverview = await page.request.get('/api/member/overview');
    const trainerProgress = await page.request.post('/api/member/progress', { data: { weightKg: 70 } });
    expect(trainerOverview.status()).toBe(403);
    expect(trainerProgress.status()).toBe(403);
    record('Member RBAC', 'Trainer blocked from member APIs', 'PASS', `overview=${trainerOverview.status()}, progress=${trainerProgress.status()}`);
  });
});
