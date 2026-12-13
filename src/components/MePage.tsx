import { useEffect, useRef } from 'react';
import { buildHeatmap, type Difficulty } from '../lib/gamification';
import type { NavProblem } from '../lib/navigation';
import { continueTarget } from '../lib/continue';
import { countStatuses } from '../lib/progress';
import { useStats } from './useProgress';
import { LevelCard } from './StatsBlocks';

export interface MeCourse {
  id: string;
  title: string;
  slugs: string[];
}

const HEAT = ['bg-ink-700 border-ink-600', 'bg-heat-1 border-heat-1-border', 'bg-heat-2 border-heat-2-border', 'bg-heat-3 border-heat-3-border', 'bg-ok border-ok'];

function Heatmap({ days }: { days: Record<string, number> }) {
  const today = new Date();
  const grid = buildHeatmap(days, today, 20);
  const total = Object.values(days).reduce((a, b) => a + b, 0);
  const active = grid.flat().filter((c) => !c.future && c.count > 0);
  // 月ラベル: 列の先頭（日曜）の月が前の列と変わったところに出す
  const labels = grid.map((col, i) => {
    const m = Number(col[0].date.slice(5, 7));
    const prev = i > 0 ? Number(grid[i - 1][0].date.slice(5, 7)) : -1;
    return m !== prev ? `${m}月` : '';
  });
  // 近すぎるラベルは重なるので間引く（直前のラベルから 3 列以上あけて出す）
  let lastLabel = -10;
  labels.forEach((l, i) => {
    if (!l) return;
    if (i - lastLabel < 3) labels[i] = '';
    else lastLabel = i;
  });
  // 狭い画面では横スクロールになるので、最新の週（右端）が見える位置から表示する
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  return (
    <div data-testid="heatmap">
      <div ref={scroller} className="overflow-x-auto pb-1">
        <div className="inline-grid grid-cols-[auto_auto] gap-x-2">
          <span />
          <div className="mono grid grid-flow-col gap-[3px] text-[10px] text-mute" style={{ gridTemplateColumns: 'repeat(20, 14px)' }} aria-hidden="true">
            {labels.map((l, i) => (
              <span key={i} className="whitespace-nowrap">{l}</span>
            ))}
          </div>
          <div className="mono grid gap-[3px] text-[10px] text-mute" style={{ gridTemplateRows: 'repeat(7, 14px)' }} aria-hidden="true">
            {['', '月', '', '水', '', '金', ''].map((d, i) => (
              <span key={i} className="leading-[14px]">{d}</span>
            ))}
          </div>
          <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: 'repeat(7, 14px)', gridTemplateColumns: 'repeat(20, 14px)' }} aria-hidden="true">
            {grid.flat().map((c) => (
              <span
                key={c.date}
                title={c.future ? undefined : `${c.date}：${c.count} 回正解`}
                data-level={c.level}
                className={`h-[14px] w-[14px] rounded-[3px] border ${c.future ? 'border-transparent' : HEAT[c.level]}`}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="mono mt-2 flex items-center justify-between gap-3 text-xs text-mute">
        <span>直近 20 週で {active.length} 日・{total} 回正解</span>
        <span className="flex items-center gap-1" aria-hidden="true">
          少
          {HEAT.map((c, i) => (
            <span key={i} className={`h-[12px] w-[12px] rounded-[3px] border ${c}`} />
          ))}
          多
        </span>
      </div>
      <ul className="sr-only">
        {active.map((c) => (
          <li key={c.date}>
            {c.date}：{c.count} 回正解
          </li>
        ))}
      </ul>
    </div>
  );
}

/** マイページ: レベル・XP・連続日数・最長連続・コース別進捗・ヒートマップ・続きから解く */
export default function MePage({
  difficulties,
  order,
  courses,
}: {
  difficulties: Record<string, Difficulty>;
  order: NavProblem[];
  courses: MeCourse[];
}) {
  const { ready, hasProgress, level, xp, streak, data, solvedCount } = useStats(difficulties);
  const target = continueTarget(order, data);
  const rows: [string, string][] = [
    ['level', `${level.level} ${level.title}`],
    ['total_xp', String(xp)],
    ['solved', `${solvedCount} / ${order.length}`],
    ['streak', `${streak.current} ${streak.current === 1 ? 'day' : 'days'}`],
    ['longest_streak', `${streak.longest} ${streak.longest === 1 ? 'day' : 'days'}`],
  ];
  return (
    <div className="space-y-8" data-testid="me-page" data-ready={ready ? 'true' : 'false'}>
      <div className="grid gap-4 md:grid-cols-2">
        <LevelCard level={level} ready={ready} />
        <div className="panel mono p-4 text-sm" data-testid="me-stats">
          <p className="text-dim">-[ RECORD 1 ]--------------</p>
          <dl>
            {rows.map(([k, v]) => (
              <div key={k} className="flex gap-2 leading-7">
                <dt className="w-36 shrink-0 text-mute">{k}</dt>
                <dd className="min-w-0 text-fg-strong" data-testid={`me-${k}`}>
                  <span className="text-dim">| </span>
                  {ready ? v : '–'}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {ready && target ? (
          <a href={`/problems/${target.slug}/`} className="btn btn-primary !px-5 !py-2.5 !text-base no-underline" data-testid="continue-link">
            続きから解く：{target.title} →
          </a>
        ) : ready ? (
          <p className="text-ok">全問題を正解しました。おめでとうございます！</p>
        ) : null}
        {ready && streak.atRisk && <p className="text-sm text-warn">今日解くと {streak.current + 1} 日連続になります。</p>}
        {ready && !hasProgress && <p className="text-sm text-mute">まだ記録がありません。最初の 1 問から始めましょう。</p>}
      </div>

      <section aria-labelledby="heat-h">
        <h2 id="heat-h" className="mb-3 text-sm font-bold text-fg-strong">
          正解した日 <span className="mono ml-1 font-normal text-mute">直近 20 週</span>
        </h2>
        <div className="panel p-4">
          <Heatmap days={data.days ?? {}} />
        </div>
      </section>

      <section aria-labelledby="course-h">
        <h2 id="course-h" className="mb-3 text-sm font-bold text-fg-strong">コース別の進捗</h2>
        <ul className="panel divide-y divide-ink-600">
          {courses.map((c) => {
            const n = countStatuses(data, c.slugs);
            const pct = n.total === 0 ? 0 : (n.solved / n.total) * 100;
            return (
              <li key={c.id} className="flex items-center gap-4 px-4 py-3" data-testid={`me-course-${c.id}`}>
                <span className="w-40 shrink-0 font-medium text-fg-strong">{c.title}</span>
                {n.total === 0 ? (
                  <span className="text-sm text-dim">準備中</span>
                ) : (
                  <>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-600" aria-hidden="true">
                      <span className="block h-full rounded-full bg-ok transition-[width] duration-700" style={{ width: `${ready ? pct : 0}%` }} />
                    </span>
                    <span className="mono w-16 shrink-0 text-right text-sm text-mute">
                      {ready ? n.solved : 0} / {n.total}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
