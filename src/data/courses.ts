import type { CourseId } from '../lib/problem-schema';

/** コースの道筋（docs/spec.md 13 章）。0 は道筋の外（試験対策） */
export type PartId = 1 | 2 | 3 | 0;

export const PARTS: { id: PartId; label: string; title: string; description: string }[] = [
  { id: 1, label: '第 1 部', title: 'SQL を書く', description: 'SELECT から JOIN、ウィンドウ関数まで。間違えやすい書き方もここで押さえます。' },
  { id: 2, label: '第 2 部', title: 'データを読む', description: '売上や行動ログから、業務の問いに答える集計を書きます。' },
  { id: 3, label: '第 3 部', title: 'データを作る', description: 'データの品質を確かめ、テーブルを設計し、データを取り込む側の SQL を書きます。' },
  { id: 0, label: 'そのほか', title: '資格試験', description: '基本情報・応用情報・DB スペシャリスト試験で問われる SQL を練習します。' },
];

export interface Course {
  id: CourseId;
  part: PartId;
  title: string;
  /** 一覧・メタ情報用の短い説明 */
  description: string;
  /** コースページの導入文 */
  intro: string;
  /** コースページの <title> に使う、検索されそうな言い方（後ろに「 全 N 問 - sqler」が付く） */
  seoTitle: string;
}

/** 並び順がそのまま学ぶ順番（「次の問題」もこの順にコースをまたいで進む） */
export const COURSES: Course[] = [
  {
    id: 'basics',
    part: 1,
    seoTitle: 'SQL 基礎の練習問題（SELECT・WHERE・GROUP BY）',
    title: '基礎',
    description: 'SELECT・WHERE・ORDER BY・集計など、SQL の基本を身につけるコース。',
    intro:
      'SELECT、WHERE、ORDER BY、GROUP BY、集計関数、NULL の扱いなど、SQL の土台になる書き方を練習します。最初のコースとしておすすめです。',
  },
  {
    id: 'join',
    part: 1,
    seoTitle: 'JOIN・サブクエリの SQL 練習問題',
    title: 'JOIN とサブクエリ',
    description: '複数テーブルの結合、外部結合、サブクエリ、自己結合を練習するコース。',
    intro:
      'INNER JOIN と LEFT JOIN の使い分け、サブクエリ、自己結合など、複数のテーブルを組み合わせるクエリを練習します。実務や面接でよく問われる分野です。',
  },
  {
    id: 'window',
    part: 1,
    seoTitle: 'ウィンドウ関数の SQL 練習問題',
    title: 'ウィンドウ関数',
    description: 'RANK・ROW_NUMBER・LAG・累計など、ウィンドウ関数を使いこなすコース。',
    intro:
      'カテゴリごとの順位付け、前月比、累計といった分析クエリに欠かせないウィンドウ関数を練習します。',
  },
  {
    id: 'pitfalls',
    part: 1,
    seoTitle: 'SQL のつまずきポイント練習問題',
    title: 'つまずきポイント',
    description: 'NULL・重複・集計の落とし穴など、間違えやすい書き方を集めたコース。',
    intro: 'NULL の比較、JOIN による行の増殖、集計の落とし穴など、エラーにならないのに結果が違う書き方を見抜く練習をします。',
  },
  {
    id: 'analytics',
    part: 2,
    seoTitle: '売上データ分析の SQL 練習問題（月次売上・リピート率・ABC 分析）',
    title: '売上データの分析',
    description: '月次売上・リピート率・ABC 分析など、EC の売上データを分析するコース。',
    intro: '月次売上、新規とリピート、ABC 分析、RFM など、EC サイトのデータ分析でよく使う集計クエリを練習します。',
  },
  {
    id: 'logs',
    part: 2,
    seoTitle: '行動ログ分析の SQL 練習問題（セッション・ファネル・継続率）',
    title: '行動ログの分析',
    description: 'セッション化・ファネル・継続率など、アプリの行動ログを分析するコース。',
    intro: 'アプリやサイトの行動ログから、セッション、ファネル、継続率（コホート）などを求める集計を練習します。',
  },
  {
    id: 'quality',
    part: 3,
    seoTitle: 'データ品質チェックの SQL 練習問題',
    title: 'データ品質チェック',
    description: '欠損・重複・参照切れ・件数のずれなど、データの品質を SQL で確かめるコース。',
    intro: 'NULL の割合、重複キー、参照先のないデータ、取り込み前後の件数のずれなど、データの品質を確かめる SQL を練習します。',
  },
  {
    id: 'modeling',
    part: 3,
    seoTitle: 'データモデリングの SQL 練習問題（ファクト・ディメンション）',
    title: 'データモデリング',
    description: 'ファクトとディメンションなど、分析しやすいテーブルを設計して作るコース。',
    intro: '注文データからファクトテーブルとディメンションテーブルを作るなど、分析しやすいテーブルの設計を練習します。',
  },
  {
    id: 'etl',
    part: 3,
    seoTitle: 'ETL の SQL 練習問題（増分ロード・MERGE・SCD）',
    title: 'ETL を SQL で書く',
    description: '増分ロード・MERGE・重複除去・履歴管理など、データを取り込む SQL のコース。',
    intro: '増分ロード、MERGE による更新と追加、重複の除去、変更履歴の管理（SCD）など、データを取り込む側の SQL を練習します。',
  },
  {
    id: 'exam',
    part: 0,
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

export const DATASET_LABEL = { ec: 'ECサイト', company: '社員・部署', staging: '取り込みデータ', events: '行動ログ', warehouse: 'DWH' } as const;
