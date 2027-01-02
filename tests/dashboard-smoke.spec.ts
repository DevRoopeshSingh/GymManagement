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
  status: 'PASS' | 'FAIL' | 'WARN';
  detail: string;
}

const results: ControlResult[] = [];

function record(area: string, control: string, status: ControlResult['status'], detail: string) {
  results.push({ area, control, status, detail });
}

interface OwnerCredentials {
  email: string;
  password: string;
}

function loadOwnerCredentials(): OwnerCredentials {
  const envEmail = process.env.QA_OWNER_EMAIL;
  const envPassword = process.env.QA_OWNER_PASSWORD;
  if (envEmail && envPassword) {
    return { email: envEmail, password: envPassword };
  }

  // Fallback: read from gitignored QA_CREDENTIALS.md for local dev runs
  const qaFile = path.resolve(process.cwd(), 'QA_CREDENTIALS.md');
  if (fs.existsSync(qaFile)) {
    const content = fs.readFileSync(qaFile, 'utf8');
    const match = content.match(
      /\*\*FitGym Demo Alpha\*\*\s*\|\s*Owner\s*\|[^|]+\|\s*`([^`]+)`\s*\|\s*`([^`]+)`/
    );
    if (match) {
      return { email: match[1], password: match[2] };
    }
  }

  throw new Error(
    'Missing QA owner credentials. Set QA_OWNER_EMAIL and QA_OWNER_PASSWORD env vars or keep QA_CREDENTIALS.md present.'
  );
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
      const url = res.url();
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

async function loginAsOwner(page: Page, creds: OwnerCredentials) {
  await loginViaUi(page, creds, '/dashboard');
  await expect(
    page.locator('[class*="kpiCard"]').filter({ hasText: 'Total Members' }).locator('[class*="kpiValue"]')
  ).not.toHaveText('—');
}

function parseCurrency(text: string): number {
  const cleaned = text.replace(/[^\d.-]/g, '');
  return Number.parseFloat(cleaned) || 0;
}

async function getKpiValue(page: Page, label: string): Promise<string> {
  const card = page
    .locator('[class*="kpiCard"]')
    .filter({ hasText: label })
    .first();
  await expect(card).toBeVisible();
  const valueLoc = card.locator('[class*="kpiValue"]');
  await expect(valueLoc).not.toHaveText('—');
  const valueText = await valueLoc.innerText();
  return valueText.trim();
}

function getIstDateOffset(daysOffset: number): string {
  const d = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

const OWNER_NAV_ITEMS = [
  { label: 'FitGym', expectedPath: '/dashboard', isLogo: true },
  { label: 'Dashboard', expectedPath: '/dashboard', isLogo: false },
  { label: 'Members', expectedPath: '/members', isLogo: false },
  { label: 'Plans', expectedPath: '/plans', isLogo: false },
  { label: 'Attendance', expectedPath: '/attendance', isLogo: false },
  { label: 'Workouts', expectedPath: '/workout-plans', isLogo: false },
  { label: 'Diets', expectedPath: '/diet-plans', isLogo: false },
  { label: 'Invites', expectedPath: '/invites', isLogo: false },
];

test.describe('FitGym Dashboard Smoke Suite', () => {
  let creds: OwnerCredentials;
  const createdMemberIds: string[] = [];

  test.beforeAll(() => {
    creds = loadOwnerCredentials();
  });

  test.afterAll(async () => {
    // Clean up any synthetic members created during the test run
    if (createdMemberIds.length > 0) {
      const admin = getSupabaseAdmin();
      if (admin) {
        await admin.from('gym_members').delete().in('id', createdMemberIds);
      }
    }

    console.log('\n================ FITGYM SMOKE TEST SUMMARY ================');
    for (const r of results) {
      console.log(`[${r.status}] ${r.area} :: ${r.control} -> ${r.detail}`);
    }
    const fails = results.filter((r) => r.status === 'FAIL').length;
    const warns = results.filter((r) => r.status === 'WARN').length;
    const passes = results.filter((r) => r.status === 'PASS').length;
    console.log(`Totals: ${passes} PASS, ${warns} WARN, ${fails} FAIL`);
    console.log('===========================================================\n');
  });

  test('1. Header navigation routes, active states & layout (1280px & 375px)', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAsOwner(page, creds);

    const layoutFailures: string[] = [];
    const routeFailures: string[] = [];

    // Desktop layout inspection on /dashboard
    const desktopReport = await page.evaluate(() => {
      const nav = document.querySelector('nav');
      if (!nav) return { error: 'Missing <nav> element', overflows: false, issues: [] as string[], links: [] as Array<{ text: string; lines: number; width: number; height: number; clipped: boolean }> };

      const navRect = nav.getBoundingClientRect();
      const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
      const issues: string[] = [];
      const linksInfo: Array<{ text: string; lines: number; width: number; height: number; clipped: boolean }> = [];

      const navLinks = Array.from(nav.querySelectorAll('a'));
      const navButtons = Array.from(nav.querySelectorAll('button'));
      const rects = navLinks.map((el) => ({ el, text: (el.textContent || '').trim(), rect: el.getBoundingClientRect() }));

      for (const item of rects) {
        const range = document.createRange();
        const textNodes: Node[] = [];
        const walker = document.createTreeWalker(item.el, NodeFilter.SHOW_TEXT);
        let n: Node | null;
        while ((n = walker.nextNode())) {
          if (n.textContent && n.textContent.trim().length > 0) textNodes.push(n);
        }
        let lineRects = 0;
        if (textNodes.length > 0) {
          const seenTops = new Set<number>();
          for (const tn of textNodes) {
            range.selectNodeContents(tn);
            for (const cr of Array.from(range.getClientRects())) {
              if (cr.width > 1 && cr.height > 1) {
                seenTops.add(Math.round(cr.top / 4));
              }
            }
          }
          lineRects = seenTops.size;
        }
        const clipped =
          item.rect.right > navRect.right + 1 ||
          item.rect.left < navRect.left - 1 ||
          item.rect.bottom > navRect.bottom + 1;

        linksInfo.push({
          text: item.text,
          lines: lineRects,
          width: Math.round(item.rect.width),
          height: Math.round(item.rect.height),
          clipped,
        });

        if (lineRects > 1) issues.push(`Nav link "${item.text}" wrapped onto ${lineRects} lines`);
        if (clipped) issues.push(`Nav link "${item.text}" clips outside <nav> bounds`);
      }

      // Check vertical row wrapping across middle nav items (excluding logo)
      const middleLinks = rects.slice(1);
      if (middleLinks.length > 1) {
        const firstCenterY = middleLinks[0].rect.top + middleLinks[0].rect.height / 2;
        for (const item of middleLinks.slice(1)) {
          const centerY = item.rect.top + item.rect.height / 2;
          if (Math.abs(centerY - firstCenterY) > 6) {
            issues.push(`Nav link "${item.text}" wrapped to a different row (deltaY=${Math.round(centerY - firstCenterY)}px)`);
          }
        }
      }

      // Check overlap between all interactive nav items
      const interactive = [
        ...navLinks.map((el) => ({ text: (el.textContent || '').trim(), rect: el.getBoundingClientRect() })),
        ...navButtons
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          })
          .map((el) => ({ text: el.getAttribute('aria-label') || (el.textContent || '').trim(), rect: el.getBoundingClientRect() })),
      ];
      for (let i = 0; i < interactive.length; i++) {
        for (let j = i + 1; j < interactive.length; j++) {
          const a = interactive[i].rect;
          const b = interactive[j].rect;
          const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (overlapX > 2 && overlapY > 2) {
            issues.push(`Overlap between "${interactive[i].text}" and "${interactive[j].text}" (${Math.round(overlapX)}x${Math.round(overlapY)}px)`);
          }
        }
      }

      if (docOverflow) issues.push(`Document horizontal overflow at 1280px (scrollWidth=${document.documentElement.scrollWidth}, clientWidth=${document.documentElement.clientWidth})`);
      if (nav.scrollWidth > nav.clientWidth + 1) issues.push(`Navbar horizontal overflow at 1280px (scrollWidth=${nav.scrollWidth}, clientWidth=${nav.clientWidth})`);

      return {
        error: null,
        overflows: docOverflow,
        issues,
        links: linksInfo,
      };
    });

    if (desktopReport.error) layoutFailures.push(desktopReport.error);
    layoutFailures.push(...desktopReport.issues);
    record(
      'Header Layout (1280px)',
      'Nav link wrapping/clipping/overlap',
      desktopReport.issues.length === 0 ? 'PASS' : 'FAIL',
      desktopReport.issues.length === 0
        ? `All ${desktopReport.links.length} links fit on a single row with no clipping or overlap`
        : desktopReport.issues.join('; ')
    );

    // Click and verify every header route
    for (const item of OWNER_NAV_ITEMS) {
      const link = item.isLogo
        ? page.locator('nav a').filter({ hasText: 'FitGym' }).first()
        : page.locator('nav a', { hasText: new RegExp(`^${item.label}$`) }).first();

      const preCount = issues.failedResponses.length;
      await link.click();
      await page.waitForURL(`**${item.expectedPath}`, { timeout: 25_000 });
      await expect(page.locator('main h1').first()).toBeVisible();

      const bodyText = await page.locator('body').innerText();
      const isErrorPage =
        /404\s*\|\s*This page could not be found/i.test(bodyText) ||
        /This page could not be found/i.test(bodyText) ||
        /Internal Server Error/i.test(bodyText);

      const activeClassOk = item.isLogo
        ? true
        : await page
            .locator('nav a', { hasText: new RegExp(`^${item.label}$`) })
            .first()
            .evaluate((el) => /linkActive/.test(el.className));

      const newFailed = issues.failedResponses.slice(preCount);
      const ok = !isErrorPage && activeClassOk && newFailed.length === 0;
      if (!ok) {
        const reasons = [
          isErrorPage ? '404/500 page rendered' : null,
          !activeClassOk ? 'active nav state not applied' : null,
          newFailed.length > 0 ? `HTTP errors: ${newFailed.join(', ')}` : null,
        ].filter(Boolean);
        routeFailures.push(`${item.label} (${item.expectedPath}): ${reasons.join('; ')}`);
        record('Header Nav', item.label, 'FAIL', reasons.join('; '));
      } else {
        record('Header Nav', item.label, 'PASS', `Navigated to ${item.expectedPath}, active state OK`);
      }
    }

    // Also check narrow desktop (1024px) to guarantee no wrapping/clipping/overlap
    await page.setViewportSize({ width: 1024, height: 720 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('nav')).toBeVisible();
    const narrowDesktopIssues = await page.evaluate(() => {
      const nav = document.querySelector('nav');
      if (!nav) return ['Missing <nav> at 1024px'];
      const navRect = nav.getBoundingClientRect();
      const errs: string[] = [];
      const links = Array.from(nav.querySelectorAll('a'));
      const midLinks = links.slice(1);
      if (midLinks.length > 1) {
        const y0 = midLinks[0].getBoundingClientRect().top + midLinks[0].getBoundingClientRect().height / 2;
        for (const el of midLinks) {
          const r = el.getBoundingClientRect();
          const yc = r.top + r.height / 2;
          if (Math.abs(yc - y0) > 6) errs.push(`1024px: "${el.textContent?.trim()}" wrapped row`);
          if (r.right > navRect.right + 1) errs.push(`1024px: "${el.textContent?.trim()}" clipped`);
        }
      }
      if (nav.scrollWidth > nav.clientWidth + 1) {
        errs.push(`1024px: navbar overflow (${nav.scrollWidth} > ${nav.clientWidth})`);
      }
      return errs;
    });
    record(
      'Header Layout (1024px)',
      'Nav link wrapping/clipping',
      narrowDesktopIssues.length === 0 ? 'PASS' : 'FAIL',
      narrowDesktopIssues.length === 0
        ? 'All nav links stay on one line with no clipping at 1024px'
        : narrowDesktopIssues.join('; ')
    );
    layoutFailures.push(...narrowDesktopIssues);

    // Check mobile viewport (375x812)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Open navigation menu/i })).toBeVisible();

    const mobileOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    const mobileToggle = page.getByRole('button', { name: /Open navigation menu/i });
    const toggleVisible = await mobileToggle.isVisible();
    let mobileMenuIssues: string[] = [];

    if (mobileOverflow.scrollWidth > mobileOverflow.clientWidth + 1) {
      mobileMenuIssues.push(
        `Horizontal overflow at 375px (${mobileOverflow.scrollWidth} > ${mobileOverflow.clientWidth})`
      );
    }
    if (!toggleVisible) {
      mobileMenuIssues.push('Hamburger menu button not visible at 375px');
    } else {
      await mobileToggle.click();
      const menuCheck = await page.evaluate(() => {
        const menu = document.querySelector('[class*="mobileMenu"]');
        if (!menu) return ['Mobile menu container did not render after click'];
        const rect = menu.getBoundingClientRect();
        const errs: string[] = [];
        for (const label of ['Dashboard', 'Members', 'Plans', 'Attendance', 'Workouts', 'Diets', 'Invites']) {
          const link = Array.from(menu.querySelectorAll('a')).find(
            (a) => (a.textContent || '').trim() === label
          );
          if (!link) {
            errs.push(`Missing mobile link "${label}"`);
            continue;
          }
          const r = link.getBoundingClientRect();
          if (r.right > rect.right + 1 || r.width === 0 || r.height === 0) {
            errs.push(`Mobile link "${label}" clipped or hidden`);
          }
        }
        return errs;
      });
      mobileMenuIssues = [...mobileMenuIssues, ...menuCheck];
      await page.getByRole('button', { name: /Close navigation menu/i }).click();
    }

    record(
      'Header Layout (375px)',
      'Mobile menu & overflow',
      mobileMenuIssues.length === 0 ? 'PASS' : 'FAIL',
      mobileMenuIssues.length === 0
        ? 'No horizontal overflow; all 7 mobile nav links visible and unclipped'
        : mobileMenuIssues.join('; ')
    );

    expect.soft(layoutFailures, `Desktop layout issues:\n${layoutFailures.join('\n')}`).toEqual([]);
    expect.soft(routeFailures, `Route issues:\n${routeFailures.join('\n')}`).toEqual([]);
    expect.soft(mobileMenuIssues, `Mobile layout issues:\n${mobileMenuIssues.join('\n')}`).toEqual([]);
    expect.soft(issues.pageErrors, `Page errors:\n${issues.pageErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.consoleErrors, `Console errors:\n${issues.consoleErrors.join('\n')}`).toEqual([]);
    expect.soft(issues.hydrationWarnings, `Hydration warnings:\n${issues.hydrationWarnings.join('\n')}`).toEqual([]);
    expect.soft(issues.failedResponses, `Failed HTTP responses:\n${issues.failedResponses.join('\n')}`).toEqual([]);
  });

  test('2. Theme switcher applies Light, Dark, and System modes and persists across reload', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.emulateMedia({ colorScheme: 'light' });
    await loginAsOwner(page, creds);

    const lightRadio = page.getByRole('radio', { name: 'Light theme' });
    const darkRadio = page.getByRole('radio', { name: 'Dark theme' });
    const systemRadio = page.getByRole('radio', { name: 'System theme' });

    // Light
    await lightRadio.click();
    await expect(lightRadio).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 250, 252)');
    const lightState = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      pref: document.documentElement.getAttribute('data-theme-pref'),
      bg: getComputedStyle(document.body).backgroundColor,
      stored: localStorage.getItem('fitgym-theme'),
    }));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(lightRadio).toBeVisible();
    const lightAfterReload = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      pref: document.documentElement.getAttribute('data-theme-pref'),
    }));

    const lightOk =
      lightState.theme === 'light' &&
      lightState.pref === 'light' &&
      lightState.stored === 'light' &&
      lightAfterReload.theme === 'light' &&
      lightAfterReload.pref === 'light';
    record('Theme Switcher', 'Light mode + reload', lightOk ? 'PASS' : 'FAIL', JSON.stringify({ lightState, lightAfterReload }));

    // Dark
    await darkRadio.click();
    await expect(darkRadio).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(8, 10, 9)');
    const darkState = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      pref: document.documentElement.getAttribute('data-theme-pref'),
      bg: getComputedStyle(document.body).backgroundColor,
      stored: localStorage.getItem('fitgym-theme'),
    }));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(darkRadio).toBeVisible();
    const darkAfterReload = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      pref: document.documentElement.getAttribute('data-theme-pref'),
    }));

    const darkOk =
      darkState.theme === 'dark' &&
      darkState.pref === 'dark' &&
      darkState.stored === 'dark' &&
      darkState.bg !== lightState.bg &&
      darkAfterReload.theme === 'dark' &&
      darkAfterReload.pref === 'dark';
    record('Theme Switcher', 'Dark mode + reload', darkOk ? 'PASS' : 'FAIL', JSON.stringify({ darkState, darkAfterReload }));

    // System (emulated colorScheme is 'light')
    await systemRadio.click();
    await expect(systemRadio).toHaveAttribute('aria-checked', 'true');
    const sysState = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      pref: document.documentElement.getAttribute('data-theme-pref'),
      stored: localStorage.getItem('fitgym-theme'),
    }));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(systemRadio).toBeVisible();
    const sysAfterReload = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      pref: document.documentElement.getAttribute('data-theme-pref'),
    }));

    const sysOk =
      sysState.pref === 'system' &&
      sysState.theme === 'light' &&
      sysState.stored === 'system' &&
      sysAfterReload.pref === 'system' &&
      sysAfterReload.theme === 'light';
    record('Theme Switcher', 'System mode + reload', sysOk ? 'PASS' : 'FAIL', JSON.stringify({ sysState, sysAfterReload }));

    expect(lightOk, 'Light mode failed to apply or persist').toBe(true);
    expect(darkOk, 'Dark mode failed to apply or persist').toBe(true);
    expect(sysOk, 'System mode failed to apply or persist').toBe(true);
    expect.soft(issues.pageErrors).toEqual([]);
    expect.soft(issues.consoleErrors).toEqual([]);
    expect.soft(issues.hydrationWarnings).toEqual([]);
    expect.soft(issues.failedResponses).toEqual([]);
  });

  test('3. Add Member validates empty submit, creates member & updates /dashboard KPIs', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAsOwner(page, creds);

    const beforeTotal = parseCurrency(await getKpiValue(page, 'Total Members'));
    const beforeActive = parseCurrency(await getKpiValue(page, 'Active Members'));

    // Check valid HTML (no <button> nested inside <a>)
    const addMemberControl = page.locator('a, button').filter({ hasText: /^Add Member$/ }).first();
    const isNestedButtonInAnchor = await addMemberControl.evaluate((el) => {
      if (el.tagName === 'A' && el.querySelector('button')) return true;
      if (el.tagName === 'BUTTON' && el.closest('a')) return true;
      return false;
    });
    if (isNestedButtonInAnchor) {
      record('Add Member', 'HTML Semantics', 'FAIL', 'Add Member nests <button> inside <a>');
    } else {
      record('Add Member', 'HTML Semantics', 'PASS', 'No nested <button> inside <a>');
    }

    await addMemberControl.click();
    await page.waitForURL('**/members/new', { timeout: 25_000 });
    await expect(page.getByRole('heading', { name: 'Add New Member' })).toBeVisible();

    // Empty submission should be blocked by validation (wait for plans to finish loading first)
    const saveBtn = page.getByRole('button', { name: 'Save Member' });
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();
    await expect(page.getByText('Full name is required.')).toBeVisible();
    await expect(page.getByText('Phone number is required.')).toBeVisible();
    const stayedOnForm = page.url().includes('/members/new');
    record(
      'Add Member',
      'Empty submission validation',
      stayedOnForm ? 'PASS' : 'FAIL',
      stayedOnForm ? 'Inline validation blocked empty submit on /members/new' : `Navigated to ${page.url()} on empty submit`
    );

    // Fill form and create a real temporary member
    const uniqueSuffix = Date.now().toString().slice(-6);
    const testMemberName = `QA Smoke Member ${uniqueSuffix}`;
    const testMemberPhone = `+91 9000${uniqueSuffix}`;
    await page.getByLabel('Full Name').fill(testMemberName);
    await page.getByLabel('Phone Number').fill(testMemberPhone);
    const emailField = page.getByLabel(/Email/i);
    if (await emailField.count()) {
      await emailField.first().fill(`qa.smoke.${uniqueSuffix}@example.com`);
    }
    const dobField = page.getByLabel('Date of Birth');
    if (await dobField.count()) {
      await dobField.first().fill('1996-05-15');
    }
    await page.getByLabel('Start Date').fill(getIstDateOffset(0));

    await page.getByRole('button', { name: 'Save Member' }).click();
    await page.waitForURL('**/members', { timeout: 25_000 });
    await expect(page.getByText(testMemberName)).toBeVisible();

    // Verify member persisted in DB and capture id for cleanup
    const admin = getSupabaseAdmin();
    let persistedInDb = false;
    if (admin) {
      const { data } = await admin
        .from('gym_members')
        .select('id, name')
        .eq('name', testMemberName);
      if (data && data.length > 0) {
        persistedInDb = true;
        createdMemberIds.push(...data.map((m) => m.id));
      }
    }

    // Return to /dashboard and reload to verify KPI counts updated
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    const afterTotal = parseCurrency(await getKpiValue(page, 'Total Members'));
    const afterActive = parseCurrency(await getKpiValue(page, 'Active Members'));

    const kpiUpdated = afterTotal === beforeTotal + 1 && afterActive === beforeActive + 1;
    record(
      'Add Member',
      'Create & update /dashboard KPIs',
      kpiUpdated ? 'PASS' : 'FAIL',
      `DB persisted=${persistedInDb}; Total Members: ${beforeTotal} -> ${afterTotal}; Active Members: ${beforeActive} -> ${afterActive}`
    );

    expect.soft(isNestedButtonInAnchor, 'Add Member nests <button> inside <a>').toBe(false);
    expect(stayedOnForm, 'Empty Add Member form should not submit').toBe(true);
    expect(kpiUpdated, `Dashboard KPIs did not increment (Total: ${beforeTotal}->${afterTotal}, Active: ${beforeActive}->${afterActive})`).toBe(true);
    expect.soft(issues.pageErrors).toEqual([]);
    expect.soft(issues.consoleErrors).toEqual([]);
    expect.soft(issues.hydrationWarnings).toEqual([]);
    expect.soft(issues.failedResponses).toEqual([]);
  });

  test('4. Upcoming Renewals Record Payment flow (cancel safety + persist across reload)', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // Seed a temporary expiring member (expires in 2 days) directly in Demo Alpha so
    // the test works even when the existing seeded members aren't expiring this week.
    const admin = getSupabaseAdmin();
    let tempMemberName = '';
    let tempPlanPrice = 0;
    if (admin) {
      const { data: alphaGym } = await admin
        .from('gym_profiles')
        .select('gym_id')
        .eq('name', 'FitGym Demo Alpha')
        .single();
      const { data: plan } = await admin
        .from('plans')
        .select('id, name, price, duration_days')
        .eq('gym_id', alphaGym!.gym_id)
        .order('price', { ascending: true })
        .limit(1)
        .single();

      if (alphaGym && plan) {
        const suffix = Date.now().toString().slice(-6);
        tempMemberName = `QA Renewal Test ${suffix}`;
        tempPlanPrice = Number(plan.price);

        const { data: createdMember } = await admin
          .from('gym_members')
          .insert({
            gym_id: alphaGym.gym_id,
            name: tempMemberName,
            phone: `+91 9111${suffix}`,
            status: 'active',
            joined_at: getIstDateOffset(-28),
          })
          .select('id')
          .single();

        if (createdMember) {
          createdMemberIds.push(createdMember.id);
          await admin.from('memberships').insert({
            gym_id: alphaGym.gym_id,
            member_id: createdMember.id,
            plan_id: plan.id,
            start_date: getIstDateOffset(-28),
            end_date: getIstDateOffset(2),
            status: 'active',
          });
        }
      }
    }

    await loginAsOwner(page, creds);

    const beforeExpiring = parseCurrency(await getKpiValue(page, 'Expiring This Week'));
    const beforeRevenue = parseCurrency(await getKpiValue(page, 'Revenue This Month'));

    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    const rowTexts = await rows.allInnerTexts();
    record(
      'Upcoming Renewals',
      'Rows loaded',
      rowCount > 0 ? 'PASS' : 'FAIL',
      `${rowCount} row(s): ${rowTexts.map((t) => t.replace(/\s+/g, ' ').trim()).join(' | ')}`
    );

    // Prefer the temporary expiring row if wired to Supabase; otherwise fall back to first row
    const targetRow = tempMemberName && (await rows.filter({ hasText: tempMemberName }).count()) > 0
      ? rows.filter({ hasText: tempMemberName }).first()
      : rows.first();
    const targetText = (await targetRow.innerText()).replace(/\s+/g, ' ').trim();
    const recordBtn = targetRow.getByRole('button', { name: 'Record Payment' });

    await recordBtn.click();
    const dialog = page.getByRole('dialog');
    let dialogOpened = false;
    try {
      await expect(dialog).toBeVisible({ timeout: 3000 });
      dialogOpened = true;
    } catch {
      dialogOpened = false;
    }

    if (!dialogOpened) {
      record(
        'Upcoming Renewals',
        'Record Payment button',
        'FAIL',
        `Clicking "Record Payment" on "${targetText}" did not open a payment dialog`
      );
      expect(dialogOpened, 'Record Payment button did not open a dialog').toBe(true);
      return;
    }

    // Cancel must not mutate data
    const dialogText = await dialog.innerText();
    const matchesExpectedMember = tempMemberName ? dialogText.includes(tempMemberName) : true;
    record(
      'Upcoming Renewals',
      'Dialog matches member/plan',
      matchesExpectedMember ? 'PASS' : 'FAIL',
      `Dialog matched target member: ${matchesExpectedMember}`
    );

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    const afterCancelExpiring = parseCurrency(await getKpiValue(page, 'Expiring This Week'));
    const afterCancelRevenue = parseCurrency(await getKpiValue(page, 'Revenue This Month'));
    const cancelSafe =
      afterCancelExpiring === beforeExpiring &&
      afterCancelRevenue === beforeRevenue &&
      (await targetRow.isVisible());
    record(
      'Upcoming Renewals',
      'Cancel leaves data unchanged',
      cancelSafe ? 'PASS' : 'FAIL',
      `Expiring: ${beforeExpiring}->${afterCancelExpiring}, Revenue: ${beforeRevenue}->${afterCancelRevenue}`
    );

    // Complete payment and verify persistence across reload
    await recordBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirm Payment' }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    const afterPayExpiring = parseCurrency(await getKpiValue(page, 'Expiring This Week'));
    const afterPayRevenue = parseCurrency(await getKpiValue(page, 'Revenue This Month'));
    const rowStillPresent = tempMemberName
      ? (await page.locator('table tbody tr').filter({ hasText: tempMemberName }).count()) > 0
      : false;

    const paymentPersisted =
      !rowStillPresent &&
      afterPayExpiring === beforeExpiring - 1 &&
      afterPayRevenue >= beforeRevenue + tempPlanPrice;

    record(
      'Upcoming Renewals',
      'Complete payment updates table & KPIs across reload',
      paymentPersisted ? 'PASS' : 'FAIL',
      `Row removed=${!rowStillPresent}; Expiring: ${beforeExpiring}->${afterPayExpiring}; Revenue: ${beforeRevenue}->${afterPayRevenue}`
    );

    expect(matchesExpectedMember).toBe(true);
    expect(cancelSafe).toBe(true);
    expect(paymentPersisted).toBe(true);
    expect.soft(issues.pageErrors).toEqual([]);
    expect.soft(issues.consoleErrors).toEqual([]);
    expect.soft(issues.hydrationWarnings).toEqual([]);
    expect.soft(issues.failedResponses).toEqual([]);
  });

  test('5. Log out clears session and prevents Back / direct re-entry to /dashboard', async ({ page }) => {
    const issues = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await loginAsOwner(page, creds);

    await page.getByRole('button', { name: 'Log out' }).click();
    await page.waitForURL('**/login**', { timeout: 25_000 });
    await expect(page.getByRole('button', { name: 'Log In' })).toBeVisible();

    // Browser Back should not allow staying on /dashboard
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Log In' })).toBeVisible();
    const afterBackUrl = page.url();
    const blockedOnBack = afterBackUrl.includes('/login');

    // Direct navigation should redirect to /login?next=...
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Log In' })).toBeVisible();
    const afterDirectUrl = page.url();
    const blockedOnDirect = afterDirectUrl.includes('/login');

    const logoutOk = blockedOnBack && blockedOnDirect;
    record(
      'Auth / Logout',
      'Session cleared & protected route blocked',
      logoutOk ? 'PASS' : 'FAIL',
      `afterBack=${afterBackUrl}, afterDirect=${afterDirectUrl}`
    );

    expect(logoutOk).toBe(true);
    expect.soft(issues.pageErrors).toEqual([]);
    expect.soft(issues.consoleErrors).toEqual([]);
    expect.soft(issues.hydrationWarnings).toEqual([]);
    expect.soft(issues.failedResponses).toEqual([]);
  });
});
