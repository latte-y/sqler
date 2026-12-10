import { useCallback, useEffect, useRef, useState } from 'react';
import { countStatuses, problemStatus } from '../lib/progress';
import StatusIcon from './StatusIcon';
import { useProgress } from './useProgress';

export interface NavCourse {
  id: string;
  title: string;
  problems: { slug: string; order: number; title: string }[];
}

const OPEN_EVENT = 'sqler:nav-open';
const TOGGLE_ID = 'problem-nav-toggle';
const XL_QUERY = '(min-width: 1280px)';
const RAIL_KEY = 'sqler:v1:nav';

const allSlugs = (courses: NavCourse[]) => courses.flatMap((c) => c.problems.map((p) => p.slug));

/** 1280px 未満で、パンくずの横に置く「問題一覧」ボタン。ドロワーは ProblemNav 側が持つ。 */
export function ProblemNavButton({ courses }: { courses: NavCourse[] }) {
  const progress = useProgress();
  const slugs = allSlugs(courses);
  const { solved, total } = countStatuses(progress, slugs);
  return (
    <button
      type="button"
      id={TOGGLE_ID}
      aria-haspopup="dialog"
      aria-controls="problem-nav"
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_EVENT))}
      className="btn btn-secondary mono shrink-0 !px-2.5 !py-1 !text-xs xl:hidden"
    >
      問題一覧（{solved} / {total} 正解）
    </button>
  );
}

export default function ProblemNav({ courses, currentSlug }: { courses: NavCourse[]; currentSlug: string }) {
  const progress = useProgress();
  const slugs = allSlugs(courses);
  const counts = countStatuses(progress, slugs);
  const currentCourseId = courses.find((c) => c.problems.some((p) => p.slug === currentSlug))?.id;

  const [openCourses, setOpenCourses] = useState<Set<string>>(
    () => new Set(currentCourseId ? [currentCourseId] : []),
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  // 折りたたみ（レール）状態。描画前の反映は Base の inline script と html[data-nav] が担い、ここは表示（aria）と保存を担当する
  const [rail, setRail] = useState(false);
  useEffect(() => {
    setRail(document.documentElement.dataset.nav === 'rail');
  }, []);
  const toggleRail = () => {
    const next = !rail;
    setRail(next);
    if (next) document.documentElement.dataset.nav = 'rail';
    else delete document.documentElement.dataset.nav;
    try {
      localStorage.setItem(RAIL_KEY, next ? 'rail' : 'open');
    } catch {
      // 保存できなくても動作は続ける
    }
  };
  const asideRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const close = useCallback(() => setDrawerOpen(false), []);

  // トグルボタンからの「開く」要求
  useEffect(() => {
    const onOpen = () => {
      if (!window.matchMedia(XL_QUERY).matches) setDrawerOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // 画面が広くなったらドロワーは閉じる
  useEffect(() => {
    const mq = window.matchMedia(XL_QUERY);
    const onChange = () => mq.matches && setDrawerOpen(false);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // 今の問題を表示位置までスクロール（マウント時・ドロワーを開いたとき）
  const scrollToCurrent = useCallback(() => {
    asideRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, []);
  useEffect(scrollToCurrent, [scrollToCurrent]);

  // ドロワー開閉に伴うフォーカス・スクロールロック・キー操作
  useEffect(() => {
    if (!drawerOpen) {
      if (wasOpen.current) document.getElementById(TOGGLE_ID)?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    closeBtnRef.current?.focus();
    scrollToCurrent();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== 'Tab' || !asideRef.current) return;
      const focusables = Array.from(
        asideRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen, close, scrollToCurrent]);

  const toggleCourse = (id: string) =>
    setOpenCourses((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const pct = (n: number) => (counts.total === 0 ? 0 : (n / counts.total) * 100);

  return (
    <>
      {drawerOpen && (
        <div
          data-testid="problem-nav-backdrop"
          className="fixed inset-0 z-40 bg-black/60 xl:hidden"
          onClick={close}
          aria-hidden="true"
        />
      )}
      <aside
        id="problem-nav"
        ref={asideRef}
        aria-label="問題一覧"
        role={drawerOpen ? 'dialog' : undefined}
        aria-modal={drawerOpen ? true : undefined}
        className={[
          'flex flex-col bg-ink-800',
          'max-xl:fixed max-xl:inset-y-0 max-xl:left-0 max-xl:z-50 max-xl:w-[88vw] max-xl:max-w-sm max-xl:border-r max-xl:border-ink-600 max-xl:shadow-2xl max-xl:transition-transform',
          drawerOpen ? '' : 'max-xl:invisible max-xl:-translate-x-full',
          'xl:h-full xl:min-h-0 xl:shrink-0 xl:overflow-hidden xl:rounded-lg xl:border xl:border-ink-600',
        ].join(' ')}
      >
        {/* 折りたたみ時の細いレール（xl のみ。CSS が html[data-nav=rail] で出し分ける） */}
        <div className="nav-rail hidden h-full flex-col items-center gap-3 py-2" data-testid="nav-rail">
          <button
            type="button"
            onClick={toggleRail}
            aria-expanded={!rail}
            aria-controls="problem-nav"
            aria-label="問題一覧を開く"
            title="問題一覧を開く"
            className="flex h-8 w-8 items-center justify-center rounded-md text-mute hover:bg-ink-700 hover:text-fg-strong"
          >
            <span aria-hidden="true" className="mono text-sm">»</span>
          </button>
          <span className="mono text-xs text-accent" aria-hidden="true">
            {counts.solved}/{counts.total}
          </span>
          <span className="text-xs tracking-widest text-mute [writing-mode:vertical-rl]" aria-hidden="true">
            問題一覧
          </span>
        </div>

        <div className="nav-full flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-ink-600 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-fg-strong">問題一覧</h2>
              <button
                type="button"
                ref={closeBtnRef}
                onClick={close}
                className="btn btn-secondary !px-2.5 !py-0.5 !text-xs xl:hidden"
              >
                閉じる
              </button>
              <button
                type="button"
                onClick={toggleRail}
                aria-expanded={!rail}
                aria-controls="problem-nav"
                aria-label="問題一覧を折りたたむ"
                title="折りたたむ"
                data-testid="nav-collapse"
                className="hidden h-7 w-7 items-center justify-center rounded-md text-mute hover:bg-ink-700 hover:text-fg-strong xl:flex"
              >
                <span aria-hidden="true" className="mono text-sm">«</span>
              </button>
            </div>
            <p className="mono mt-1 text-xs text-mute">全 {counts.total} 問</p>
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-ink-600" aria-hidden="true">
              <div className="bg-ok transition-[width] duration-500" style={{ width: `${pct(counts.solved)}%` }} />
              <div className="bg-warn transition-[width] duration-500" style={{ width: `${pct(counts.attempted)}%` }} />
            </div>
            <p className="mono mt-2 text-xs text-mute" aria-live="polite">
              <span data-testid="count-solved" className="text-ok">正解 {counts.solved}</span> /{' '}
              <span data-testid="count-attempted" className="text-warn">不正解 {counts.attempted}</span> /{' '}
              <span data-testid="count-untouched">未着手 {counts.untouched}</span>
            </p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1.5">
            {courses.map((c) => {
              if (c.problems.length === 0) {
                return (
                  <div key={c.id} className="flex items-center justify-between px-3.5 py-2 text-sm text-dim">
                    <span>{c.title}</span>
                    <span className="text-xs">準備中</span>
                  </div>
                );
              }
              const open = openCourses.has(c.id);
              const solved = countStatuses(
                progress,
                c.problems.map((p) => p.slug),
              ).solved;
              const listId = `problem-nav-course-${c.id}`;
              return (
                <div key={c.id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => toggleCourse(c.id)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm font-semibold text-fg-strong hover:bg-ink-700"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span aria-hidden="true" className="mono w-3 text-xs text-dim">
                        {open ? '▾' : '▸'}
                      </span>
                      <span className="truncate">{c.title}</span>
                    </span>
                    <span className="mono shrink-0 text-xs font-normal text-mute">
                      {solved}/{c.problems.length}
                    </span>
                  </button>
                  {/* 閉じていても HTML には含める（hidden） */}
                  <ol id={listId} hidden={!open} className="mb-1">
                    {c.problems.map((p) => {
                      const current = p.slug === currentSlug;
                      return (
                        <li key={p.slug}>
                          <a
                            href={`/problems/${p.slug}/`}
                            aria-current={current ? 'page' : undefined}
                            className={[
                              'flex items-start gap-2 border-l-2 py-1.5 pr-3 pl-3.5 text-[13px] leading-snug no-underline',
                              current
                                ? 'border-accent bg-accent-dim/60 font-medium text-fg-strong'
                                : 'border-transparent text-fg hover:bg-ink-700',
                            ].join(' ')}
                          >
                            <StatusIcon status={problemStatus(progress, p.slug)} className="mt-px" />
                            <span className="mono w-5 shrink-0 text-right text-xs leading-[18px] text-dim">{p.order}</span>
                            <span className="line-clamp-2 min-w-0 flex-1">{p.title}</span>
                          </a>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </>
  );
}
