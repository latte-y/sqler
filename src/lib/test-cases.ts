/** テストケース: サンプル（画面に出す）と隠し 2 種。データセットごとに seed.sql / seed.hidden1.sql / seed.hidden2.sql を持つ。 */
export const TEST_CASES = ['sample', 'hidden1', 'hidden2'] as const;
export type TestCaseId = (typeof TEST_CASES)[number];
