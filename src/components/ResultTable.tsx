import { isNumericOid } from '../lib/judge/normalize';
import type { DiffMarks } from '../lib/judge/diff';
import type { ResultSet } from '../lib/judge/types';

interface Props {
  result: ResultSet;
  /** 先頭から表示する最大行数 */
  maxRows?: number;
  /** 強調する行・セル（不正解の差分表示） */
  marks?: DiffMarks | null;
  caption: string;
}

function format(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** 結果表。末尾に psql 風の「(N rows)」を付ける。 */
export default function ResultTable({ result, maxRows = 100, marks = null, caption }: Props) {
  const rows = result.rows.slice(0, maxRows);
  return (
    <div>
      <div className="table-scroll max-h-72 overflow-y-auto">
        <table className="data-table">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0">
            <tr>
              <th scope="col" className="is-idx">
                #
              </th>
              {result.fields.map((f, i) => (
                <th scope="col" key={i}>
                  {f.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className={marks?.rows.has(r) ? 'is-diff' : undefined}>
                <td className="is-idx">{r + 1}</td>
                {row.map((v, c) => {
                  const diffCell = marks?.cell?.row === r && marks.cell.col === c;
                  const cls = [
                    v === null || v === undefined ? 'is-null' : isNumericOid(result.fields[c].dataTypeID) ? 'is-num' : '',
                    diffCell ? 'is-diff-cell' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <td key={c} className={cls || undefined}>
                      {format(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mono mt-1.5 text-xs text-mute">
        ({result.rows.length} {result.rows.length === 1 ? 'row' : 'rows'})
        {result.rows.length > rows.length && ` 先頭 ${rows.length} 行を表示`}
      </p>
    </div>
  );
}
