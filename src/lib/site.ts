/** 運営者情報など、サイト全体で共有する定数 */
export const OPERATOR = { name: 'latte-y', url: 'https://github.com/latte-y' } as const;
export const REPO_URL = 'https://github.com/latte-y/sqler';
/** 問い合わせ用 Google フォーム。未設定なら null（ページ側で「準備中」と表示） */
export const CONTACT_FORM_URL = import.meta.env.PUBLIC_CONTACT_FORM_URL?.trim() || null;
/** PostgreSQL の商標表記（https://www.postgresql.org/about/policies/trademarks/） */
export const POSTGRES_NOTICE =
  'Postgres および PostgreSQL は、PostgreSQL Community Association of Canada の商標または登録商標です。sqler は、同団体および PostgreSQL プロジェクトと提携しておらず、後援や承認を受けたものでもありません。';
/** フッターなどに並べるサイト情報へのリンク */
export const SITE_LINKS = [
  { href: '/tips/', label: 'SQL Tips' },
  { href: '/about/', label: '運営者情報' },
  { href: '/privacy/', label: 'プライバシーポリシー' },
  { href: '/licenses/', label: 'ライセンス' },
  { href: REPO_URL, label: 'GitHub' },
] as const;
