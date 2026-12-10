import { countStatuses } from '../lib/progress';
import { useProgressState } from './useProgress';

/** コースの進捗（N / M と正解・不正解のバー）。SSR は未着手として描画し、マウント後に実データへ。 */
export default function CourseProgress({ slugs, className = '' }: { slugs: string[]; className?: string }) {
  const { data, ready } = useProgressState();
  const c = countStatuses(data, slugs);
  const pct = (n: number) => (c.total === 0 ? 0 : (n / c.total) * 100);
  return (
    <div className={className} data-testid="course-progress" aria-live="polite">
      <div className="mono flex items-baseline justify-between text-xs text-mute">
        <span>
          <span className={ready && c.solved > 0 ? 'text-ok' : ''}>{ready ? c.solved : 0}</span> / {c.total} 問 正解
        </span>
        {ready && c.attempted > 0 && <span className="text-warn">不正解 {c.attempted}</span>}
      </div>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-ink-600" aria-hidden="true">
        <div className="bg-ok transition-[width] duration-500" style={{ width: `${ready ? pct(c.solved) : 0}%` }} />
        <div className="bg-warn transition-[width] duration-500" style={{ width: `${ready ? pct(c.attempted) : 0}%` }} />
      </div>
    </div>
  );
}
