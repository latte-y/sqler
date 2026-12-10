import { useEffect, useRef, useState } from 'react';
import ResultTable from './ResultTable';
import { track } from '../lib/track';
import { useProgress } from './useProgress';
import {
  computeDiff,
  describeJudgeResult,
  describeSampleMatch,
  describeSubmissionSummary,
  describeTestCase,
  describeVerdict,
  TIMEOUT_MESSAGE,
} from '../lib/judge';
import type { CaseExecution, CaseFailure, JudgeResult, ResultSet, SubmissionResult } from '../lib/judge';
import type { SubmitProgress } from '../lib/db/client';
import type { MysqlHint } from '../lib/hints/mysql';
import { buildShareUrl, courseShareText, solveShareText, type Difficulty } from '../lib/gamification';
import { nextProblem, nextUnsolved, type NavProblem } from '../lib/navigation';
import { problemStatus, type AcceptedReward } from '../lib/progress';
import { DIFFICULTY_LABEL } from '../data/difficulty';

/**
 * 画面に出している直近の結果。
 *  - run: 「実行」（サンプルのみ・進捗に記録しない）
 *  - submit: 「提出」（全テストケース・進捗に記録する）
 */
export type Outcome =
  | { mode: 'run'; execution: CaseExecution; verdict: JudgeResult | null; hints: MysqlHint[] }
  | { mode: 'submit'; submission: SubmissionResult; reward: AcceptedReward | null; hints: MysqlHint[] };

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------------------
// 共通の小部品
// ---------------------------------------------------------------------------

/** SQL エラーの表示（MySQL の書き方に心当たりがあればヒント付き） */
function ErrorBox({ message, hints }: { message: string; hints: MysqlHint[] }) {
  return (
    <div role="alert" className="rounded-lg border border-bad/40 bg-bad-dim/60 p-3 text-sm">
      <p className="font-bold text-bad">エラーが発生しました</p>
      <pre className="mono mt-1 text-[13px] leading-relaxed whitespace-pre-wrap text-fg">{message}</pre>
      {hints.length > 0 && (
        <div className="mt-3 rounded-md border border-warn/40 bg-warn-dim p-3">
          <p className="font-bold text-warn">MySQL の書き方かもしれません</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-fg">
            {hints.map((h) => (
              <li key={h.id}>{h.message}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** 結果セットが得られなかった・実行できなかった場合の表示（エラー以外） */
function NonResultNotice({ kind, message }: { kind: 'timeout' | 'fatal' | 'no-result'; message?: string }) {
  if (kind === 'timeout') {
    return (
      <p role="alert" className="rounded-lg border border-bad/40 bg-bad-dim/60 p-3 text-sm font-medium text-bad">
        {TIMEOUT_MESSAGE}
      </p>
    );
  }
  if (kind === 'fatal') {
    return (
      <p role="alert" className="rounded-lg border border-bad/40 bg-bad-dim/60 p-3 text-sm text-bad">
        実行環境でエラーが発生しました: {message}
        <br />
        ページを再読み込みしてもう一度お試しください。
      </p>
    );
  }
  return (
    <p className="rounded-lg border border-warn/40 bg-warn-dim p-3 text-sm text-warn">
      SELECT 文の結果がありません。最後に SELECT 文を書いて結果を返してください。
    </p>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-32 flex-col items-center justify-center gap-1 text-center text-sm text-mute">
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 実行結果
// ---------------------------------------------------------------------------

/** 「実行」の結果: サンプルでの出力と、期待出力と合っているかの控えめな表示 */
export function RunView({
  outcome,
  busy,
  ordered,
  expected,
}: {
  outcome: Extract<Outcome, { mode: 'run' }> | null;
  busy: boolean;
  ordered: boolean;
  expected: ResultSet;
}) {
  if (busy) {
    return (
      <p role="status" className="mono text-sm text-mute" data-testid="run-progress">
        <span className="text-accent">▶</span> SQL を実行中…
        <span className="mt-1 block text-xs">初回はデータベースの準備に数秒かかることがあります。</span>
      </p>
    );
  }
  if (!outcome) {
    return (
      <Empty>
        <p>
          <span className="mono text-ok">▶ 実行</span> を押すと、サンプルデータでの結果がここに出ます。
        </p>
        <p className="text-xs">自由な SELECT でデータを覗くのにも使えます（進捗には記録されません）。</p>
      </Empty>
    );
  }
  const { execution, verdict } = outcome;
  if (execution.kind === 'error') return <ErrorBox message={execution.message} hints={outcome.hints} />;
  if (execution.kind !== 'result') {
    return (
      <NonResultNotice kind={execution.kind} message={execution.kind === 'fatal' ? execution.message : undefined} />
    );
  }
  const matches = verdict?.ok === true;
  const diff = verdict && !verdict.ok ? computeDiff(expected, execution.result, verdict) : null;
  return (
    <div className="space-y-3" data-testid="run-result">
      <p
        className={`mono text-xs ${matches ? 'text-ok' : 'text-warn'}`}
        data-testid="run-match"
      >
        {matches ? '✓ ' : ''}
        {describeSampleMatch(matches)}
        {verdict && !verdict.ok && `（${describeJudgeResult(verdict, ordered)}）`}
        <span className="ml-2 text-dim">サンプルで実行 ・ 記録されません</span>
      </p>
      <div className={matches ? '' : 'grid gap-3 2xl:grid-cols-2'}>
        <div>
          <h3 className="mb-1 text-xs font-semibold text-mute">あなたの結果</h3>
          <ResultTable result={execution.result} marks={diff?.actual} caption="あなたの実行結果" />
        </div>
        {!matches && (
          <div>
            <h3 className="mb-1 text-xs font-semibold text-mute">期待する結果</h3>
            <ResultTable result={expected} marks={diff?.expected} caption="期待する結果" />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 提出結果
// ---------------------------------------------------------------------------

function SubmitProgressView({ progress }: { progress: SubmitProgress | null }) {
  const p = progress ?? { phase: 'preparing' as const, index: 1, total: 3 };
  return (
    <div role="status" className="space-y-3" data-testid="submit-progress">
      <p className="mono text-sm text-fg">
        <span className="text-accent">▸ </span>
        {p.phase === 'preparing' ? 'テストケースを準備中…' : `テストケース ${p.index} / ${p.total} を実行中…`}
      </p>
      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: p.total }, (_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full ${
              i + 1 < p.index || (i + 1 === p.index && false)
                ? 'bg-ok'
                : i + 1 === p.index
                  ? 'animate-pulse bg-accent'
                  : 'bg-ink-600'
            }`}
          />
        ))}
      </div>
      <p className="text-xs text-mute">
        最初の提出は、隠しテストケースのデータを作るため数秒かかることがあります。
      </p>
    </div>
  );
}

function CaseChips({ submission }: { submission: SubmissionResult }) {
  return (
    <ul className="flex flex-wrap gap-1.5" data-testid="submission-cases">
      {submission.cases.map((c) => (
        <li
          key={c.testCase}
          data-status={c.status}
          className={`mono flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs ${
            c.status === 'pass'
              ? 'border-ok/40 bg-ok-dim text-ok'
              : c.status === 'fail'
                ? 'border-bad/40 bg-bad-dim text-bad'
                : 'border-ink-600 bg-ink-800 text-mute'
          }`}
        >
          <span aria-hidden="true">{c.status === 'pass' ? '✓' : c.status === 'fail' ? '✗' : '－'}</span>
          {describeTestCase(c.testCase)}
          <span className="sr-only">
            {c.status === 'pass' ? '：通過' : c.status === 'fail' ? '：不通過' : '：未実行'}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 「提出」の結果: 判定の見出し・各テストケースの ✓/✗・正解なら報酬と次の問題・不正解なら最初に落ちたケースの差分 */
export function SubmissionView({
  outcome,
  busy,
  progress,
  ordered,
  slug,
  title,
  courseId,
  courseTitle,
  order,
}: {
  outcome: Extract<Outcome, { mode: 'submit' }> | null;
  busy: boolean;
  progress: SubmitProgress | null;
  ordered: boolean;
  slug: string;
  title: string;
  courseId: string;
  courseTitle: string;
  order: NavProblem[];
}) {
  if (busy) return <SubmitProgressView progress={progress} />;
  if (!outcome) {
    return (
      <Empty>
        <p>
          <span className="mono text-accent">提出</span> を押すと、3 つのテストケースで採点して進捗に記録します。
        </p>
        <p className="text-xs">サンプルでは合っていても、隠しテストケースで落ちることがあります。</p>
      </Empty>
    );
  }
  const { submission, hints, reward } = outcome;
  const first = submission.firstFailure;
  const verdict = describeVerdict(first?.failure ?? null);
  const accepted = submission.accepted;
  return (
    <div className="space-y-4" data-testid="submission-result">
      <header>
        <p
          data-testid="verdict"
          data-verdict={verdict.code}
          className={`mono pop-in text-3xl leading-tight font-bold tracking-tight sm:text-4xl ${
            accepted ? 'sheen-text' : 'text-bad'
          }`}
        >
          {verdict.title}
        </p>
        <p className="mt-1 text-sm text-mute">
          <span data-testid="submission-summary" className="mono text-fg">
            {accepted ? '✓ ' : '✗ '}
            {describeSubmissionSummary(submission)}
          </span>
          <span aria-hidden="true"> ・ </span>
          {verdict.subtitle}
        </p>
      </header>
      <CaseChips submission={submission} />

      {accepted && <NextProblemCta slug={slug} order={order} />}
      {accepted && reward && <RewardPanel reward={reward} slug={slug} title={title} courseId={courseId} courseTitle={courseTitle} order={order} />}

      {first && (
        <div className="space-y-3" data-testid="submission-failure">
          <h3 className="text-sm font-bold text-fg-strong">
            <span className="mono text-bad">✗ </span>
            {describeTestCase(first.testCase)}で不正解でした
          </h3>
          <FailureView failure={first.failure} hints={hints} ordered={ordered} />
        </div>
      )}
    </div>
  );
}

function FailureView({
  failure,
  hints,
  ordered,
}: {
  failure: CaseFailure;
  hints: MysqlHint[];
  ordered: boolean;
}) {
  switch (failure.kind) {
    case 'error':
      return <ErrorBox message={failure.message} hints={hints} />;
    case 'timeout':
      return <NonResultNotice kind="timeout" />;
    case 'fatal':
      return <NonResultNotice kind="fatal" message={failure.message} />;
    case 'no-result':
      return <NonResultNotice kind="no-result" />;
    case 'wrong': {
      const diff = computeDiff(failure.expected, failure.actual, failure.verdict);
      return (
        <div className="space-y-3">
          <p className="rounded-lg border border-bad/40 bg-bad-dim/60 p-3 text-sm font-medium text-bad">
            {describeJudgeResult(failure.verdict, ordered)}
          </p>
          <div className="grid gap-3 2xl:grid-cols-2">
            <div>
              <h3 className="mb-1 text-xs font-semibold text-mute">あなたの結果</h3>
              <ResultTable result={failure.actual} marks={diff.actual} caption="あなたの実行結果" />
            </div>
            <div>
              <h3 className="mb-1 text-xs font-semibold text-mute">期待する結果</h3>
              <ResultTable result={failure.expected} marks={diff.expected} caption="期待する結果" />
            </div>
          </div>
          {!ordered && <p className="text-xs text-mute">この問題は行の並び順を問いません。</p>}
        </div>
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 正解の演出
// ---------------------------------------------------------------------------

/** 0 → target を数え上げる。reduced-motion のときは即座に target。 */
function useCountUp(target: number, durationMs = 800): number {
  const [v, setV] = useState(() => (reducedMotion() ? target : 0));
  useEffect(() => {
    if (reducedMotion() || target === 0) {
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / durationMs);
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return v;
}

/** レベルの進み具合バー。レベルアップ時は 100% まで伸びてから次のレベルの途中まで伸びる。 */
function LevelMeter({ reward }: { reward: AcceptedReward }) {
  const { before, after, leveledUp } = reward;
  const animate = !reducedMotion() && reward.xpGained > 0;
  const [width, setWidth] = useState(animate ? before.ratio * 100 : after.ratio * 100);
  const [instant, setInstant] = useState(false);
  const [shown, setShown] = useState(animate && leveledUp ? before : after);

  useEffect(() => {
    if (!animate) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const raf = requestAnimationFrame(() => setWidth(leveledUp ? 100 : after.ratio * 100));
    if (leveledUp) {
      timers.push(
        setTimeout(() => {
          setShown(after);
          setInstant(true);
          setWidth(0);
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              setInstant(false);
              setWidth(after.ratio * 100);
            }),
          );
        }, 900),
      );
    }
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
    };
  }, [animate, leveledUp, after]);

  return (
    <div data-testid="level-meter">
      <div className="mono flex items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold text-accent">
          Lv.{shown.level} <span className="font-sans text-fg">{shown.title}</span>
        </span>
        <span className="text-xs text-mute">
          {after.nextMin ? `${after.xp} / ${after.nextMin} XP` : `${after.xp} XP（MAX）`}
        </span>
      </div>
      <div
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-600"
        role="progressbar"
        aria-label="レベルの進み具合"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(after.ratio * 100)}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent to-ok"
          style={{
            width: `${width}%`,
            transition: instant ? 'none' : 'width 800ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        />
      </div>
      <p className="mt-1 text-xs text-mute">
        {after.nextMin ? `あと ${after.remaining} XP で Lv.${after.level + 1} ${after.nextTitle}` : '最高レベルに到達しています'}
      </p>
    </div>
  );
}

function RewardPanel({
  reward,
  slug,
  title,
  courseId,
  courseTitle,
  order,
}: {
  reward: AcceptedReward;
  slug: string;
  title: string;
  courseId: string;
  courseTitle: string;
  order: NavProblem[];
}) {
  const xp = useCountUp(reward.xpGained);
  const progress = useProgress();
  const total = order.length;
  const courseProblems = order.filter((p) => p.courseId === courseId);
  const courseDone =
    reward.firstSolve &&
    courseProblems.length > 0 &&
    courseProblems.every((p) => p.slug === slug || problemStatus(progress, p.slug) === 'solved');

  const pageUrl = typeof window !== 'undefined' ? `${window.location.origin}/problems/${slug}/` : '';
  const shareSolve = buildShareUrl(solveShareText(title, reward.solvedCount, total, reward.streak), pageUrl);
  const shareCourse = buildShareUrl(courseShareText(courseTitle, reward.solvedCount, total, reward.streak), pageUrl);

  return (
    <div className="pop-in space-y-3 rounded-lg border border-ink-600 bg-ink-900 p-3.5" data-testid="reward">
      {reward.leveledUp && (
        <p
          role="status"
          data-testid="level-up"
          className="rounded-md border border-accent/50 bg-accent-dim px-3 py-2 text-sm font-bold text-accent-strong"
        >
          <span className="mono mr-2 text-xs tracking-widest text-accent">LEVEL UP</span>
          レベルアップ！Lv.{reward.after.level} {reward.after.title}
        </p>
      )}
      <div className="grid items-center gap-x-6 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)]">
        <div>
          {reward.firstSolve ? (
            <>
              <p className="mono text-3xl leading-none font-bold text-ok" data-testid="xp-gain" aria-label={`${reward.xpGained} XP 獲得`}>
                +{xp}
                <span className="ml-1 text-base font-semibold">XP</span>
              </p>
              <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                {reward.firstTry ? (
                  <span className="chip border-warn/40 bg-warn-dim text-warn">一発正解 ×1.5</span>
                ) : (
                  <span className="chip chip-tag">初回正解</span>
                )}
              </p>
            </>
          ) : (
            <p className="text-sm text-mute" data-testid="xp-gain">
              復習として正解
              <span className="block text-xs">XP は初回の正解だけです</span>
            </p>
          )}
        </div>
        <LevelMeter reward={reward} />
      </div>
      <p className="mono flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink-600 pt-2.5 text-sm" data-testid="reward-streak">
        <span className="text-warn">
          <span aria-hidden="true">🔥</span> {reward.streak} 日連続
        </span>
        <span className="text-xs text-mute">{reward.solvedCount} / {total} 問 正解</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={shareSolve}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="share-x"
          onClick={() => track('share', { method: 'x', content_type: 'problem', item_id: slug })}
          className="btn btn-secondary no-underline"
        >
          <span aria-hidden="true" className="font-bold">𝕏</span> X でシェア
        </a>
        {courseDone && (
          <a
            href={shareCourse}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="share-course"
            onClick={() => track('share', { method: 'x', content_type: 'course', item_id: courseId })}
            className="btn btn-secondary border-warn/60 text-warn no-underline"
          >
            🏆 コース制覇を X でシェア
          </a>
        )}
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => document.getElementById('tab-explain')?.click()}
        >
          解説を読む
        </button>
      </div>
    </div>
  );
}

/** 正解の直後に出す「次の問題へ」の導線。ページで最も目立つボタン。 */
function NextProblemCta({ slug, order }: { slug: string; order: NavProblem[] }) {
  const progress = useProgress();
  const next = nextProblem(order, slug);
  const solvedFn = (s: string) => problemStatus(progress, s) === 'solved';
  const unsolved = nextUnsolved(order, slug, solvedFn);
  // 次の問題が未正解なら「次へ」だけで十分。正解済みのときだけ未正解の問題への近道を添える
  const showUnsolved = unsolved !== null && (next === null || solvedFn(next.slug));
  const ref = useRef<HTMLAnchorElement>(null);
  return (
    <div className="space-y-2" data-testid="next-cta">
      {next ? (
        <a
          ref={ref}
          href={`/problems/${next.slug}/`}
          data-testid="next-link"
          className="group flex items-center justify-between gap-4 rounded-xl border border-accent bg-accent px-5 py-4 text-ink-950 no-underline shadow-[0_0_0_4px_rgba(143,166,255,0.18)] transition hover:bg-accent-strong hover:shadow-[0_0_0_6px_rgba(143,166,255,0.25)]"
        >
          <span className="min-w-0">
            <span className="mono block text-xs font-semibold tracking-wider opacity-70">次の問題 →</span>
            <span className="mt-0.5 block text-lg leading-snug font-bold">
              <span className="sr-only">次の問題へ：</span>
              {next.title}
            </span>
            {next.difficulty && (
              <span className="mono mt-1 inline-block rounded bg-ink-950/15 px-1.5 text-xs font-semibold">
                {DIFFICULTY_LABEL[next.difficulty as Difficulty]}
              </span>
            )}
          </span>
          <span aria-hidden="true" className="mono text-3xl transition-transform group-hover:translate-x-1">
            →
          </span>
        </a>
      ) : (
        <div className="rounded-lg border border-ink-600 bg-ink-900 p-4 text-sm">
          <p className="font-bold text-fg-strong">全問題の最後です</p>
          <a href="/" className="mt-1 inline-block text-accent underline">
            コース一覧へ
          </a>
        </div>
      )}
      {showUnsolved && unsolved && (
        <a href={`/problems/${unsolved.slug}/`} className="btn btn-secondary w-full justify-between no-underline">
          <span>未正解の問題へ：{unsolved.title}</span>
          <span aria-hidden="true">→</span>
        </a>
      )}
    </div>
  );
}
