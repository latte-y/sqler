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
  // ハッシュの付かないファイルは長期キャッシュにしない（Cloudflare は max-age=0 の既定値を付ける）
  expect(asset.headers()['cache-control'] ?? '').not.toContain('immutable');
});

test('トップ・マイページ・運営者情報・プライバシーポリシーで CSP 違反が出ない', async ({ page }) => {
  const collect = await watchCsp(page);
  for (const path of ['/', '/me/', '/about/', '/privacy/', '/licenses/', '/courses/basics/']) {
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
  await expect(page.getByText('sqler 運営者（個人）が運営しています。')).toBeVisible();
  await expect(page.getByRole('heading', { name: '免責事項' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('@');
  await page.goto('/privacy/');
  await expect(page.getByRole('heading', { name: /外部送信に関する公表/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Cloudflare, Inc\./ })).toBeVisible();
  await expect(page.getByText('制定日：2026-12-11')).toBeVisible();
  await expect(page.getByRole('link', { name: /オプトアウト アドオン/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /お問い合わせで受け取る情報/ })).toBeVisible();
  const footer = page.getByRole('navigation', { name: 'サイト情報' });
  await expect(footer.getByRole('link', { name: '運営者情報' })).toHaveAttribute('href', '/about/');
  // 運営者の個人アカウントにはリンクしない
  for (const path of ['/about/', '/privacy/']) {
    await page.goto(path);
    await expect(page.locator('a[href*="github.com/latte-y"]')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('latte-y');
  }
});

test('ライセンス一覧に、配布している主なソフトウェアの著作権表示が載っている', async ({ page, request }) => {
  await page.goto('/licenses/');
  await expect(page.getByText('PostgreSQL Community Association of Canada').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /全文の一覧/ })).toHaveAttribute('href', '/licenses/third-party.txt');
  const res = await request.get('/licenses/third-party.txt');
  expect(res.ok()).toBe(true);
  const text = await res.text();
  for (const s of [
    '@electric-sql/pglite',
    'react-dom',
    '@codemirror/view',
    'PostgreSQL Global Development Group',
    'Unicode, Inc.',
    'Permission is hereby granted, free of charge',
  ]) {
    expect(text).toContain(s);
  }
});

// 外部送信（GA4 など）を行うページには、公表ページへの見えるリンクが必要（総務省 外部送信規律 FAQ 問3-11）
for (const [label, width] of [
  ['広い画面', 1440],
  ['スマホ', 375],
] as const) {
  test(`問題ページ（${label}）でプライバシーポリシーへのリンクが見える`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(PROBLEM);
    await expect(page.getByRole('link', { name: 'プライバシーポリシー' }).filter({ visible: true })).toHaveCount(1);
  });
}
