/** テストケース: サンプル（画面に出す）と隠し 3 種。データセットごとに seed.sql / seed.hidden1〜3.sql を持つ。hidden3 は境目・NULL・同値などのエッジケース用。 */
export const TEST_CASES = ['sample', 'hidden1', 'hidden2', 'hidden3'] as const;
export type TestCaseId = (typeof TEST_CASES)[number];
