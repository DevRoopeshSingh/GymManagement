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

function loadOwnerCreds(gymLabel: 'Alpha' | 'Beta'): Creds {
  const envPrefix = gymLabel === 'Alpha' ? 'QA_OWNER' : 'QA_OWNER_BETA';
  const envEmail = process.env[`${envPrefix}_EMAIL`];
  const envPassword = process.env[`${envPrefix}_PASSWORD`];
  if (envEmail && envPassword) {
    return { email: envEmail, password: envPassword };
  }

  const qaFile = path.resolve(process.cwd(), 'QA_CREDENTIALS.md');
  if (fs.existsSync(qaFile)) {
    const content = fs.readFileSync(qaFile, 'utf8');
    const re = new RegExp(
      `\\*\\*FitGym Demo ${gymLabel}\\*\\*\\s*\\|\\s*Owner\\s*\\|[^|]+\\|\\s*\`([^\`]+)\`\\s*\\|\\s*\`([^\`]+)\``
    );
    const match = content.match(re);
    if (match) return { email: match[1], password: match[2] };
  }

  throw new Error(`Missing FitGym Demo ${gymLabel} owner credentials.`);
}

interface RuntimeIssues {
  pageErrors: string[];
  consoleErrors: string[];
  hydrationWarnings: string[];
  failedResponses: string[];
}

function attachRuntimeMonitors(page: Page, ignoreUrlSubstrings: string[] = []): RuntimeIssues {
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
      const url = res.url();
      if (ignoreUrlSubstrings.some((s) => url.includes(s))) return;
      issues.failedResponses.push(`${res.status()} ${res.request().method()} ${url}`);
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

async function loginAs(page: Page, creds: Creds) {
  await loginViaUi(page, creds, '/dashboard');
}

test.describe('FitGym Plans CRUD & Tenant Isolation Smoke Suite', () => {
  let alphaCreds: Creds;
  let betaCreds: Creds;
  const createdPlanIds: string[] = [];

  test.beforeAll(() => {
    alphaCreds = loadOwnerCreds('Alpha');
    betaCreds = loadOwnerCreds('Beta');
  });

  test.afterAll(async () => {
    if (createdPlanIds.length > 0) {
      const admin = getSupabaseAdmin();
      if (admin) {
        await admin.from('plans').delete().in('id', createdPlanIds);
      }
    }

    console.log('\n================ FITGYM PLANS SMOKE SUMMARY ================');
    for (const r of results) {
      console.log(`[${r.status}] ${r.area} :: ${r.control} -> ${r.detail}`);
    }
    const fails = results.filter((r) => r.status === 'FAIL').length;
    const passes = results.filter((r) => r.status === 'PASS').length;
    console.log(`Totals: ${passes} PASS, ${fails} FAIL`);
    console.log('============================================================\n');
  });

  test('1. Create, edit, cancel-delete, delete plan with reload persistence & zero errors', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAs(page, alphaCreds);

    await page.goto('/plans', { waitUntil: 'domcontentloaded' });

    // Initial seeded plans visible (only Alpha)
    await expect(page.getByText('1 Month Basic')).toBeVisible();
    await expect(page.getByText('3 Months Pro')).toBeVisible();
    const betaLeak = await page.getByText('1 Month Standard').count();
    record(
      'Plans Load',
      'Tenant-scoped initial load',
      betaLeak === 0 ? 'PASS' : 'FAIL',
      betaLeak === 0 ? 'Only Demo Alpha plans shown' : 'Demo Beta plan leaked into Alpha view'
    );
    expect(betaLeak).toBe(0);

    // Inline validation on empty Create submit
    await page.getByRole('button', { name: 'Create Plan' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Create Plan' }).click();
    await expect(dialog.getByText('Plan name is required.')).toBeVisible();
    await expect(dialog.getByText('Enter a whole number greater than zero.')).toBeVisible();
    await expect(dialog.getByText('Enter a valid price (0 or greater).')).toBeVisible();
    record('Plans Create', 'Empty submission validation', 'PASS', 'Inline validation blocked empty submit');

    // Create plan
    const suffix = Date.now().toString().slice(-6);
    const createdName = `QA Smoke Plan ${suffix}`;
    await dialog.getByLabel('Plan Name').fill(createdName);
    await dialog.getByLabel('Duration (days)').fill('45');
    await dialog.getByLabel('Price (₹)').fill('2500');
    await dialog.getByLabel('Features (one per line)').fill('Full gym access\nSteam room');
    await dialog.getByRole('button', { name: 'Create Plan' }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    const createdCard = page.locator('[data-plan-id]').filter({ hasText: createdName }).first();
    await expect(createdCard).toBeVisible();
    const createdId = await createdCard.getAttribute('data-plan-id');
    if (createdId) createdPlanIds.push(createdId);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('1 Month Basic')).toBeVisible();
    const persistedAfterCreate = await page
      .locator('[data-plan-id]')
      .filter({ hasText: createdName })
      .count();
    record(
      'Plans Create',
      'Create persists across reload',
      persistedAfterCreate === 1 ? 'PASS' : 'FAIL',
      `id=${createdId}, visibleAfterReload=${persistedAfterCreate === 1}`
    );
    expect(persistedAfterCreate).toBe(1);

    // Edit plan
    const editedName = `QA Edited Plan ${suffix}`;
    const cardBeforeEdit = page.locator('[data-plan-id]').filter({ hasText: createdName }).first();
    await cardBeforeEdit.getByRole('button', { name: 'Edit' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Edit Plan' })).toBeVisible();
    await expect(dialog.getByLabel('Plan Name')).toHaveValue(createdName);
    await expect(dialog.getByLabel('Duration (days)')).toHaveValue('45');
    await expect(dialog.getByLabel('Price (₹)')).toHaveValue('2500');

    await dialog.getByLabel('Plan Name').fill(editedName);
    await dialog.getByLabel('Duration (days)').fill('60');
    await dialog.getByLabel('Price (₹)').fill('3200');
    await dialog.getByLabel('Features (one per line)').fill('Full gym access\nPersonal check-in');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    const editedCard = page.locator('[data-plan-id]').filter({ hasText: editedName }).first();
    await expect(editedCard).toBeVisible();
    const editedCardText = await editedCard.innerText();
    const editOk =
      editedCardText.includes('₹3,200') &&
      editedCardText.includes('60 days') &&
      editedCardText.includes('Personal check-in') &&
      !editedCardText.includes('Steam room');
    record(
      'Plans Edit',
      'Edit persists across reload',
      editOk ? 'PASS' : 'FAIL',
      `Updated price/duration/features verified=${editOk}`
    );
    expect(editOk).toBe(true);

    // Delete confirmation Cancel does not mutate
    await editedCard.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Delete Plan' })).toBeVisible();
    await expect(dialog).toContainText(editedName);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(editedCard).toBeVisible();
    record('Plans Delete', 'Cancel leaves plan intact', 'PASS', 'Cancelled delete kept card visible');

    // Confirm Delete & verify persistence across reload
    await editedCard.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete Plan' }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('1 Month Basic')).toBeVisible();
    const deletedCount = await page
      .locator('[data-plan-id]')
      .filter({ hasText: editedName })
      .count();
    record(
      'Plans Delete',
      'Delete persists across reload',
      deletedCount === 0 ? 'PASS' : 'FAIL',
      `visibleAfterReload=${deletedCount}`
    );
    expect(deletedCount).toBe(0);

    // Remove from cleanup list since already deleted
    if (createdId) {
      const idx = createdPlanIds.indexOf(createdId);
      if (idx >= 0) createdPlanIds.splice(idx, 1);
    }

    expect.soft(issues.pageErrors, `Page errors:\n${issues.pageErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.consoleErrors, `Console errors:\n${issues.consoleErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.hydrationWarnings, `Hydration warnings:\n${issues.hydrationWarnings.join('\n')}`).toEqual([]);
    expect.soft(issues.failedResponses, `Failed HTTP responses:\n${issues.failedResponses.join('\n')}`).toEqual([]);
  });

  test('2. Cross-gym isolation prevents Owner Beta from seeing or mutating Alpha plans', async ({ page }) => {
    // Seed a temporary Alpha plan via admin so we can verify Beta cannot see/edit/delete it
    const admin = getSupabaseAdmin();
    expect(admin).not.toBeNull();

    const { data: alphaGym } = await admin!
      .from('gym_profiles')
      .select('gym_id')
      .eq('name', 'FitGym Demo Alpha')
      .single();

    const suffix = Date.now().toString().slice(-6);
    const alphaOnlyName = `QA Isolated Alpha ${suffix}`;
    const { data: alphaPlan } = await admin!
      .from('plans')
      .insert({
        gym_id: alphaGym!.gym_id,
        name: alphaOnlyName,
        duration_days: 30,
        price: 1999,
        features_json: ['Alpha only'],
      })
      .select('id')
      .single();

    expect(alphaPlan?.id).toBeTruthy();
    createdPlanIds.push(alphaPlan!.id);

    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAs(page, betaCreds);

    await page.goto('/plans', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('1 Month Standard')).toBeVisible();

    const sawAlphaPlan = (await page.getByText(alphaOnlyName).count()) > 0;
    const sawBasicPlan = (await page.getByText('1 Month Basic').count()) > 0;
    const uiIsolated = !sawAlphaPlan && !sawBasicPlan;

    // Verify Beta cannot PATCH or DELETE Alpha's plan via API
    const patchRes = await page.request.patch(`/api/plans/${alphaPlan!.id}`, {
      data: { name: 'Hacked', durationDays: 1, price: 0, features: [] },
    });
    const delRes = await page.request.delete(`/api/plans/${alphaPlan!.id}`);
    const apiChecks = { patchStatus: patchRes.status(), deleteStatus: delRes.status() };

    const apiIsolated = apiChecks.patchStatus === 404 && apiChecks.deleteStatus === 404;

    record(
      'Plans Isolation',
      'Owner Beta cannot view/edit/delete Alpha plan',
      uiIsolated && apiIsolated ? 'PASS' : 'FAIL',
      `uiIsolated=${uiIsolated}, patchStatus=${apiChecks.patchStatus}, deleteStatus=${apiChecks.deleteStatus}`
    );

    expect(uiIsolated).toBe(true);
    expect(apiIsolated).toBe(true);
    expect.soft(issues.pageErrors).toEqual([]);
    expect.soft(issues.consoleErrors).toEqual([]);
    expect.soft(issues.hydrationWarnings).toEqual([]);
  });
});
