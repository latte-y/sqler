# sqler

ブラウザだけで解ける、日本語の SQL 練習問題サイト。

問題を読んで SQL を書き、その場で実行して正誤を判定します。SQL はサーバーに送らず、WebAssembly 版の PostgreSQL（[PGlite](https://github.com/electric-sql/pglite)）を Web Worker で動かして、ブラウザの中で実行・採点します。

## 特徴

- **全 40 問**（基礎 / JOIN とサブクエリ / ウィンドウ関数 / 情報処理試験対策）。全問に解説・ヒント・MySQL との違い（方言メモ）付き
- **実行と提出**：「実行」はサンプルデータで結果を確認、「提出」はサンプル＋隠しテストケース 2 種で採点
- **サーバー不要**：静的サイトとして配信。悪意のある SQL を受けても影響はその人のブラウザ内だけで、実行コストもかからない
- **やり込み要素**：XP・レベル、連続日数、GitHub 風のヒートマップ（進捗は localStorage に保存）

## 技術構成

Astro 7 + React（アイランド）+ TypeScript strict / Tailwind CSS v4 / CodeMirror 6 / PGlite / Vitest / Playwright / GitHub Actions

## 開発

```bash
npm install
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # 単体テスト
npm run validate   # 全問題の検証（模範解答・誤答・隠しテストケース）
npm run build      # 静的ビルド（dist/）
npm run e2e        # E2E テスト（Chromium。先に build が必要）
npm run e2e:all    # 全ブラウザ（Chromium / Firefox / WebKit）。要 npx playwright install
```

問題は `src/content/problems/<コース>/<番号>-<slug>.md`、データセットは `src/datasets/` にあります。仕様は [docs/spec.md](docs/spec.md) を参照してください。

## 公開

`main` に push すると、GitHub Actions がテストを流し、通ったものだけを Cloudflare Workers（静的アセット）で `https://sqler.dev` に公開します。手順（トークンと変数の登録、Web Analytics、GA4、Google フォーム、Search Console）は [docs/deploy.md](docs/deploy.md) を参照してください。
