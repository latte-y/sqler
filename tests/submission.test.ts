import { describe, expect, it } from 'vitest';
import {
  describeCaseFailure,
  describeSampleMatch,
  describeSubmissionSummary,
  describeTestCase,
  evaluateSubmission,
  runAllCases,
  TIMEOUT_MESSAGE,
  type CaseExecution,
  type CaseRun,
  type ResultSet,
} from '../src/lib/judge';
import type { TestCaseId } from '../src/lib/test-cases';

const INT4 = 23;
const rs = (...values: number[]): ResultSet => ({
  fields: [{ name: 'n', dataTypeID: INT4 }],
  rows: values.map((v) => [v]),
});
const expected: Record<TestCaseId, ResultSet> = {
  sample: rs(1, 2),
  hidden1: rs(3),
  hidden2: rs(4, 5, 6),
  hidden3: rs(7),
};
const ok = (testCase: TestCaseId): CaseRun => ({
  testCase,
  execution: { kind: 'result', result: expected[testCase] },
});
const run = (testCase: TestCaseId, execution: CaseExecution): CaseRun => ({ testCase, execution });

describe('evaluateSubmission', () => {
  it('全ケース一致なら accepted', () => {
    const r = evaluateSubmission([ok('sample'), ok('hidden1'), ok('hidden2'), ok('hidden3')], expected, true);
    expect(r).toMatchObject({ total: 4, passed: 4, accepted: true, firstFailure: null });
    expect(r.cases.map((c) => c.status)).toEqual(['pass', 'pass', 'pass', 'pass']);
  });

  it('サンプルだけ通る（隠しケースで落ちる）と最初の失敗は隠しケース', () => {
    const r = evaluateSubmission(
      [ok('sample'), run('hidden1', { kind: 'result', result: rs(3, 99) }), ok('hidden2'), ok('hidden3')],
      expected,
      true,
    );
    expect(r.passed).toBe(3);
    expect(r.accepted).toBe(false);
    expect(r.cases.map((c) => c.status)).toEqual(['pass', 'fail', 'pass', 'pass']);
    expect(r.firstFailure).toMatchObject({ testCase: 'hidden1', index: 1 });
    const f = r.firstFailure!.failure;
    expect(f.kind).toBe('wrong');
    if (f.kind === 'wrong') {
      expect(f.verdict).toMatchObject({ reason: 'row-count', expected: 1, actual: 2 });
      expect(f.actual.rows).toEqual([[3], [99]]);
      expect(f.expected).toBe(expected.hidden1);
    }
  });

  it('ordered でなければ行の順序違いは通る', () => {
    const runs = [
      run('sample', { kind: 'result', result: rs(2, 1) }),
      ok('hidden1'),
      run('hidden2', { kind: 'result', result: rs(6, 5, 4) }),
      ok('hidden3'),
    ];
    expect(evaluateSubmission(runs, expected, false).accepted).toBe(true);
    const ordered = evaluateSubmission(runs, expected, true);
    expect(ordered.passed).toBe(2);
    expect(ordered.firstFailure?.testCase).toBe('sample');
  });

  it('エラーで止まった場合、残りは skipped で、最初の失敗はそのエラー', () => {
    const r = evaluateSubmission([run('sample', { kind: 'error', message: 'syntax error', position: 3 })], expected, true);
    expect(r.passed).toBe(0);
    expect(r.cases.map((c) => c.status)).toEqual(['fail', 'skipped', 'skipped', 'skipped']);
    expect(r.firstFailure).toEqual({
      testCase: 'sample',
      index: 0,
      failure: { kind: 'error', message: 'syntax error', position: 3 },
    });
  });

  it('サンプルが通ってから隠しケースでタイムアウトすると 1 / 4 通過', () => {
    const r = evaluateSubmission([ok('sample'), run('hidden1', { kind: 'timeout' })], expected, true);
    expect(r.passed).toBe(1);
    expect(r.cases.map((c) => c.status)).toEqual(['pass', 'fail', 'skipped', 'skipped']);
    expect(r.firstFailure?.failure).toEqual({ kind: 'timeout' });
    expect(describeSubmissionSummary(r)).toBe('テストケース 1 / 4 通過');
  });

  it('結果セットなし・実行環境の異常も不正解', () => {
    expect(evaluateSubmission([run('sample', { kind: 'no-result' })], expected, true).firstFailure?.failure).toEqual({
      kind: 'no-result',
    });
    expect(
      evaluateSubmission([run('sample', { kind: 'fatal', message: 'boom' })], expected, true).firstFailure?.failure,
    ).toEqual({ kind: 'fatal', message: 'boom' });
  });

  it('実行していないケースだけなら 0 / 4 で失敗なし（accepted でもない）', () => {
    const r = evaluateSubmission([], expected, true);
    expect(r).toMatchObject({ passed: 0, accepted: false, firstFailure: null });
  });
});

describe('runAllCases', () => {
  it('全ケースを sample → hidden1 → hidden2 → hidden3 の順に実行する', async () => {
    const seen: TestCaseId[] = [];
    const runs = await runAllCases(async (tc) => {
      seen.push(tc);
      return { kind: 'result', result: expected[tc] };
    });
    expect(seen).toEqual(['sample', 'hidden1', 'hidden2', 'hidden3']);
    expect(runs.map((r) => r.testCase)).toEqual(seen);
  });

  it('不正解（結果の不一致）では止まらず、エラー・タイムアウトで止まる', async () => {
    const seen: TestCaseId[] = [];
    const wrong = await runAllCases(async (tc) => {
      seen.push(tc);
      return { kind: 'result', result: rs(0) };
    });
    expect(wrong).toHaveLength(4);

    const stopped: TestCaseId[] = [];
    const runs = await runAllCases(async (tc) => {
      stopped.push(tc);
      return tc === 'hidden1' ? { kind: 'timeout' } : { kind: 'result', result: expected[tc] };
    });
    expect(stopped).toEqual(['sample', 'hidden1']);
    expect(runs).toHaveLength(2);
  });
});

describe('メッセージ', () => {
  it('提出の見出し・テストケース名', () => {
    expect(describeSubmissionSummary({ passed: 2, total: 3 })).toBe('テストケース 2 / 3 通過');
    expect(describeTestCase('sample')).toContain('サンプル');
    expect(describeTestCase('hidden2')).toBe('テストケース 3');
  });

  it('失敗理由の日本語', () => {
    expect(describeCaseFailure({ kind: 'timeout' }, true)).toBe(TIMEOUT_MESSAGE);
    expect(describeCaseFailure({ kind: 'error', message: 'oops' }, true)).toContain('oops');
    expect(describeCaseFailure({ kind: 'no-result' }, true)).toContain('SELECT 文の結果がありません');
    expect(
      describeCaseFailure(
        { kind: 'wrong', verdict: { ok: false, reason: 'column-count', expected: 3, actual: 2 }, actual: rs(1), expected: rs(1) },
        true,
      ),
    ).toContain('列の数が違います');
  });

  it('実行の一致表示', () => {
    expect(describeSampleMatch(true)).toBe('期待される出力と一致');
    expect(describeSampleMatch(false)).toBe('一致しません');
  });
});

describe('describeVerdict', () => {
  it('失敗の種類から見出しを決める', async () => {
    const { describeVerdict } = await import('../src/lib/judge/messages');
    expect(describeVerdict(null).title).toBe('Accepted');
    expect(describeVerdict({ kind: 'error', message: 'x' }).code).toBe('RE');
    expect(describeVerdict({ kind: 'timeout' }).title).toBe('Time Limit Exceeded');
    expect(describeVerdict({ kind: 'no-result' }).code).toBe('NR');
    expect(describeVerdict({ kind: 'fatal', message: 'x' }).code).toBe('IE');
  });
});
