/** 運営者情報など、サイト全体で共有する定数 */
export const OPERATOR = { name: 'latte-y', url: 'https://github.com/latte-y' } as const;
export const REPO_URL = 'https://github.com/latte-y/sqler';
/** 問い合わせ用 Google フォーム。未設定なら null（ページ側で「準備中」と表示） */
export const CONTACT_FORM_URL = import.meta.env.PUBLIC_CONTACT_FORM_URL?.trim() || null;
