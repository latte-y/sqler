import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SqlEditor, { type EditorSchema } from './SqlEditor';
import ResultTable from './ResultTable';
import { RunView, SubmissionView, type Outcome } from './ConsoleViews';
import { SqlRunner, toCaseExecution, type SubmitProgress } from '../lib/db/client';
import {
  judge,
  describeCaseFailure,
  describeSampleMatch,
  describeSubmissionSummary,
  describeVerdict,
  evaluateSubmission,
} from '../lib/judge';
import type { ResultSet } from '../lib/judge';
import { detectMysqlHints } from '../lib/hints/mysql';
import { isSolved, loadProgress, markAttempted, recordAccepted, saveDraft } from '../lib/progress';
import type { Difficulty } from '../lib/gamification';
import type { NavProblem } from '../lib/navigation';
import { launchConfetti } from '../lib/confetti';
import { track } from '../lib/track';
import type { DatasetName } from '../lib/problem-schema';
import type { TestCaseId } from '../lib/test-cases';
import { withCheck } from '../lib/check-sql';

interface Props {
  slug: string;
  title: string;
  courseId: string;
  courseTitle: string;
  dataset: DatasetName;
  ordered: boolean;
  /** テーブルを作る問題で、解答のあとに実行して採点に使う SELECT */
  check?: string;
  /** テストケースごとの期待結果（sample / hidden1 / hidden2 / hidden3） */
  expectedCases: Record<TestCaseId, ResultSet>;
  schema: EditorSchema;
  /** サイト全体の並び順（コース順 → order） */
  order: NavProblem[];
}

type Busy = null | 'run' | 'submit';
type ConsoleTab = 'cases' | 'run' | 'submit';

const TABS: { id: ConsoleTab; label: string }[] = [
  { id: 'cases', label: 'テストケース' },
  { id: 'run', label: '実行結果' },
  { id: 'submit', label: '提出結果' },
];

export default function Workspace({ slug, title, courseId, courseTitle, dataset, ordered, check, expectedCases, schema, order }: Props) {
  const [initialSql, setInitialSql] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [tab, setTab] = useState<ConsoleTab>('cases');
  const [progress, setProgress] = useState<SubmitProgress | null>(null);
  const [announce, setAnnounce] = useState('');
  const [mac, setMac] = useState(false);

  const sqlRef = useRef('');
  const runnerRef = useRef<SqlRunner | null>(null);
  const busyRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const difficulties = useMemo(
    () => Object.fromEntries(order.filter((p) => p.difficulty).map((p) => [p.slug, p.difficulty as Difficulty])),
    [order],
  );

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    const saved = loadProgress();
    const draft = saved.problems[slug]?.draft ?? '';
    sqlRef.current = draft;
    setInitialSql(draft);
    setSolved(isSolved(saved, slug));

    const runner = new SqlRunner();
    runnerRef.current = runner;
    runner.warmUp(dataset);
    return () => {
      runner.dispose();
      runnerRef.current = null;
      clearTimeout(saveTimer.current);
    };
  }, [slug, dataset]);

  const onChange = useCallback(
    (value: string) => {
      sqlRef.current = value;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => saveDraft(slug, value), 400);
    },
    [slug],
  );

  /** 実行・提出で共通: 二重実行を防ぎ、下書きを保存して処理を流す */
  const withBusy = useCallback(
    async (mode: Exclude<Busy, null>, body: (runner: SqlRunner, sql: string) => Promise<void>) => {
      const runner = runnerRef.current;
      if (!runner || busyRef.current) return;
      const sql = sqlRef.current;
      clearTimeout(saveTimer.current);
      saveDraft(slug, sql);
      busyRef.current = true;
      setBusy(mode);
      setTab(mode);
      setAnnounce(mode === 'run' ? 'SQL を実行中です' : 'テストケースを準備中です');
      try {
        await body(runner, sql);
      } finally {
        busyRef.current = false;
        setBusy(null);
        setProgress(null);
      }
    },
    [slug],
  );

  /** 実行: サンプルデータで動かして結果を見るだけ。進捗には記録しない。 */
  const run = useCallback(
    () =>
      withBusy('run', async (runner, sql) => {
        track('run', { slug });
        const execution = toCaseExecution(await runner.run(dataset, withCheck(sql, check)));
        const runHints = execution.kind === 'error' ? detectMysqlHints(sql) : [];
        if (runHints.length > 0) track('mysql_hint', { slug, hint_ids: runHints.map((h) => h.id).join(',') });
        const verdict =
          execution.kind === 'result' ? judge(expectedCases.sample, execution.result, ordered) : null;
        setOutcome({
          mode: 'run',
          execution,
          verdict,
          hints: runHints,
        });
        setAnnounce(
          execution.kind === 'result'
            ? `実行結果: ${describeSampleMatch(verdict?.ok === true)}`
            : execution.kind === 'error'
              ? `実行結果: エラー ${execution.message}`
              : '実行結果: 結果を取得できませんでした',
        );
        if (execution.kind === 'timeout') track('timeout', { slug });
      }),
    [withBusy, slug, dataset, ordered, check, expectedCases],
  );

  /** 提出: 全テストケースで採点し、進捗に記録する。 */
  const submit = useCallback(
    () =>
      withBusy('submit', async (runner, sql) => {
        setProgress({ phase: 'preparing', index: 1, total: 3 });
        const runs = await runner.submit(dataset, withCheck(sql, check), setProgress);
        const submission = evaluateSubmission(runs, expectedCases, ordered);
        const failure = submission.firstFailure?.failure ?? null;
        const verdict = describeVerdict(failure);
        const reward = submission.accepted ? recordAccepted(slug, difficulties) : null;
        if (!submission.accepted) markAttempted(slug);
        const submitHints = failure?.kind === 'error' ? detectMysqlHints(sql) : [];
        setOutcome({ mode: 'submit', submission, reward, hints: submitHints });
        track('submit', {
          slug,
          result: submission.accepted ? 'accepted' : (failure?.kind ?? 'wrong'),
          passed: submission.passed,
          total: submission.total,
        });
        if (failure?.kind === 'timeout') track('timeout', { slug });
        if (submitHints.length > 0) track('mysql_hint', { slug, hint_ids: submitHints.map((h) => h.id).join(',') });
        if (reward) {
          track('accepted', {
            slug,
            difficulty: difficulties[slug] ?? 'unknown',
            first_try: reward.firstTry,
            first_solve: reward.firstSolve,
          });
          if (reward.leveledUp) track('level_up', { level: reward.after.level, character: reward.after.title });
          setSolved(true);
          if (reward.firstSolve) launchConfetti();
        }
        setAnnounce(
          `${verdict.title}。${describeSubmissionSummary(submission)}。${
            reward ? (reward.firstSolve ? `${reward.xpGained} XP を獲得しました。` : '') : failure ? describeCaseFailure(failure, ordered) : ''
          }${reward?.leveledUp ? `レベルアップ、Lv.${reward.after.level} ${reward.after.title}。` : ''}`,
        );
      }),
    [withBusy, slug, dataset, ordered, check, expectedCases, difficulties],
  );

  const onTabKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let n = i;
    if (e.key === 'ArrowRight') n = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = TABS.length - 1;
    else return;
    e.preventDefault();
    setTab(TABS[n].id);
    document.getElementById(`console-tab-${TABS[n].id}`)?.focus();
  };

  const submitMark = outcome?.mode === 'submit' ? (outcome.submission.accepted ? '✓' : '✗') : null;
  const disabled = busy !== null || initialSql === null;
  const modKey = mac ? '⌘' : 'Ctrl';

  return (
    <div className="flex flex-col gap-2 xl:h-full xl:min-h-0">
      <p className="sr-only" aria-live="polite" role="status" data-testid="sr-announce">
        {announce}
      </p>

      {/* エディタ */}
      <section aria-label="SQL エディタ" className="panel flex min-h-[18rem] flex-col overflow-hidden xl:min-h-0 xl:flex-[11_1_0]">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-ink-600 py-1.5 pr-2 pl-3.5">
          <div className="flex items-center gap-2.5">
            <span className="mono flex items-center gap-1.5 text-xs text-fg">
              <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-accent" />
              query.sql
            </span>
            <span className="mono hidden text-xs text-dim sm:inline">PostgreSQL</span>
            {solved && (
              <span className="chip chip-easy" data-testid="solved-badge">
                ✓ 正解済み
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="実行"
              aria-keyshortcuts="Control+Enter Meta+Enter"
              title={`サンプルデータで実行（${modKey}+Enter）。進捗には記録されません`}
              onClick={run}
              disabled={disabled}
              className="btn btn-secondary"
            >
              <span aria-hidden="true" className="text-ok">▶</span>
              <span aria-hidden="true">{busy === 'run' ? '実行中…' : '実行'}</span>
              <span aria-hidden="true" className="kbd hidden md:inline">
                {modKey}+↵
              </span>
            </button>
            <button
              type="button"
              aria-label="提出"
              aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter"
              title={`3 つのテストケースで採点して記録（${modKey}+Shift+Enter）`}
              onClick={submit}
              disabled={disabled}
              data-testid="submit-button"
              className="btn btn-primary"
            >
              <span aria-hidden="true">{busy === 'submit' ? '提出中…' : '提出'}</span>
              <span aria-hidden="true" className="hidden rounded border border-ink-950/30 bg-ink-950/10 px-1 py-px font-mono text-[11px] leading-4 md:inline">
                {modKey}+⇧+↵
              </span>
            </button>
          </div>
        </div>
        {initialSql === null ? (
          <div className="min-h-0 flex-1 bg-ink-950" aria-busy="true" />
        ) : (
          <SqlEditor
            initialValue={initialSql}
            schema={schema}
            onChange={onChange}
            onRun={run}
            onSubmit={submit}
            ariaLabel="SQL を入力"
          />
        )}
      </section>

      {/* コンソール */}
      <section aria-label="コンソール" className="panel flex min-h-[18rem] flex-col overflow-hidden xl:min-h-0 xl:flex-[10_1_0]">
        <div role="tablist" aria-label="コンソール" onKeyDown={onTabKey} className="flex shrink-0 items-center border-b border-ink-600 px-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`console-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`console-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              className="tab"
            >
              {t.label}
              {t.id === 'submit' && submitMark && (
                <span
                  aria-hidden="true"
                  className={`mono text-xs ${outcome?.mode === 'submit' && outcome.submission.accepted ? 'text-ok' : 'text-bad'}`}
                >
                  {submitMark}
                </span>
              )}
              {t.id === 'submit' && busy === 'submit' && (
                <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              )}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id={`console-panel-${tab}`}
          aria-labelledby={`console-tab-${tab}`}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3.5"
        >
          {tab === 'cases' && (
            <div className="space-y-3" data-testid="cases-panel">
              <p className="text-sm text-mute">
                サンプル（テストケース 1）の期待される出力です。「実行」の結果と見比べられます。
                <span className="block">
                  「実行」はサンプルだけで動かし、進捗には記録しません。「提出」はサンプルと隠し 2 種の計 3 ケースで採点します。
                </span>
              </p>
              <ResultTable result={expectedCases.sample} caption="サンプルの期待される出力" />
              <p className="text-xs text-mute">
                {ordered ? '行の並び順も採点されます。' : '行の並び順は採点されません。'}列名も採点されます。
              </p>
            </div>
          )}
          {tab === 'run' && (
            <RunView
              outcome={outcome?.mode === 'run' ? outcome : null}
              busy={busy === 'run'}
              ordered={ordered}
              expected={expectedCases.sample}
            />
          )}
          {tab === 'submit' && (
            <SubmissionView
              outcome={outcome?.mode === 'submit' ? outcome : null}
              busy={busy === 'submit'}
              progress={progress}
              ordered={ordered}
              slug={slug}
              title={title}
              courseId={courseId}
              courseTitle={courseTitle}
              order={order}
            />
          )}
        </div>
      </section>
    </div>
  );
}
