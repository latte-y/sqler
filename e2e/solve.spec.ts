import { expect, test, type Page } from '@playwright/test';

const PROBLEM = '/problems/order-count-per-user/';

const CORRECT = `SELECT u.id, u.name, COUNT(o.id) AS order_count
     FROM users u
     LEFT JOIN orders o ON o.user_id = u.id AND o.status <> 'cancelled'
     GROUP BY u.id, u.name`;

// サンプルの会員（id 1〜20）だけを返すのでサンプルでは正解になるが、隠しケースの会員が漏れる
const SAMPLE_ONLY = `SELECT u.id, u.name, COUNT(o.id) AS order_count
     FROM users u
     LEFT JOIN orders o ON o.user_id = u.id AND o.status <> 'cancelled'
     WHERE u.id <= 20
     GROUP BY u.id, u.name`;

async function typeSql(page: Page, sql: string) {
  const editor = page.locator('.cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(sql);
}

async function runSql(page: Page, sql: string) {
  await typeSql(page, sql);
  await page.getByRole('button', { name: '実行', exact: true }).click();
}

async function submitSql(page: Page, sql: string) {
  await typeSql(page, sql);
  await page.getByRole('button', { name: '提出', exact: true }).click();
}

const progress = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('sqler:v1:progress') ?? '{"problems":{}}').problems);

test('正解の SQL を提出すると 4 / 4 通過で正解になり、コース一覧に解答済みと表示される', async ({ page }) => {
  await page.goto(PROBLEM);
  await submitSql(page, CORRECT);
  await expect(page.getByTestId('verdict')).toHaveText('Accepted', { timeout: 60_000 });
  await expect(page.getByTestId('submission-summary')).toHaveText(/テストケース 4 \/ 4 通過/);
  await expect(page.getByTestId('submission-cases').locator('[data-status="pass"]')).toHaveCount(4);
  await expect(page.getByTestId('next-cta')).toBeVisible();

  await page.goto('/courses/join/');
  await expect(page.getByText(/正解済み 1 \/ /)).toBeVisible();
});

test('Accepted で XP・次の問題ボタン・X シェアが出て、次の問題へ遷移できる。ヘッダーも更新される', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PROBLEM);
  const streak = page.getByTestId('header-streak');
  await expect(page.getByTestId('header-status')).toHaveAttribute('data-ready', 'true');
  await expect(streak).toContainText('0');

  await submitSql(page, CORRECT);
  await expect(page.getByTestId('verdict')).toHaveText('Accepted', { timeout: 60_000 });
  await expect(page.getByTestId('xp-gain')).toHaveAttribute('aria-label', /^\d+ XP 獲得$/);
  await expect(page.getByTestId('xp-gain')).toContainText(/\+\d+/);
  await expect(page.getByTestId('reward-streak')).toContainText('1 日連続');
  const share = page.getByTestId('share-x');
  await expect(share).toHaveAttribute('href', /^https:\/\/x\.com\/intent\/post\?/);
  await expect(share).toHaveAttribute('target', '_blank');

  // ヘッダー: 連続日数と XP が更新される
  await expect(streak).toContainText('1');
  await expect(page.getByTestId('header-status')).toHaveAttribute('title', /Lv\.\d .* \d+ XP/);

  // 保存データ: 一発正解の XP と日別の回数
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('sqler:v1:progress')!));
  const entry = Object.values<{ xp?: number; firstTry?: boolean }>(saved.problems)[0];
  expect(entry.firstTry).toBe(true);
  expect(entry.xp).toBeGreaterThan(0);
  expect(Object.values<number>(saved.days)).toEqual([1]);

  const next = page.getByTestId('next-link');
  const href = await next.getAttribute('href');
  await next.click();
  await expect(page).toHaveURL(new RegExp(href!));
});

test('マイページにレベル・連続日数・ヒートマップ・コース別進捗が出る', async ({ page }) => {
  const today = new Date();
  const key = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  await page.addInitScript(
    ([k0, k1]) => {
      if (localStorage.getItem('sqler:v1:progress')) return;
      localStorage.setItem(
        'sqler:v1:progress',
        JSON.stringify({
          version: 1,
          problems: { 'order-count-per-user': { solved: true, solvedAt: 'x', xp: 15, firstTry: true } },
          days: { [k0]: 1, [k1]: 2 },
        }),
      );
    },
    [key(today), key(y)],
  );
  await page.goto('/me/');
  await expect(page.getByTestId('me-page')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('me-streak')).toContainText('2 days');
  await expect(page.getByTestId('me-longest_streak')).toContainText('2 days');
  await expect(page.getByTestId('me-total_xp')).toContainText('15');
  await expect(page.getByTestId('me-level-num')).toHaveText('Lv.1');
  await expect(page.getByTestId('heatmap').locator('[data-level]')).toHaveCount(140);
  await expect(page.getByTestId('heatmap').locator('[data-level="1"], [data-level="2"]')).toHaveCount(2);
  await expect(page.getByTestId('me-course-join')).toContainText('1 /');
  await expect(page.getByTestId('continue-link')).toBeVisible();
});

test('実行はサンプルのみで進捗に記録されず、一致の有無を控えめに表示する', async ({ page }) => {
  await page.goto(PROBLEM);

  await runSql(page, CORRECT);
  await expect(page.getByTestId('run-match')).toContainText('期待される出力と一致', { timeout: 60_000 });
  await expect(page.getByTestId('next-cta')).toHaveCount(0);
  await expect(page.getByTestId('submission-result')).toHaveCount(0);
  const afterCorrectRun = await progress(page);
  expect(afterCorrectRun[Object.keys(afterCorrectRun)[0]]?.solved).toBeUndefined();

  await runSql(page, 'SELECT id, name, 0 AS order_count FROM users');
  await expect(page.getByTestId('run-match')).toContainText('一致しません', { timeout: 60_000 });
  const afterWrongRun = await progress(page);
  for (const p of Object.values<{ attempted?: boolean; solved?: boolean }>(afterWrongRun)) {
    expect(p.attempted).toBeUndefined();
    expect(p.solved).toBeUndefined();
  }
});

test('サンプルだけ通る SQL は提出で隠しケースの失敗が表示され、不正解として記録される', async ({ page }) => {
  await page.goto(PROBLEM);

  // 実行（サンプル）では一致する
  await runSql(page, SAMPLE_ONLY);
  await expect(page.getByTestId('run-match')).toContainText('期待される出力と一致', { timeout: 60_000 });

  // 提出では隠しケースで落ちる
  await submitSql(page, SAMPLE_ONLY);
  await expect(page.getByTestId('submission-summary')).toHaveText('✗ テストケース 1 / 4 通過', { timeout: 60_000 });
  const cases = page.getByTestId('submission-cases');
  await expect(cases.locator('[data-status="pass"]')).toHaveCount(1);
  await expect(cases.locator('[data-status="fail"]')).toHaveCount(3);
  await expect(page.getByTestId('verdict')).toHaveText('Wrong Answer');
  await expect(page.getByTestId('submission-failure').getByRole('heading', { name: 'あなたの結果' })).toBeVisible();
  await expect(page.getByTestId('submission-failure').getByRole('heading', { name: '期待する結果' })).toBeVisible();
  await expect(page.getByTestId('next-cta')).toHaveCount(0);

  const saved = await progress(page);
  const entry = Object.values<{ attempted?: boolean; solved?: boolean }>(saved)[0];
  expect(entry.attempted).toBe(true);
  expect(entry.solved).toBeUndefined();
});

test('ショートカット: Ctrl/Cmd+Enter は実行、Ctrl/Cmd+Shift+Enter は提出', async ({ page }) => {
  await page.goto(PROBLEM);
  await typeSql(page, CORRECT);

  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.getByTestId('run-result')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('submission-result')).toHaveCount(0);

  await page.keyboard.press('ControlOrMeta+Shift+Enter');
  await expect(page.getByTestId('submission-summary')).toHaveText(/テストケース 4 \/ 4 通過/, { timeout: 60_000 });
  await expect(page.getByTestId('run-result')).toHaveCount(0);
});

test('SQL エラー・MySQL の書き方のヒント・破壊的な SQL は次の実行に影響しない', async ({ page }) => {
  await page.goto(PROBLEM);

  // 提出でのエラーは最初のケースで止まり、残りは未実行
  await submitSql(page, 'SELECT `id` FROM users LIMIT 0, 3');
  await expect(page.getByText('MySQL の書き方かもしれません')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('submission-summary')).toHaveText('✗ テストケース 0 / 4 通過');
  await expect(page.getByTestId('verdict')).toHaveText('Runtime Error');
  await expect(page.getByTestId('submission-cases').locator('[data-status="skipped"]')).toHaveCount(3);

  await runSql(page, 'DROP TABLE orders CASCADE');
  await expect(page.getByText('SELECT 文の結果がありません')).toBeVisible();

  await runSql(page, 'SELECT id, name, 0 AS order_count FROM users');
  await expect(page.getByTestId('run-match')).toContainText(/一致しません.*(結果の行が違います|行目が違います)/);

  // 列名も採点する（値が合っていても、列名が違えば一致しない）
  await runSql(page, CORRECT.replace('AS order_count', 'AS cnt'));
  await expect(page.getByTestId('run-match')).toContainText('3 列目の列名が違います（期待 order_count / あなたの結果 cnt）');

  // DROP した orders がまだ使える = 毎回まっさらな状態で実行されている
  await runSql(page, 'SELECT COUNT(*) FROM orders');
  await expect(page.getByText('エラーが発生しました')).toHaveCount(0);
  await expect(page.getByTestId('run-result')).toBeVisible();
});
