import type { ProblemStatus } from '../lib/progress';

const LABEL: Record<ProblemStatus, string> = {
  solved: '正解',
  attempted: '不正解',
  untouched: '未着手',
};

const STYLE: Record<ProblemStatus, string> = {
  solved: 'border-ok bg-ok text-ink-950',
  attempted: 'border-warn/70 bg-warn-dim text-warn',
  untouched: 'border-ink-500 text-transparent',
};

const MARK: Record<ProblemStatus, string> = { solved: '✓', attempted: '✗', untouched: '' };

/** 問題の状態アイコン（正解: 緑の塗り ✓ / 不正解: 琥珀の ✗ / 未着手: 空の輪）。読み上げ用テキスト付き。 */
export default function StatusIcon({ status, className = '' }: { status: ProblemStatus; className?: string }) {
  return (
    <span
      data-status={status}
      className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border text-[11px] leading-none font-bold ${STYLE[status]} ${className}`}
    >
      <span aria-hidden="true">{MARK[status]}</span>
      <span className="sr-only">{LABEL[status]}</span>
    </span>
  );
}
