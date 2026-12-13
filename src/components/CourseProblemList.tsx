import { countStatuses, problemStatus } from '../lib/progress';
import StatusIcon from './StatusIcon';
import { useProgress } from './useProgress';

export interface CourseProblemItem {
  slug: string;
  order: number;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  difficultyLabel: string;
  tags: string[];
}

const BADGE: Record<CourseProblemItem['difficulty'], string> = {
  easy: 'chip-easy',
  medium: 'chip-medium',
  hard: 'chip-hard',
};

/** 問題一覧。状態は localStorage から読む（SSR 時は未着手として描画）。 */
export default function CourseProblemList({ items }: { items: CourseProblemItem[] }) {
  const progress = useProgress();
  const counts = countStatuses(
    progress,
    items.map((i) => i.slug),
  );
  const pct = (n: number) => (items.length === 0 ? 0 : (n / items.length) * 100);

  return (
    <div>
      <div className="mb-3 max-w-md" aria-live="polite">
        <p className="mono text-sm text-mute">
          正解済み <span className="text-ok">{counts.solved}</span> / {items.length} 問
          {counts.attempted > 0 && <span className="ml-2 text-warn">（不正解 {counts.attempted} 問）</span>}
        </p>
        <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-ink-600" aria-hidden="true">
          <div className="bg-ok transition-[width] duration-500" style={{ width: `${pct(counts.solved)}%` }} />
          <div className="bg-warn transition-[width] duration-500" style={{ width: `${pct(counts.attempted)}%` }} />
        </div>
      </div>
      <ol className="card divide-y divide-ink-600 overflow-hidden rounded-lg border border-ink-600 bg-ink-800">
        {items.map((p) => (
          <li key={p.slug}>
            <a
              href={`/problems/${p.slug}/`}
              className="group flex items-start gap-3 px-4 py-3 text-fg no-underline transition-colors hover:bg-ink-700"
            >
              <StatusIcon status={problemStatus(progress, p.slug)} className="mt-1.5" />
              <span className="mono w-6 shrink-0 pt-px text-right text-sm leading-8 text-dim">{p.order}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-fg-strong group-hover:text-accent-strong">{p.title}</span>
                <span className="mt-1 flex flex-wrap gap-1.5">
                  <span className={`chip ${BADGE[p.difficulty]}`}>{p.difficultyLabel}</span>
                  {p.tags.map((t) => (
                    <span key={t} className="chip chip-tag">
                      {t}
                    </span>
                  ))}
                </span>
              </span>
              <span aria-hidden="true" className="mono self-center text-dim transition-transform group-hover:translate-x-0.5 group-hover:text-accent">
                →
              </span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
