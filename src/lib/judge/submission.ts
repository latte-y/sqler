import { TEST_CASES, type TestCaseId } from '../test-cases';
import { judge } from './compare';
import type { JudgeResult, ResultSet } from './types';

/** 1 つのテストケースで SQL を実行した結果（実行環境に依存しない形） */
export type CaseExecution =
  /** 結果セットが得られた */
  | { kind: 'result'; result: ResultSet }
  /** 実行できたが結果セット（SELECT の結果）がなかった */
  | { kind: 'no-result' }
  | { kind: 'error'; message: string; position?: number }
  | { kind: 'timeout' }
  | { kind: 'fatal'; message: string };

export interface CaseRun {
  testCase: TestCaseId;
  execution: CaseExecution;
}

/** 最初に落ちたテストケースの理由 */
export type CaseFailure =
  | { kind: 'wrong'; verdict: Exclude<JudgeResult, { ok: true }>; actual: ResultSet; expected: ResultSet }
  | { kind: 'no-result' }
  | { kind: 'error'; message: string; position?: number }
  | { kind: 'timeout' }
  | { kind: 'fatal'; message: string };

/** pass: 期待結果と一致 / fail: 不一致・エラー・タイムアウト / skipped: 手前で止まったため実行していない */
export type CaseStatus = 'pass' | 'fail' | 'skipped';

export interface CaseOutcome {
  testCase: TestCaseId;
  status: CaseStatus;
  failure?: CaseFailure;
}

export interface SubmissionResult {
  /** テストケースの総数 */
  total: number;
  passed: number;
  /** 全テストケースを通過した */
  accepted: boolean;
  /** TEST_CASES の順 */
  cases: CaseOutcome[];
  /** 最初に落ちたテストケース（なければ null） */
  firstFailure: { testCase: TestCaseId; index: number; failure: CaseFailure } | null;
}

/**
 * テストケースごとの実行結果と期待結果から、提出の採点結果をまとめる。純粋関数。
 * runs に含まれないテストケース（エラーやタイムアウトで手前で止めた分）は skipped とする。
 */
export function evaluateSubmission(
  runs: CaseRun[],
  expected: Record<TestCaseId, ResultSet>,
  ordered: boolean,
): SubmissionResult {
  const byCase = new Map(runs.map((r) => [r.testCase, r.execution]));
  const cases: CaseOutcome[] = TEST_CASES.map((testCase) => {
    const execution = byCase.get(testCase);
    if (!execution) return { testCase, status: 'skipped' };
    switch (execution.kind) {
      case 'result': {
        const verdict = judge(expected[testCase], execution.result, ordered);
        if (verdict.ok) return { testCase, status: 'pass' };
        return {
          testCase,
          status: 'fail',
          failure: { kind: 'wrong', verdict, actual: execution.result, expected: expected[testCase] },
        };
      }
      case 'no-result':
        return { testCase, status: 'fail', failure: { kind: 'no-result' } };
      case 'error':
        return {
          testCase,
          status: 'fail',
          failure: { kind: 'error', message: execution.message, position: execution.position },
        };
      case 'timeout':
        return { testCase, status: 'fail', failure: { kind: 'timeout' } };
      case 'fatal':
        return { testCase, status: 'fail', failure: { kind: 'fatal', message: execution.message } };
    }
  });
  const passed = cases.filter((c) => c.status === 'pass').length;
  const failedIndex = cases.findIndex((c) => c.status === 'fail');
  const first = failedIndex >= 0 ? cases[failedIndex] : null;
  return {
    total: cases.length,
    passed,
    accepted: passed === cases.length,
    cases,
    firstFailure:
      first && first.failure
        ? { testCase: first.testCase, index: failedIndex, failure: first.failure }
        : null,
  };
}

/** 実行を打ち切るべき結果か（エラー・タイムアウト・結果セットなし・実行環境の異常）。不一致だけなら続ける。 */
export function stopsSubmission(execution: CaseExecution): boolean {
  return execution.kind !== 'result';
}

/**
 * 全テストケースを順に実行する。エラー・タイムアウトなどが出たらそこで止める。
 * 実際の実行方法（Worker など）は runCase として注入するので、単体でテストできる。
 */
export async function runAllCases(
  runCase: (testCase: TestCaseId) => Promise<CaseExecution>,
  cases: readonly TestCaseId[] = TEST_CASES,
): Promise<CaseRun[]> {
  const runs: CaseRun[] = [];
  for (const testCase of cases) {
    const execution = await runCase(testCase);
    runs.push({ testCase, execution });
    if (stopsSubmission(execution)) break;
  }
  return runs;
}
