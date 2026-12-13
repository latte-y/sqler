import type { CourseId } from '../lib/problem-schema';

export interface Course {
  id: CourseId;
  title: string;
  /** 一覧・メタ情報用の短い説明 */
  description: string;
  /** コースページの導入文 */
  intro: string;
  /** コースページの <title> に使う、検索されそうな言い方（後ろに「 全 N 問 - sqler」が付く） */
  seoTitle: string;
}

export const COURSES: Course[] = [
  {
    id: 'basics',
    seoTitle: 'SQL 基礎の練習問題（SELECT・WHERE・GROUP BY）',
    title: '基礎',
    description: 'SELECT・WHERE・ORDER BY・集計など、SQL の基本を身につけるコース。',
    intro:
      'SELECT、WHERE、ORDER BY、GROUP BY、集計関数、NULL の扱いなど、SQL の土台になる書き方を練習します。最初のコースとしておすすめです。',
  },
  {
    id: 'join',
    seoTitle: 'JOIN・サブクエリの SQL 練習問題',
    title: 'JOIN とサブクエリ',
    description: '複数テーブルの結合、外部結合、サブクエリ、自己結合を練習するコース。',
    intro:
      'INNER JOIN と LEFT JOIN の使い分け、サブクエリ、自己結合など、複数のテーブルを組み合わせるクエリを練習します。実務や面接でよく問われる分野です。',
  },
  {
    id: 'window',
    seoTitle: 'ウィンドウ関数の SQL 練習問題',
    title: 'ウィンドウ関数',
    description: 'RANK・ROW_NUMBER・LAG・累計など、ウィンドウ関数を使いこなすコース。',
    intro:
      'カテゴリごとの順位付け、前月比、累計といった分析クエリに欠かせないウィンドウ関数を練習します。',
  },
  {
    id: 'analytics',
    seoTitle: 'データ分析の SQL 練習問題',
    title: 'データ分析',
    description: '月次売上・リピート率・ABC 分析など、実務のデータ分析に近い問題のコース。',
    intro: '月次売上、新規とリピート、ABC 分析、RFM など、EC サイトのデータ分析でよく使う集計クエリを練習します。',
  },
  {
    id: 'pitfalls',
    seoTitle: 'SQL のつまずきポイント練習問題',
    title: 'つまずきポイント',
    description: 'NULL・重複・集計の落とし穴など、間違えやすい書き方を集めたコース。',
    intro: 'NULL の比較、JOIN による行の増殖、集計の落とし穴など、ミスしやすいポイントを練習します。',
  },
  {
    id: 'exam',
    seoTitle: '情報処理試験の SQL 練習問題（基本情報・応用情報・DB スペシャリスト）',
    title: '試験対策',
    description: '基本情報・応用情報・DB スペシャリスト試験で問われる SQL の練習コース。',
    intro:
      '情報処理試験（基本情報技術者・応用情報技術者・データベーススペシャリスト）で問われる SQL を、オリジナル問題で練習します。',
  },
];

export const COURSE_BY_ID: Record<CourseId, Course> = Object.fromEntries(
  COURSES.map((c) => [c.id, c]),
) as Record<CourseId, Course>;

export { DIFFICULTY_LABEL } from './difficulty';

export const DATASET_LABEL = { ec: 'ECサイト', company: '社員・部署' } as const;
