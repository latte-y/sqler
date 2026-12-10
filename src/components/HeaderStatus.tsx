import type { Difficulty } from '../lib/gamification';
import { useStats } from './useProgress';

/**
 * ヘッダーのレベル・XP バー・連続日数。マイページへのリンク。
 * SSR・水和前は同じ寸法の中立なプレースホルダー（レイアウトがずれない）。
 */
export default function HeaderStatus({ difficulties }: { difficulties: Record<string, Difficulty> }) {
  const { ready, level, xp, streak } = useStats(difficulties);
  const label = ready
    ? `マイページ。レベル ${level.level} ${level.title}、累計 ${xp} XP、連続 ${streak.current} 日`
    : 'マイページ';
  return (
    <a
      href="/me/"
      aria-label={label}
      title={ready ? `Lv.${level.level} ${level.title} ・ ${xp} XP${level.nextMin ? ` ・ 次のレベルまで ${level.remaining} XP` : ''}` : undefined}
      data-testid="header-status"
      data-ready={ready ? 'true' : 'false'}
      className="mono flex h-8 items-center gap-2.5 rounded-md border border-ink-600 bg-ink-800 px-2.5 text-xs text-fg no-underline transition-colors hover:border-accent/60"
    >
      <span className="flex min-w-[2.25rem] items-center gap-1.5 font-semibold text-accent" data-testid="header-level">
        <span>{ready ? `Lv.${level.level}` : 'Lv.–'}</span>
      </span>
      <span
        className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-ink-600 sm:block"
        role="presentation"
        aria-hidden="true"
      >
        <span
          className="block h-full rounded-full bg-accent transition-[width] duration-500"
          style={{ width: ready ? `${Math.round(level.ratio * 100)}%` : '0%' }}
        />
      </span>
      <span className={`flex min-w-[2.75rem] items-center gap-1 ${ready && streak.current > 0 ? 'text-warn' : 'text-mute'}`} data-testid="header-streak">
        <span aria-hidden="true">🔥</span>
        <span>{ready ? streak.current : '–'}</span>
        <span className="hidden sm:inline">日</span>
      </span>
    </a>
  );
}
