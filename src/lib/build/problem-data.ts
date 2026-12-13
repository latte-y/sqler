import { TEST_CASES, type ProblemFrontmatter, type TestCaseId } from '../problem-schema';
import type { ResultSet } from '../judge/types';
import { runAnswer } from './pglite';
import { withCheck } from '../check-sql';

type ProblemForExpected = Pick<ProblemFrontmatter, 'dataset' | 'answers' | 'title' | 'check'>;

/** 指定したテストケースでの期待結果。実行結果が得られなければビルドを失敗させる。 */
export async function computeExpected(
  problem: ProblemForExpected,
  testCase: TestCaseId = 'sample',
): Promise<ResultSet> {
  const outcome = await runAnswer(problem.dataset, withCheck(problem.answers.postgres, problem.check), testCase);
  if (!outcome.ok) {
    throw new Error(
      `模範解答の実行に失敗しました（${problem.title} / ${testCase}）: ${outcome.error.message}`,
    );
  }
  if (!outcome.result) {
    throw new Error(`模範解答が結果セットを返しません（${problem.title} / ${testCase}）`);
  }
  return outcome.result;
}

/** 全テストケースの期待結果（ページに埋め込む） */
export async function computeExpectedAll(
  problem: ProblemForExpected,
): Promise<Record<TestCaseId, ResultSet>> {
  const entries = await Promise.all(
    TEST_CASES.map(async (tc) => [tc, await computeExpected(problem, tc)] as const),
  );
  return Object.fromEntries(entries) as Record<TestCaseId, ResultSet>;
}

/** 期待結果の表示用の文字列化（NULL → "NULL"） */
export function displayCell(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  return String(v);
}
