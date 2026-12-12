# 公開手順（Cloudflare Workers + GitHub Actions）

sqler を `https://sqler.dev` で公開するための手順書です。仕様は [spec.md](spec.md) の「12. 公開準備」を参照してください。

**仕組み**：`main` に push すると GitHub Actions（`.github/workflows/ci.yml`）がテストを流し、**全部通ったときだけ** Cloudflare に公開します。配信は Cloudflare Workers の静的アセット機能（サーバー側のコードなし。静的ファイルへのアクセスは無料・無制限）で、設定は `wrangler.jsonc` にあります。

必要なもの：GitHub アカウント（リポジトリ `latte-y/sqler`）、Cloudflare アカウント（無料プラン。ドメイン代は別）、Google アカウント（GA4・Google フォーム・Search Console 用）。

## 1. Cloudflare に公開する

画面の名前は、Cloudflare の日本語表示（2026 年 12 月時点）に合わせています。左のメニューは、アカウント全体のもの（**アカウント ホーム** など）と、ドメインを選んだときのもの（**DNS**・**SSL/TLS**・**セキュリティ** など）で切り替わります。

### 1-1. ドメインを買う

1. 左のメニューの **ドメイン** → **登録** → **ドメインを購入** で `sqler.dev` を検索して購入する。
2. 同じ **登録** の一覧で、`sqler.dev` の **ステータス** が **アクティブ**、**自動更新** がオンになっていることを確認する。

DNS レコードは手で作らないでください。初回の公開時に、DNS レコードと証明書が自動で用意されます（同じ名前の CNAME レコードが先にあると失敗します）。

### 1-2. ドメインとアカウントの安全設定

**アカウント**

| 場所 | 設定 | おすすめ | 理由 |
| --- | --- | --- | --- |
| 右上の人のアイコン → **ユーザー設定** → **認証** | **2 要素認証** の **モバイル アプリの認証** | **設定する** | ドメインとサイトを乗っ取られないため。Google でログインしている場合も、Google アカウント側の 2 段階認証と合わせて設定しておく。リカバリーコードも保管する |

**ドメイン（`sqler.dev` を選んでから）**

| 場所 | 設定 | おすすめ | 理由 |
| --- | --- | --- | --- |
| **SSL/TLS** → **エッジ証明書** | **常に HTTPS を使用** | **オン** | http で来たアクセスを https に転送する |
| 同上 | **HTTPS の自動リライト** | **オン** | 害はない（sqler に http のリンクはない） |
| 同上 | **最小 TLS バージョン** | **TLS 1.2** | 初期値は TLS 1.0。古い暗号方式を断る。今のブラウザは問題なく開ける |
| 同上 | **HTTP Strict Transport Security (HSTS)** | **触らない** | `.dev` はブラウザ側で最初から https 専用になっている。設定を誤ると戻しにくい |
| **SSL/TLS** → **概要** | **SSL/TLS 暗号化** | **既定のまま** | sqler には Cloudflare の外のサーバーがないので関係しない |
| **概要** → **クイック スタート ガイド** → **セキュリティ** | **Page Shield** | **オフ** | 無料プランは監視だけで通知がない。CSP で読み込み元はすでに絞っている。オンにすると訪問者のブラウザから Cloudflare へ報告が送られ、プライバシーポリシーの外部送信の表に追記が要る（**セキュリティ** → **設定** の **継続的なスクリプト監視** と同じもの） |
| 同上 | **漏洩した資格情報の検出** | **アクティブ化しない** | ログインやパスワード入力がないサイトなので、対象になる通信がない |
| 同上（**セキュリティ** → **設定** の **ボット トラフィック** にもある） | **Bot Fight モード** | **オフ** | GitHub Actions から公開後の確認をするとき、ボットと判定されて失敗するおそれがある |
| **セキュリティ** → **設定** → **ボット トラフィック** | **AI クローラーとエージェントのアクセス ポリシー**、**AI ラビリンス** | **既定のまま** | AI 検索からの流入も集客になるため。学習に使われたくなくなったら見直す |
| **ドメイン** → **登録** → `sqler.dev` の **管理** → **設定** | **DNSSEC** の **DNSSEC を有効化** | **押す** | 偽の DNS 応答からドメインを守る。24 時間以内に自動で有効になる。完了すると **DNS** → **設定** の **DNSSEC** にも反映される |
| 同上 | **WHOIS プライバシー**、**別のレジストラに移管する** | **既定のまま** | 連絡先は非公開、移管はロックされた状態（**ロック解除** ボタンが出ていればロック中） |

**メールのなりすまし防止**（任意。sqler.dev でメールを送受信しない場合）：**DNS** → **レコード** → **レコードの追加** で次の 2 つを追加します。`@sqler.dev` を名乗る迷惑メールが届きにくくなります。

| タイプ | 名前 | 値 |
| --- | --- | --- |
| `TXT` | `@` | `v=spf1 -all` |
| `TXT` | `_dmarc` | `v=DMARC1; p=reject;` |

### 1-3. API トークンを作る

GitHub Actions が公開に使うトークンです。人ではなくアカウントに属する **アカウント API トークン**（`cfat_` で始まる）を作ります。作った人の権限が変わっても止まりません。

1. 左のメニューの **設定**（**アカウントを管理** の下）→ **アカウント API トークン** → **トークンを作成**。
2. **トークン名**：`sqler-github-actions`。
3. **権限ポリシー** は **最初から作成** を選ぶ。範囲は **アカウント全体** のまま、**権限グループを検索...** に `Workers Scripts` と入れ、**Developer Platform** の **Workers Scripts**（**レガシー** と表示される）の **Edit** にだけチェックを入れる。
   - すぐ上の **Workers**（**Editor** など）は選ばないでください。静的ファイルのアップロードに使う API が、今は **Workers Scripts** の書き込み権限か **Admin** しか受け付けないため、**Editor** では公開に失敗します。
   - テンプレートの **Edit Cloudflare Workers** は、KV・R2 の書き込みなど不要な権限まで含むので使いません。
4. **トークンの有効期限**：**1年**（カレンダーに更新日を入れておく）。**クライアント IP アドレス フィルタリング** は空欄（GitHub Actions の IP は毎回変わる）。
5. **トークンを確認** → 内容を確かめて作成する。表示されたトークンをコピーする。**表示されるのは一度だけです。**

- このトークンでできるのは Workers の作成・変更だけです。DNS・ドメイン・料金は触れず、Pages で動いている他のサイト（dousei-navi など）にも影響しません。
- トークンはリポジトリのファイルやチャットには貼らず、次の GitHub Secrets にだけ登録してください。漏れたかもしれないときは、同じ画面で削除し、作り直して登録し直します。
- 期限が切れると「Cloudflare に公開」が認証エラーで止まります（サイトはそのまま表示され続けます）。作り直して Secrets を更新してください。

### 1-4. GitHub に登録する

トークンは、公開するジョブ（`deploy`）からしか読めない **Environment secrets** に入れます。ほかの値は **Repository variables** に入れます。

**① 環境 `production` を作る**

1. リポジトリの [Settings → Environments](https://github.com/latte-y/sqler/settings/environments) → **New environment**。名前は `production`（ワークフローの `environment:` と同じ名前にする）。
2. **Deployment branches and tags** を **Selected branches and tags** にし、**Add deployment branch or tag rule** で `main` を追加する。`main` 以外のブランチからは公開できなくなります。
3. **Required reviewers** は付けない（付けると公開のたびに手動の承認が要る）。
4. 同じ画面の **Environment secrets** → **Add environment secret** で登録する。

   | 名前 | 値 |
   | --- | --- |
   | `CLOUDFLARE_API_TOKEN` | 1-3 で作ったトークン |

**② リポジトリの変数を登録する**

[Settings → Secrets and variables → Actions](https://github.com/latte-y/sqler/settings/variables/actions) の **Variables** タブ → **Repository variables** の **New repository variable**。

| 名前 | 値 |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare の **アカウント ID**（`sqler.dev` の **概要** の右側、**API** の欄にある。コピーのボタンあり） |
| `PUBLIC_GA_ID` | GA4 の測定 ID（手順 3）。後からでよい。未設定なら GA4 のタグを出さない |
| `PUBLIC_CONTACT_FORM_URL` | Google フォームの URL（手順 4）。後からでよい。未設定なら「準備中」と表示される |

- `CLOUDFLARE_ACCOUNT_ID` の登録が、公開を始めるスイッチを兼ねています。未登録のあいだは、テストだけ行って公開はスキップします。**トークンを先に、アカウント ID を最後に**登録してください。
- この 3 つは **Environment variables ではなく Repository variables** に入れてください。`CLOUDFLARE_ACCOUNT_ID` は公開ジョブを動かすかの判定に、`PUBLIC_` の 2 つはテスト側のジョブのビルドに使います。どちらも環境 `production` に入る前に読むため、環境の変数だと空として扱われます。
- アカウント ID と `PUBLIC_` の 2 つは公開されても問題ない値（後者はページに埋め込まれる）なので、Secrets にする必要はありません。

### 1-5. 公開する

[Actions → CI](https://github.com/latte-y/sqler/actions/workflows/ci.yml) → **Run workflow**（ブランチは `main`）。`main` への push でも始まります。テストに 3 分ほどかかり、そのあと `deploy` ジョブが公開して、`https://sqler.dev/` が開けるかまで確認します。初回は証明書の発行待ちで長めにかかります。

**変数を変えたとき**：`PUBLIC_` の 2 つはビルド時にページへ埋め込まれるので、登録・変更したら **Run workflow** でもう一度公開してください。

### うまくいかないとき

- `deploy` が **Skipped**：`CLOUDFLARE_ACCOUNT_ID` が **Repository variables** に入っているか確認する（Secrets や環境の変数に入れると読めない）。
- 「Cloudflare に公開」でトークンが空：`CLOUDFLARE_API_TOKEN` が環境 `production` の **Environment secrets** に入っているか、名前の綴りを確認する。
- 「Cloudflare に公開」で認証エラー：トークンの期限と、`CLOUDFLARE_ACCOUNT_ID` が正しいかを確認する。
- カスタム ドメイン（Custom Domain）の作成で権限エラー：トークンの **権限ポリシー** に、範囲を `sqler.dev` だけにしたポリシーを追加し、**Workers Routes** の **Edit** を付ける。
- 「公開されたサイトの確認」だけ失敗：証明書の発行が間に合っていない可能性がある。少し待って `https://sqler.dev/` を開き、表示できれば問題ない。
- **前の版に戻す**：左のメニューの **コンピュート** → **Workers & Pages** → `sqler` の画面で、デプロイの一覧から前の版を選んでロールバックする。そのあと `main` も直すこと（次の push で上書きされるため）。

## 2. Cloudflare Web Analytics を有効にする（Cookie 不使用のアクセス解析）

コードの変更は不要です。初回の公開が済んでから行います。

1. 左のメニューの **Observability** → **Analytics** → **Web 分析** を開き、**サイトを追加する**。
2. **ホスト名を設定** の欄をクリックし、候補に出る `sqler.dev` を選んで **完了**。計測タグは Cloudflare が配信時に自動で入れます。
3. 確認：サイトを開き、開発者ツールの Network に `beacon.min.js` が出ること。出ない場合は、一覧の `sqler.dev` の **インストール** 欄が **自動セットアップ** になっているか確認する（dousei-navi.com と同じ）。

配信設定（`public/_headers`）の CSP は、Cloudflare のタグ（`static.cloudflareinsights.com`）と送信先（`cloudflareinsights.com`）を許可済みです。

## 3. Google アナリティクス 4（GA4）の測定 ID を作る

1. [Google アナリティクス](https://analytics.google.com/) にログインし、**管理** → **アカウントを作成**。
2. プロパティを作成（名前 `sqler`、タイムゾーン・通貨は日本）。
3. プラットフォームは **ウェブ** を選び、URL に `https://sqler.dev`、ストリーム名に `sqler` を入力。
4. 作成後に表示される **測定 ID**（`G-` で始まる文字列）を、GitHub の Variables の `PUBLIC_GA_ID` に登録して公開し直す（1-5）。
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
5. その URL を GitHub の Variables の `PUBLIC_CONTACT_FORM_URL` に登録して公開し直す（1-5）。`/about/` と `/privacy/` にリンクが出ます。
6. **回答** タブで「新しい回答についてのメール通知を受け取る」をオンにしておくと、届いたことに気づけます。

## 5. Google Search Console に登録する

1. [Search Console](https://search.google.com/search-console) を開き、**プロパティを追加** → **ドメイン** を選び、`sqler.dev` を入力する。
2. 表示された TXT レコード（`google-site-verification=...`）を、Cloudflare の `sqler.dev` → **DNS** → **レコード** → **レコードの追加** で追加する（タイプ `TXT`、名前 `@`、値に表示された文字列）。
3. Search Console に戻って **確認**。
4. 左メニュー **サイトマップ** に `https://sqler.dev/sitemap-index.xml` と入力して **送信**。ステータスが「成功しました」になることを確認する。
5. **URL 検査** でトップページと問題ページを 1〜2 枚検査し、**インデックス登録をリクエスト** すると、拾われるのが早くなります。

## 6. 公開後のチェックリスト

- [ ] `https://sqler.dev/` が開く。存在しない URL では 404 ページが出る
- [ ] 問題ページで SQL を実行・提出できる（ブラウザの開発者ツールのコンソールに CSP 違反のエラーが出ていない）
- [ ] `/about/` と `/privacy/` が表示され、フッターからリンクできる。問い合わせリンクが「準備中」ではなくフォームになっている
- [ ] ページのソースで `<link rel="canonical">`、`og:image`（`https://sqler.dev/og.png`）が正しい URL になっている
- [ ] [Facebook シェアデバッガー](https://developers.facebook.com/tools/debug/) や X への投稿プレビューで OGP 画像（`og.png`）が出る
- [ ] `/robots.txt` と `/sitemap-index.xml` が開ける（sitemap に `/about/` と `/privacy/` が含まれる）
- [ ] レスポンスヘッダーに CSP などが付いている（`curl -I https://sqler.dev/`）。`/_astro/` 配下は `Cache-Control: public, max-age=31536000, immutable`
- [ ] GA4 のリアルタイムレポートにアクセスが出る
- [ ] ページに Web Analytics のタグ（`beacon.min.js`）が入り、Cloudflare の Web Analytics にアクセスが出る（反映まで数分〜数時間かかることがあります）
- [ ] Search Console でサイトマップが「成功しました」になっている
- [ ] スマホ（iPhone Safari など）で問題を解ける

## 補足

- 公開前にローカルで Cloudflare と同じ動きを見るには、`npm run build` のあと `npx wrangler@4.173.1 dev`。
- ドメインを変えるときは `astro.config.mjs`、`src/pages/robots.txt.ts`、`wrangler.jsonc`、`.github/workflows/ci.yml` を直す。学習の進捗はドメインごとにブラウザへ保存されるので、公開後に変えると利用者の進捗は引き継がれない。

- OGP 画像を作り直すときは `npm run og`（`scripts/generate-og.mjs`。Playwright の Chromium が必要）を実行し、`public/og.png` と `public/apple-touch-icon.png` をコミットします。
- 広告・アフィリエイトを導入する場合は、配信事業者のドメインを `public/_headers` の CSP に追加し、`/privacy/` の「外部送信に関する公表」の表にも追記してください。
- ローカルで全ブラウザの E2E を流すには `npx playwright install webkit firefox` のあと `npm run build && npm run e2e:all`（CI は Chromium のみ）。
