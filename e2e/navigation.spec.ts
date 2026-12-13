import { expect, test, type Page } from '@playwright/test';

const LAST_BASICS = '/problems/orders-per-month/';
const FIRST_JOIN_TITLE = '注文件数';
const FIRST_JOIN = '/problems/order-count-per-user/';

/** SQL を入力して「提出」する（進捗に記録される） */
async function submitSql(page: Page, sql: string) {
  const editor = page.locator('.cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(sql);
  await page.getByRole('button', { name: '提出', exact: true }).click();
}

test.describe('問題ナビ（PC 幅）', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('不正解・正解でナビの状態と件数がリロードなしに更新され、次の問題へ進める', async ({ page }) => {
    await page.goto(LAST_BASICS);
    const nav = page.getByRole('complementary', { name: '問題一覧' });
    // 問題数は増えていくので、件数の表示があることだけを確かめる
    await expect(nav.getByText(/全 \d+ 問/)).toBeVisible();
    const current = nav.locator('a[aria-current="page"]');
    await expect(current).toHaveCount(1);
    await expect(current).toContainText('未着手');
    await expect(nav.getByTestId('count-untouched')).toHaveText(/未着手 \d+/);
    const total = Number((await nav.getByTestId('count-untouched').innerText()).match(/\d+/)![0]);

    // 不正解
    await submitSql(page, 'SELECT 1');
    // 不正解のときだけ「期待する結果」の見出しが出る
    await expect(page.getByRole('heading', { name: '期待する結果' })).toBeVisible({ timeout: 30_000 });
    await expect(current).toContainText('不正解');
    await expect(nav.getByTestId('count-attempted')).toHaveText('不正解 1');
    await expect(nav.getByTestId('count-untouched')).toHaveText(`未着手 ${total - 1}`);

    // 正解
    await submitSql(
      page,
      `SELECT TO_CHAR(ordered_at, 'YYYY-MM') AS order_month, COUNT(*) AS order_count
       FROM orders GROUP BY TO_CHAR(ordered_at, 'YYYY-MM') ORDER BY order_month`,
    );
    await expect(page.getByTestId('verdict')).toHaveText('Accepted', { timeout: 30_000 });
    await expect(current.locator('[data-status="solved"]')).toHaveCount(1);
    await expect(nav.getByTestId('count-solved')).toHaveText('正解 1');
    await expect(nav.getByTestId('count-attempted')).toHaveText('不正解 0');

    // コースをまたぐ次の問題（最後の basics → 最初の join）
    const cta = page.getByTestId('next-cta').getByRole('link', { name: /次の問題へ/ });
    await expect(cta).toHaveAttribute('href', FIRST_JOIN);
    await cta.click();
    await expect(page).toHaveURL(new RegExp(FIRST_JOIN));
    await expect(page.getByRole('complementary', { name: '問題一覧' }).locator('a[aria-current="page"]')).toContainText(
      FIRST_JOIN_TITLE,
    );
  });

  test('下部の前後リンクもコースをまたぐ', async ({ page }) => {
    await page.goto(FIRST_JOIN);
    await expect(page.getByRole('navigation', { name: '前後の問題' }).getByRole('link', { name: /前の問題/ })).toHaveAttribute(
      'href',
      LAST_BASICS,
    );
  });
});

test.describe('IDE レイアウト（PC 幅）', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('ページ全体はスクロールせず、問題ナビは折りたたんで状態が保存される', async ({ page }) => {
    await page.goto(LAST_BASICS);
    const overflow = await page.evaluate(() => document.body.getBoundingClientRect().height - window.innerHeight);
    expect(overflow).toBeLessThanOrEqual(1);

    const nav = page.locator('#problem-nav');
    const wide = (await nav.boundingBox())!.width;
    expect(wide).toBeGreaterThan(250);
    // ハイドレーションが済む前のクリックは効かないので、済むまで待つ
    const hydrated = () => expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    await hydrated();
    await page.getByTestId('nav-collapse').click();
    await expect.poll(async () => (await nav.boundingBox())!.width).toBeLessThan(60);
    await page.reload();
    await expect.poll(async () => (await nav.boundingBox())!.width).toBeLessThan(60);
    await hydrated();
    await page.getByRole('button', { name: '問題一覧を開く' }).click();
    await expect.poll(async () => (await nav.boundingBox())!.width).toBeGreaterThan(250);
  });

  test('問題と解説のタブは両方 HTML に含まれ、切り替えられる', async ({ page }) => {
    await page.goto(LAST_BASICS);
    const explain = page.locator('#panel-explain');
    await expect(explain).toHaveCount(1);
    await expect(explain).toBeHidden();
    await expect(page.locator('#panel-problem')).toBeVisible();
    await page.getByRole('tab', { name: '解説' }).click();
    await expect(explain).toBeVisible();
    await expect(page.locator('#panel-problem')).toBeHidden();
    await expect(page.getByRole('tab', { name: '解説' })).toHaveAttribute('aria-selected', 'true');
  });

  test('コンソールのタブは実行・提出で自動的に切り替わる', async ({ page }) => {
    await page.goto(LAST_BASICS);
    await expect(page.getByRole('tab', { name: 'テストケース' })).toHaveAttribute('aria-selected', 'true');
    await submitSql(page, 'SELECT 1');
    await expect(page.getByRole('tab', { name: /提出結果/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('verdict')).toHaveText('Wrong Answer', { timeout: 30_000 });
    await page.getByRole('button', { name: '実行', exact: true }).click();
    await expect(page.getByRole('tab', { name: '実行結果' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('run-result')).toBeVisible({ timeout: 30_000 });
  });
});

test('狭い画面ではドロワーを開いて Esc で閉じられる', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await page.goto(LAST_BASICS);
  const button = page.getByRole('button', { name: /問題一覧（\d+ \/ \d+ 正解）/ });
  await expect(button).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // ハイドレーションが済む前のクリックは効かないので、済むまで待つ
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button.click();
  const dialog = page.getByRole('dialog', { name: '問題一覧' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.getByRole('button', { name: '閉じる' })).toBeFocused();
  await expect(dialog.locator('a[aria-current="page"]')).toBeInViewport();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(button).toBeFocused();
});

test('ライト・ダークは OS の設定に従い、切り替えると選択が保存される', async ({ page }) => {
  const root = page.locator('html');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'ライトモードにする' }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'ダークモードにする' })).toBeVisible();
  // OS がダークでも、選んだライトが次のページでも使われる
  await page.goto('/tips/');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => localStorage.removeItem('sqler:v1:theme'));
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'light');
});
