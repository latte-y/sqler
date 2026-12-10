import type { LevelInfo } from '../lib/gamification';

/** レベルと XP バー */
export function LevelCard({ level, ready, className = '' }: { level: LevelInfo; ready: boolean; className?: string }) {
  return (
    <div className={`panel p-4 ${className}`} data-testid="level-card">
      <div className="flex items-baseline justify-between gap-3">
        <p className="mono text-2xl font-bold text-accent" data-testid="me-level-num">
          Lv.{ready ? level.level : '–'}
        </p>
        <p className="font-semibold text-fg-strong">{ready ? level.title : ''}</p>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-ink-600"
        role="progressbar"
        aria-label="次のレベルまで"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(level.ratio * 100)}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent to-ok transition-[width] duration-700"
          style={{ width: `${ready ? level.ratio * 100 : 0}%` }}
        />
      </div>
      <p className="mono mt-2 text-xs text-mute">
        {ready ? (
          level.nextMin ? (
            <>
              <span data-testid="me-xp">{level.xp}</span> / {level.nextMin} XP ・ 次は Lv.{level.level + 1} {level.nextTitle}
            </>
          ) : (
            <>
              <span data-testid="me-xp">{level.xp}</span> XP ・ 最高レベル
            </>
          )
        ) : (
          '–'
        )}
      </p>
    </div>
  );
}
