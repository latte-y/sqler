/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** GA4 の測定 ID（G-XXXXXXXXXX）。未設定ならタグを出さない */
  readonly PUBLIC_GA_ID?: string;
  /** 問い合わせ用 Google フォームの URL。未設定なら「準備中」と表示 */
  readonly PUBLIC_CONTACT_FORM_URL?: string;
}
