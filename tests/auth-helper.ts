import { expect, type Page } from '@playwright/test';

export interface LoginCreds {
  email: string;
  password: string;
}

/**
 * Logs in via /login, guards against React hydration wiping pre-hydrated inputs,
 * and retries once on a transient Supabase `fetch failed` network blip.
 */
export async function loginViaUi(
  page: Page,
  creds: LoginCreds,
  expectedPath: string
) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });

  const emailInput = page.getByLabel('Email');
  const passwordInput = page.getByLabel('Password', { exact: true });
  const submitBtn = page.getByRole('button', { name: 'Log In' });

  await expect(emailInput).toBeVisible();
  await expect(submitBtn).toBeEnabled();

  for (let attempt = 1; attempt <= 2; attempt++) {
    await emailInput.fill(creds.email);
    await passwordInput.fill(creds.password);

    // Ensure React controlled state accepted the input before submitting
    await expect(emailInput).toHaveValue(creds.email);
    await expect(passwordInput).toHaveValue(creds.password);

    await submitBtn.click();

    const outcome = await Promise.race([
      page
        .waitForURL(`**${expectedPath}`, { timeout: 25_000 })
        .then(() => 'navigated' as const)
        .catch(() => 'timeout' as const),
      page
        .getByText('fetch failed', { exact: false })
        .waitFor({ state: 'visible', timeout: 25_000 })
        .then(() => 'fetch_failed' as const)
        .catch(() => 'timeout' as const),
    ]);

    if (outcome === 'navigated') {
      await expect(page.locator('main h1').first()).toBeVisible();
      return;
    }

    if (attempt === 1) {
      await expect(submitBtn).toBeEnabled({ timeout: 5_000 }).catch(() => {});
      continue;
    }

    throw new Error(
      `Login to ${expectedPath} failed after ${attempt} attempts (last outcome: ${outcome}, url: ${page.url()})`
    );
  }
}
