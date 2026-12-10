import type { Difficulty } from '../lib/gamification';
import type { NavProblem } from '../lib/navigation';
import { continueTarget } from '../lib/continue';
import { useStats } from './useProgress';

/** トップページ: 進捗があるときだけ、レベル・連続日数・続きから解くボタンを出す。 */
export default function HomeProgress({
  difficulties,
  order,
}: {
  difficulties: Record<string, Difficulty>;
  order: NavProblem[];
}) {
  const { ready, hasProgress, level, xp, streak, data, solvedCount } = useStats(difficulties);
  if (!ready || !hasProgress) return null;
  const target = continueTarget(order, data);
  return (
    <div className="panel pop-in mt-8 max-w-xl p-4" data-testid="home-progress">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <p className="mono text-lg font-bold text-accent">
          Lv.{level.level} <span className="font-sans text-base text-fg-strong">{level.title}</span>
        </p>
        <p className="mono text-sm text-warn">
          <span aria-hidden="true">🔥</span> {streak.current} 日連続
        </p>
        <p className="mono text-xs text-mute">
          {xp} XP ・ {solvedCount} / {order.length} 問
        </p>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink-600" aria-hidden="true">
        <div className="h-full rounded-full bg-accent" style={{ width: `${level.ratio * 100}%` }} />
      </div>
      {streak.atRisk && (
        <p className="mt-2 text-sm text-warn">今日解くと {streak.current + 1} 日連続になります。</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {target ? (
          <a href={`/problems/${target.slug}/`} className="btn btn-primary no-underline" data-testid="continue-link">
            続きから解く：{target.title} →
          </a>
        ) : (
          <p className="text-sm text-ok">全問題を正解しました。おめでとうございます！</p>
        )}
        <a href="/me/" className="btn btn-secondary no-underline">
          マイページ
        </a>
      </div>
    </div>
  );
}
