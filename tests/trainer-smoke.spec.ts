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

async function loginAs(page: Page, creds: Creds, expectedPath: string) {
  await loginViaUi(page, creds, expectedPath);
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return null;
  return createClient(url, secret, { auth: { persistSession: false } });
}

function getIstToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

test.describe('FitGym Trainer Workspace & RBAC Smoke Suite', () => {
  let ownerCreds: Creds;
  let trainerCreds: Creds;
  let memberCreds: Creds;

  test.beforeAll(() => {
    ownerCreds = loadAlphaCreds('Owner');
    trainerCreds = loadAlphaCreds('Trainer');
    memberCreds = loadAlphaCreds('Member');
  });

  test.afterAll(() => {
    console.log('\n================ FITGYM TRAINER SMOKE SUMMARY ================');
    for (const r of results) {
      console.log(`[${r.status}] ${r.area} :: ${r.control} -> ${r.detail}`);
    }
    const fails = results.filter((r) => r.status === 'FAIL').length;
    const passes = results.filter((r) => r.status === 'PASS').length;
    console.log(`Totals: ${passes} PASS, ${fails} FAIL`);
    console.log('==============================================================\n');
  });

  test('1. Trainer loads assigned members, persists across reload, valid CTA markup & navigation', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAs(page, trainerCreds, '/trainer');

    // Assigned member visible with workout plan & IST check-in status matching live DB
    const priyaRow = page.locator('[data-assigned-member-id]').filter({ hasText: 'Priya Sharma' }).first();
    await expect(priyaRow).toBeVisible();
    const priyaId = await priyaRow.getAttribute('data-assigned-member-id');
    const priyaText = await priyaRow.innerText();

    let expectedBadge = 'Not checked in';
    const admin = getSupabaseAdmin();
    if (admin && priyaId) {
      const { count } = await admin
        .from('attendance')
        .select('id', { count: 'exact', head: true })
        .eq('member_id', priyaId)
        .eq('attendance_date', getIstToday());
      expectedBadge = (count ?? 0) > 0 ? 'Checked in today' : 'Not checked in';
    }

    const hasExpectedData =
      priyaText.includes('QA Strength Starter') && priyaText.includes(expectedBadge);
    const unassignedLeaked = (await page.getByText('Ananya Rao').count()) > 0;
    const assignedCardText = await page
      .locator('[data-assigned-member-id]')
      .first()
      .innerText();
    const billingLeaked = /₹\d|Revenue|Payment/i.test(assignedCardText);

    record(
      'Trainer Assigned Members',
      'Live scoped data loaded',
      hasExpectedData && !unassignedLeaked && !billingLeaked ? 'PASS' : 'FAIL',
      `hasExpectedData=${hasExpectedData} (badge="${expectedBadge}"), unassignedLeaked=${unassignedLeaked}, billingLeaked=${billingLeaked}`
    );
    expect(hasExpectedData).toBe(true);
    expect(unassignedLeaked).toBe(false);
    expect(billingLeaked).toBe(false);

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      page.locator('[data-assigned-member-id]').filter({ hasText: 'Priya Sharma' }).first()
    ).toBeVisible();
    record('Trainer Assigned Members', 'Persists across reload', 'PASS', 'Priya Sharma remained visible after reload');

    // Valid HTML semantics (no <button> nested inside <a>)
    const workoutLink = page.getByRole('link', { name: 'Open Workout Plans' });
    const dietLink = page.getByRole('link', { name: 'Open Diet Plans' });
    const workoutNested = await workoutLink.evaluate((el) => Boolean(el.querySelector('button')));
    const dietNested = await dietLink.evaluate((el) => Boolean(el.querySelector('button')));
    record(
      'Trainer Markup',
      'No nested <button> inside <a>',
      !workoutNested && !dietNested ? 'PASS' : 'FAIL',
      `workoutNested=${workoutNested}, dietNested=${dietNested}`
    );
    expect(workoutNested).toBe(false);
    expect(dietNested).toBe(false);

    // Navigate to /workout-plans
    await workoutLink.click();
    await page.waitForURL('**/workout-plans', { timeout: 25_000 });
    await expect(page.getByRole('heading', { name: 'Workout Templates' })).toBeVisible();
    record('Trainer Nav', 'Open Workout Plans', 'PASS', 'Navigated cleanly to /workout-plans');

    // Return to /trainer and navigate to /diet-plans
    await page.goto('/trainer', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('link', { name: 'Open Diet Plans' })).toBeVisible();
    await page.getByRole('link', { name: 'Open Diet Plans' }).click();
    await page.waitForURL('**/diet-plans', { timeout: 25_000 });
    await expect(page.getByRole('heading', { name: 'Diet Templates' })).toBeVisible();
    record('Trainer Nav', 'Open Diet Plans', 'PASS', 'Navigated cleanly to /diet-plans');

    expect.soft(issues.pageErrors, `Page errors:\n${issues.pageErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.consoleErrors, `Console errors:\n${issues.consoleErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.hydrationWarnings, `Hydration warnings:\n${issues.hydrationWarnings.join('\n')}`).toEqual([]);
    expect.soft(issues.failedResponses, `Failed HTTP responses:\n${issues.failedResponses.join('\n')}`).toEqual([]);
  });

  test('2. RBAC blocks unauthenticated, owner, and member access to /trainer and /api/trainer', async ({ page }) => {
    // Unauthenticated
    await page.goto('/trainer', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login\?next=%2Ftrainer/);
    const anonApi = await page.request.get('/api/trainer');
    expect(anonApi.status()).toBe(401);
    record('Trainer RBAC', 'Unauthenticated blocked', 'PASS', `Redirected to /login; API status=${anonApi.status()}`);

    // Owner blocked from /trainer & /api/trainer
    await loginAs(page, ownerCreds, '/dashboard');
    await page.goto('/trainer', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/dashboard$/);
    const ownerApi = await page.request.get('/api/trainer');
    expect(ownerApi.status()).toBe(403);
    record('Trainer RBAC', 'Owner blocked', 'PASS', `Redirected to /dashboard; API status=${ownerApi.status()}`);

    // Log out owner, then verify Member blocked from /trainer & /api/trainer
    await page.request.post('/api/auth/logout');
    await loginAs(page, memberCreds, '/member');
    await page.goto('/trainer', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/member$/);
    const memberApi = await page.request.get('/api/trainer');
    expect(memberApi.status()).toBe(403);
    record('Trainer RBAC', 'Member blocked', 'PASS', `Redirected to /member; API status=${memberApi.status()}`);
  });
});
