import { expect, test, type Page } from '@playwright/test';

// 本番と同じ CSP（public/_headers を scripts/serve-dist.mjs が配信時に付与）で、主要ページが違反なく動くことを確認する。

const PROBLEM = '/problems/orders-per-month/';

/** CSP 違反（securitypolicyviolation イベント・コンソールエラー）を集める */
async function watchCsp(page: Page) {
  const violations: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ((window as any).__csp ??= []).push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /content security policy|refused to/i.test(msg.text())) violations.push(msg.text());
  });
  page.on('pageerror', (err) => {
    if (/content security policy/i.test(err.message)) violations.push(err.message);
  });
  return async () => {
    const fromEvents = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
    return [...violations, ...fromEvents];
  };
}

test('配信ヘッダーに CSP とセキュリティヘッダーが付いている', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['content-security-policy']).toContain("'wasm-unsafe-eval'");
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBeTruthy();
  expect(h['permissions-policy']).toBeTruthy();
  const asset = await request.get('/favicon.svg');
  expect(asset.headers()['cache-control']).toBeUndefined();
});

test('トップ・マイページ・運営者情報・プライバシーポリシーで CSP 違反が出ない', async ({ page }) => {
  const collect = await watchCsp(page);
  for (const path of ['/', '/me/', '/about/', '/privacy/', '/courses/basics/']) {
    await page.goto(path);
    await expect(page.locator('h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
  }
  expect(await collect()).toEqual([]);
});

test('問題ページで実行と提出（Worker・wasm・データ読み込み）が CSP 違反なく動く', async ({ page }) => {
  const collect = await watchCsp(page);
  await page.goto(PROBLEM);
  const editor = page.locator('.cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(
    `SELECT TO_CHAR(ordered_at, 'YYYY-MM') AS order_month, COUNT(*) AS order_count FROM orders GROUP BY 1 ORDER BY 1`,
  );
  await page.getByRole('button', { name: '実行', exact: true }).click();
  await expect(page.getByTestId('run-result')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: '提出', exact: true }).click();
  await expect(page.getByTestId('verdict')).toHaveText('Accepted', { timeout: 30_000 });
  expect(await collect()).toEqual([]);
});

test('運営者情報とプライバシーポリシーの必須項目が載っている', async ({ page }) => {
  await page.goto('/about/');
  await expect(page.getByRole('link', { name: 'latte-y' }).first()).toHaveAttribute('href', 'https://github.com/latte-y');
  await expect(page.getByRole('heading', { name: '免責事項' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('@');
  await page.goto('/privacy/');
  await expect(page.getByRole('heading', { name: /外部送信に関する公表/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Cloudflare, Inc\./ })).toBeVisible();
  await expect(page.getByText('制定日：2026-12-10')).toBeVisible();
  await expect(page.getByRole('link', { name: /オプトアウト アドオン/ })).toBeVisible();
  const footer = page.getByRole('navigation', { name: 'サイト情報' });
  await expect(footer.getByRole('link', { name: '運営者情報' })).toHaveAttribute('href', '/about/');
  await expect(footer.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/latte-y/sqler');
});
