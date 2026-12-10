import { useState } from 'react';
import { track } from '../lib/track';

interface Props {
  slug: string;
  hints: string[];
}

/** ヒントを 1 つずつ開く。 */
export default function Hints({ slug, hints }: Props) {
  const [shown, setShown] = useState(0);
  if (hints.length === 0) return null;
  return (
    <section aria-label="ヒント" className="rounded-lg border border-ink-600 bg-ink-900 p-4">
      <h2 className="flex items-center gap-2 text-sm font-bold text-fg-strong">
        <span aria-hidden="true" className="text-warn">💡</span>ヒント
      </h2>
      {shown > 0 && (
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed marker:text-dim">
          {hints.slice(0, shown).map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ol>
      )}
      {shown < hints.length ? (
        <button
          type="button"
          onClick={() => {
            setShown(shown + 1);
            track('hint_open', { slug, index: shown });
          }}
          className="btn btn-secondary mt-3 !text-[13px]"
        >
          {shown === 0 ? 'ヒントを見る' : '次のヒントを見る'}
          <span className="mono text-mute">
            {shown + 1}/{hints.length}
          </span>
        </button>
      ) : (
        <p className="mt-2 text-xs text-mute">ヒントはここまでです。</p>
      )}
    </section>
  );
}
