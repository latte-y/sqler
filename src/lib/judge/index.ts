export { judge } from './compare';
export {
  describeJudgeResult,
  highlightRowIndex,
  describeTestCase,
  describeSubmissionSummary,
  describeCaseFailure,
  describeSampleMatch,
  describeVerdict,
  TIMEOUT_MESSAGE,
} from './messages';
export type { Verdict, VerdictCode } from './messages';
export { evaluateSubmission, runAllCases, stopsSubmission } from './submission';
export type { CaseExecution, CaseRun, CaseFailure, CaseOutcome, CaseStatus, SubmissionResult } from './submission';
export { normalizeValue, valuesEqual, compareRows, compareValues, OID, NUMERIC_TOLERANCE } from './normalize';
export type { JudgeResult, NormalizedValue, ResultField, ResultSet } from './types';
export { computeDiff } from './diff';
export type { DiffMarks, DiffView } from './diff';
