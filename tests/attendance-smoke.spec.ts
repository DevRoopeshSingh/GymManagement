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

function loadAlphaCreds(role: 'Owner' | 'Trainer'): Creds {
  const envPrefix = role === 'Owner' ? 'QA_OWNER' : 'QA_TRAINER';
  const envEmail = process.env[`${envPrefix}_EMAIL`];
  const envPassword = process.env[`${envPrefix}_PASSWORD`];
  if (envEmail && envPassword) {
    return { email: envEmail, password: envPassword };
  }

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

function getIstToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

async function loginAs(page: Page, creds: Creds, expectedPath: string) {
  await loginViaUi(page, creds, expectedPath);
}

test.describe('FitGym Attendance Smoke Suite', () => {
  let ownerCreds: Creds;
  let trainerCreds: Creds;
  let restoreTargetMemberId: string | null = null;
  let restoreInitialPresent = false;
  let testGymId: string | null = null;

  test.beforeAll(() => {
    ownerCreds = loadAlphaCreds('Owner');
    trainerCreds = loadAlphaCreds('Trainer');
  });

  test.afterAll(async () => {
    // Restore Ananya Rao's original attendance state for today
    if (restoreTargetMemberId && testGymId && !restoreInitialPresent) {
      const admin = getSupabaseAdmin();
      if (admin) {
        await admin
          .from('attendance')
          .delete()
          .eq('gym_id', testGymId)
          .eq('member_id', restoreTargetMemberId)
          .eq('attendance_date', getIstToday());
      }
    }

    console.log('\n================ FITGYM ATTENDANCE SMOKE SUMMARY ================');
    for (const r of results) {
      console.log(`[${r.status}] ${r.area} :: ${r.control} -> ${r.detail}`);
    }
    const fails = results.filter((r) => r.status === 'FAIL').length;
    const passes = results.filter((r) => r.status === 'PASS').length;
    console.log(`Totals: ${passes} PASS, ${fails} FAIL`);
    console.log('=================================================================\n');
  });

  test('1. Mark present, dedupe check, reload persistence, search & reset', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAs(page, ownerCreds, '/dashboard');

    await page.goto('/attendance', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Mark Attendance' })).toBeVisible();

    // Real seeded Demo Alpha members loaded (not hardcoded Rahul/Amit)
    const priyaRow = page.locator('[data-member-id]').filter({ hasText: 'Priya Sharma' }).first();
    const ananyaRow = page.locator('[data-member-id]').filter({ hasText: 'Ananya Rao (Pre-Signup)' }).first();
    await expect(priyaRow).toBeVisible();
    await expect(ananyaRow).toBeVisible();

    const targetId = await ananyaRow.getAttribute('data-member-id');
    expect(targetId).toBeTruthy();
    restoreTargetMemberId = targetId;

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: alphaGym } = await admin
        .from('gym_profiles')
        .select('gym_id')
        .eq('name', 'FitGym Demo Alpha')
        .single();
      testGymId = alphaGym?.gym_id ?? null;

      if (testGymId) {
        const { count } = await admin
          .from('attendance')
          .select('id', { count: 'exact', head: true })
          .eq('gym_id', testGymId)
          .eq('member_id', targetId!)
          .eq('attendance_date', getIstToday());
        restoreInitialPresent = (count ?? 0) > 0;
      }
    }

    const noMockNames = (await page.getByText('Rahul Sharma').count()) === 0;
    record(
      'Attendance Load',
      'Live Supabase members rendered',
      noMockNames ? 'PASS' : 'FAIL',
      noMockNames ? 'Loaded Priya Sharma & Ananya Rao from Supabase' : 'Mock member Rahul Sharma still visible'
    );
    expect(noMockNames).toBe(true);

    // Search filter empty state
    const searchInput = page.getByLabel('Search members');
    await searchInput.fill('NoSuchMemberXYZ');
    await expect(page.getByText('No members found.')).toBeVisible();
    await searchInput.fill('');
    await expect(ananyaRow).toBeVisible();
    record('Attendance Search', 'Filter & empty state', 'PASS', 'Search filters cleanly and restores list');

    // Mark Ananya Rao present (if not already present)
    if (!restoreInitialPresent) {
      await ananyaRow.getByRole('button', { name: 'Mark Present' }).click();
      await expect(ananyaRow.getByRole('button', { name: /Marked Present/i })).toBeVisible();
    }

    // Idempotent API duplicate safety check: calling present=true again must NOT insert a duplicate row
    const dedupeRes = await page.request.post('/api/attendance', {
      data: { memberId: targetId, present: true },
    });
    expect(dedupeRes.status()).toBe(200);
    const dedupeJson = (await dedupeRes.json()) as { deduped?: boolean; isPresent?: boolean };
    expect(dedupeJson.isPresent).toBe(true);
    expect(dedupeJson.deduped).toBe(true);

    if (admin && testGymId) {
      const { count } = await admin
        .from('attendance')
        .select('id', { count: 'exact', head: true })
        .eq('gym_id', testGymId)
        .eq('member_id', targetId!)
        .eq('attendance_date', getIstToday());
      record(
        'Attendance Dedupe',
        'Single row per member per IST date',
        count === 1 ? 'PASS' : 'FAIL',
        `deduped=${dedupeJson.deduped}, dbRowCount=${count}`
      );
      expect(count).toBe(1);
    }

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    const ananyaAfterReload = page.locator('[data-member-id]').filter({ hasText: 'Ananya Rao (Pre-Signup)' }).first();
    await expect(ananyaAfterReload.getByRole('button', { name: /Marked Present/i })).toBeVisible();
    record('Attendance Persist', 'Marked present survives reload', 'PASS', 'Ananya Rao remained Marked Present after reload');

    // Reset back to unmarked & confirm persistence across reload
    if (!restoreInitialPresent) {
      await ananyaAfterReload.getByRole('button', { name: /Marked Present/i }).click();
      await expect(ananyaAfterReload.getByRole('button', { name: 'Mark Present' })).toBeVisible();
      await page.reload({ waitUntil: 'domcontentloaded' });
      const ananyaAfterReset = page.locator('[data-member-id]').filter({ hasText: 'Ananya Rao (Pre-Signup)' }).first();
      await expect(ananyaAfterReset.getByRole('button', { name: 'Mark Present' })).toBeVisible();
      record('Attendance Toggle', 'Unmark persists across reload', 'PASS', 'Reset back to Mark Present and persisted');
    }

    expect.soft(issues.pageErrors, `Page errors:\n${issues.pageErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.consoleErrors, `Console errors:\n${issues.consoleErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.hydrationWarnings, `Hydration warnings:\n${issues.hydrationWarnings.join('\n')}`).toEqual([]);
    expect.soft(issues.failedResponses, `Failed HTTP responses:\n${issues.failedResponses.join('\n')}`).toEqual([]);
  });

  test('2. Trainer can read assigned attendance via API but cannot mark (403)', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await loginAs(page, trainerCreds, '/trainer');

    const getRes = await page.request.get('/api/attendance');
    expect(getRes.status()).toBe(200);
    const getBody = (await getRes.json()) as {
      canMark?: boolean;
      members?: Array<{ id: string; name: string }>;
    };
    const names = (getBody.members ?? []).map((m) => m.name);
    const seesOnlyAssigned = names.includes('Priya Sharma') && !names.includes('Ananya Rao (Pre-Signup)');
    expect(getBody.canMark).toBe(false);
    expect(seesOnlyAssigned).toBe(true);

    const postRes = await page.request.post('/api/attendance', {
      data: { memberId: getBody.members![0].id, present: false },
    });
    expect(postRes.status()).toBe(403);

    record(
      'Attendance RBAC',
      'Trainer read-only & assigned-only',
      seesOnlyAssigned && postRes.status() === 403 ? 'PASS' : 'FAIL',
      `GET status=${getRes.status()}, members=[${names.join(', ')}], POST status=${postRes.status()}`
    );

    expect.soft(issues.pageErrors).toEqual([]);
    expect.soft(issues.consoleErrors).toEqual([]);
    expect.soft(issues.hydrationWarnings).toEqual([]);
  });
});
