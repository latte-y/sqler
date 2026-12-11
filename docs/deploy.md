# 公開手順（Cloudflare Pages）

sqler を Cloudflare Pages の無料サブドメイン（`<プロジェクト名>.pages.dev`）で公開するための手順書です。仕様は [spec.md](spec.md) の「12. 公開準備」を参照してください。

必要なもの：GitHub アカウント（リポジトリ `latte-y/sqler`）、Google アカウント（GA4・Google フォーム・Search Console 用）、Cloudflare アカウント（無料）。

## 1. Cloudflare Pages にデプロイする

1. [Cloudflare](https://dash.cloudflare.com/sign-up) でアカウントを作成する（無料プランで足ります）。
2. ダッシュボードの左メニュー **Workers & Pages** → **Create application** → **Pages** タブ → **Connect to Git** を選ぶ。
3. GitHub と連携する（初回は Cloudflare Pages アプリのインストールを求められる）。リポジトリは `latte-y/sqler` だけに許可すれば十分です。
4. リポジトリ `latte-y/sqler` を選び **Begin setup**。
5. ビルド設定：

   | 項目 | 値 |
   | --- | --- |
   | Project name | 希望の名前（例 `sqler`）。これが `https://<Project name>.pages.dev` になる |
   | Production branch | `main` |
   | Framework preset | `Astro`（選ばず None でも可） |
   | Build command | `npm run build` |
   | Build output directory | `dist` |

6. **Environment variables (advanced)** に次を設定する（Production / Preview の両方に入れておくと安全）。

   | 変数名 | 値 | 備考 |
   | --- | --- | --- |
   | `NODE_VERSION` | `24` | 必須。CI と同じ Node.js を使う |
   | `SITE_URL` | `https://<Project name>.pages.dev` | 末尾スラッシュなし。canonical / OGP / sitemap / robots.txt に使われる |
   | `PUBLIC_GA_ID` | `G-XXXXXXXXXX` | GA4 の測定 ID（手順 3 で取得）。未設定なら GA4 のタグを出さない |
   | `PUBLIC_CONTACT_FORM_URL` | Google フォームの URL | 手順 4 で取得。未設定なら「準備中」と表示される |

   `PUBLIC_` で始まる変数は **ビルド時** にページへ埋め込まれます。後から値を変えたら、再デプロイ（**Deployments** → **Retry deployment**、または空コミットを push）が必要です。

7. **Save and Deploy**。数分でビルドが終わり、`https://<Project name>.pages.dev` で見られるようになります。

### pages.dev のサブドメインについて

- サブドメインは **プロジェクト名** で決まります。他の人がすでに使っている名前だと、`sqler-abc.pages.dev` のように末尾にランダムな文字が付くことがあります。
- **`SITE_URL` は、実際に割り当てられた URL と必ず一致させてください**（デプロイ後に **Workers & Pages** → プロジェクト → **Custom domains** などで確認できます）。違うと canonical・OGP 画像・sitemap の URL がずれます。
- 一度デプロイした後で URL が分かった場合は、`SITE_URL` を修正して再デプロイします。独自ドメインを後で追加するときも、同じように `SITE_URL` を新しいドメインに変えて再デプロイしてください。

## 2. Cloudflare Web Analytics を有効にする（Cookie 不使用のアクセス解析）

コードの変更は不要です。

1. プロジェクトの **Metrics**（または左メニュー **Analytics & Logs** → **Web Analytics**）を開く。
2. **Web Analytics** の **Enable** をクリックする（Pages のダッシュボードから有効化すると、次回のデプロイ時に計測タグが自動で挿入されます）。
3. 有効化した後に再デプロイする（**Retry deployment**）。

配信設定（`public/_headers`）の CSP は、Cloudflare のタグ（`static.cloudflareinsights.com`）と送信先（`cloudflareinsights.com`）を許可済みです。

## 3. Google アナリティクス 4（GA4）の測定 ID を作る

1. [Google アナリティクス](https://analytics.google.com/) にログインし、**管理** → **アカウントを作成**。
2. プロパティを作成（名前 `sqler`、タイムゾーン・通貨は日本）。
3. プラットフォームは **ウェブ** を選び、URL に `https://<Project name>.pages.dev`、ストリーム名に `sqler` を入力。
4. 作成後に表示される **測定 ID**（`G-` で始まる文字列）を、Cloudflare Pages の環境変数 `PUBLIC_GA_ID` に設定して再デプロイする。
5. 確認：デプロイ後、サイトを開いた状態で GA4 の **レポート** → **リアルタイム** にアクセスが出ること。問題を実行・提出すると、イベント `sql_run` / `sql_submit` / `problem_accepted` / `share` / `level_up` / `mysql_hint_shown` などが出ます。
6. 推奨設定：**管理** → **データ収集と変更** → **データ保持** を **14 か月** にする。Google シグナルは有効にしない（広告機能を使わないため）。
7. 必要ならイベントのパラメータ（`problem_slug`、`difficulty`、`result` など）を **管理** → **カスタム定義** でカスタムディメンションとして登録すると、レポートで使えます。

SQL の本文や個人情報は GA4 に送られません（`src/lib/track.ts` の許可リストにあるパラメータだけを送ります）。

## 4. 問い合わせ用の Google フォームを作る

メールアドレスを公開しないため、問い合わせは Google フォームで受け付けます。

1. [Google フォーム](https://forms.google.com/) で新しいフォームを作成する（タイトル例：sqler お問い合わせ）。
2. 項目の例：
   - 種類（ラジオボタン・必須）：問題・解説の誤りの報告 / 不具合の報告 / ご意見・ご要望 / その他
   - 対象の問題（記述式・任意）：問題ページの URL またはタイトル
   - 内容（段落・必須）
   - 返信が必要な場合の連絡先（記述式・任意。「返信が必要な方のみ」と明記）
   項目を変えるときは、`/privacy/` の「お問い合わせで受け取る情報」も合わせて直すこと。
3. **設定** → **回答** で「メールアドレスを収集する」はオフにしておく（連絡先は任意の項目でだけ受け取るため）。
   返信などの対応が終わったら、連絡先を含む回答は削除する（プライバシーポリシーにそう書いています）。
4. **送信** → **リンク** のタブで URL（`https://forms.gle/...`）をコピーする。
5. その URL を環境変数 `PUBLIC_CONTACT_FORM_URL` に設定して再デプロイする。`/about/` と `/privacy/` にリンクが出ます。
6. **回答** タブで「新しい回答についてのメール通知を受け取る」をオンにしておくと、届いたことに気づけます。

## 5. Google Search Console に登録する

1. [Search Console](https://search.google.com/search-console) を開き、**プロパティを追加** → **URL プレフィックス** を選び、`https://<Project name>.pages.dev/` を入力する（pages.dev は DNS を触れないので「ドメイン」プロパティは使えません）。
2. 所有権の確認は次のどちらか。
   - **HTML タグ**：表示された `<meta name="google-site-verification" content="..." />` を `src/layouts/Base.astro` の `<head>` に追加してデプロイする。
   - **HTML ファイル**：ダウンロードした `google<ランダム>.html` を `public/` に置いてデプロイする（`https://<Project name>.pages.dev/google<ランダム>.html` で開けることを確認）。
3. Search Console に戻って **確認**。
4. 左メニュー **サイトマップ** に `sitemap-index.xml` と入力して **送信**。ステータスが「成功しました」になることを確認する。
5. **URL 検査** でトップページと問題ページを 1〜2 枚検査し、**インデックス登録をリクエスト** すると、拾われるのが早くなります。

## 6. 公開後のチェックリスト

- [ ] `https://<Project name>.pages.dev/` が開き、`SITE_URL` と実際の URL が一致している
- [ ] 問題ページで SQL を実行・提出できる（ブラウザの開発者ツールのコンソールに CSP 違反のエラーが出ていない）
- [ ] `/about/` と `/privacy/` が表示され、フッターからリンクできる。問い合わせリンクが「準備中」ではなくフォームになっている
- [ ] ページのソースで `<link rel="canonical">`、`og:image`（`https://<Project name>.pages.dev/og.png`）が正しい URL になっている
- [ ] [Facebook シェアデバッガー](https://developers.facebook.com/tools/debug/) や X への投稿プレビューで OGP 画像（`og.png`）が出る
- [ ] `/robots.txt` と `/sitemap-index.xml` が開ける（sitemap に `/about/` と `/privacy/` が含まれる）
- [ ] レスポンスヘッダーに CSP などが付いている（`curl -I https://<Project name>.pages.dev/`）。`/_astro/` 配下は `Cache-Control: public, max-age=31536000, immutable`
- [ ] GA4 のリアルタイムレポートにアクセスが出る
- [ ] Cloudflare の Web Analytics にアクセスが出る（反映まで数分〜数時間かかることがあります）
- [ ] Search Console でサイトマップが「成功しました」になっている
- [ ] スマホ（iPhone Safari など）で問題を解ける

## 補足

- OGP 画像を作り直すときは `npm run og`（`scripts/generate-og.mjs`。Playwright の Chromium が必要）を実行し、`public/og.png` と `public/apple-touch-icon.png` をコミットします。
- 広告・アフィリエイトを導入する場合は、配信事業者のドメインを `public/_headers` の CSP に追加し、`/privacy/` の「外部送信に関する公表」の表にも追記してください。
- ローカルで全ブラウザの E2E を流すには `npx playwright install webkit firefox` のあと `npm run build && npm run e2e:all`（CI は Chromium のみ）。
