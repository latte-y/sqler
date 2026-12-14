import type { TestCaseId } from '../test-cases';
import type { CaseFailure, SubmissionResult } from './submission';
import type { JudgeResult } from './types';

export const TIMEOUT_MESSAGE = '実行時間が 5 秒を超えたため停止しました';

/** 採点結果を、画面に出す日本語メッセージにする。純粋関数。 */
export function describeJudgeResult(result: JudgeResult, ordered: boolean): string {
  if (result.ok) return '正解です！';
  switch (result.reason) {
    case 'column-count':
      return `列の数が違います（期待 ${result.expected} 列 / あなたの結果 ${result.actual} 列）`;
    case 'column-name':
      return `${result.columnIndex + 1} 列目の列名が違います（期待 ${result.expected} / あなたの結果 ${result.actual}）。AS で列名を付けてください`;
    case 'row-count':
      return `行の数が違います（期待 ${result.expected} 行 / あなたの結果 ${result.actual} 行）`;
    case 'row-mismatch':
      if (result.orderOnly) {
        return `行の内容は合っていますが、並び順が違います（${result.rowIndex + 1} 行目から違います）`;
      }
      return `${result.rowIndex + 1} 行目が違います（${result.columnIndex + 1} 列目の値が一致しません）`;
    case 'rows-differ': {
      const parts: string[] = [];
      if (result.missingCount > 0) parts.push(`期待する行が ${result.missingCount} 行足りません`);
      if (result.extraCount > 0) parts.push(`期待していない行が ${result.extraCount} 行あります`);
      const prefix = ordered ? '' : '並び順は問いませんが、';
      return `${prefix}結果の行が違います（${parts.join('、')}）`;
    }
  }
}

/** 不正解の場合に、結果表で強調すべき行（0 始まり）。なければ null。 */
export function highlightRowIndex(result: JudgeResult): number | null {
  return !result.ok && result.reason === 'row-mismatch' ? result.rowIndex : null;
}

const CASE_LABEL: Record<TestCaseId, string> = {
  sample: 'テストケース 1（サンプル）',
  hidden1: 'テストケース 2',
  hidden2: 'テストケース 3',
  hidden3: 'テストケース 4',
};

/** テストケースの表示名 */
export function describeTestCase(testCase: TestCaseId): string {
  return CASE_LABEL[testCase];
}

/** 提出結果の見出し。例: 「テストケース 2 / 3 通過」 */
export function describeSubmissionSummary(result: Pick<SubmissionResult, 'passed' | 'total'>): string {
  return `テストケース ${result.passed} / ${result.total} 通過`;
}

/** 最初に落ちたテストケースの理由を、画面に出す日本語メッセージにする。 */
export function describeCaseFailure(failure: CaseFailure, ordered: boolean): string {
  switch (failure.kind) {
    case 'wrong':
      return describeJudgeResult(failure.verdict, ordered);
    case 'no-result':
      return 'SELECT 文の結果がありません。最後に SELECT 文を書いて結果を返してください。';
    case 'error':
      return `エラーが発生しました: ${failure.message}`;
    case 'timeout':
      return TIMEOUT_MESSAGE;
    case 'fatal':
      return `実行環境でエラーが発生しました: ${failure.message}`;
  }
}

/** 実行（サンプルのみ）の結果が期待出力と合っているかの、控えめな表示 */
export function describeSampleMatch(ok: boolean): string {
  return ok ? '期待される出力と一致' : '一致しません';
}

export type VerdictCode = 'AC' | 'WA' | 'RE' | 'TLE' | 'NR' | 'IE';

export interface Verdict {
  code: VerdictCode;
  /** 英語の判定名（LeetCode 風） */
  title: string;
  /** 日本語の補足 */
  subtitle: string;
}

/** 提出結果の見出し。最初に落ちたケースの種類から決める（null なら Accepted）。 */
export function describeVerdict(failure: CaseFailure | null): Verdict {
  if (!failure) return { code: 'AC', title: 'Accepted', subtitle: '正解です' };
  switch (failure.kind) {
    case 'wrong':
      return { code: 'WA', title: 'Wrong Answer', subtitle: '結果が期待と一致しません' };
    case 'error':
      return { code: 'RE', title: 'Runtime Error', subtitle: 'SQL の実行中にエラーが発生しました' };
    case 'timeout':
      return { code: 'TLE', title: 'Time Limit Exceeded', subtitle: '実行時間が 5 秒を超えたため停止しました' };
    case 'no-result':
      return { code: 'NR', title: 'No Result', subtitle: 'SELECT 文の結果がありません' };
    case 'fatal':
      return { code: 'IE', title: 'Internal Error', subtitle: '実行環境でエラーが発生しました' };
  }
}
