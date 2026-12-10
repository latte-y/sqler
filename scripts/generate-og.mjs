// OGP 画像（public/og.png 1200x630）と apple-touch-icon（public/apple-touch-icon.png 180x180）を生成する。
// 使い方: node scripts/generate-og.mjs   （要 Playwright の chromium: npx playwright install chromium）
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const out = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));

const FONT = `'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic',Meiryo,sans-serif`;
const MONO = `ui-monospace,'SF Mono','JetBrains Mono',Menlo,Consolas,monospace`;

const ogHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#0a0d12;color:#d9e0ea;font-family:${FONT};position:relative;overflow:hidden}
.glow{position:absolute;right:-180px;top:-200px;width:760px;height:760px;border-radius:50%;background:radial-gradient(closest-side,rgba(143,166,255,.22),transparent)}
.brand{position:absolute;left:72px;top:60px;font:700 44px ${MONO};color:#f1f5fa;letter-spacing:-.5px}
.brand b{color:#8fa6ff}
.brand i{display:inline-block;width:16px;height:34px;background:#8fa6ff;margin-left:8px;transform:translateY(5px)}
h1{position:absolute;left:72px;top:200px;font-size:60px;line-height:1.3;font-weight:800;color:#f1f5fa;letter-spacing:-1px}
h1 em{font-style:normal;color:#8fa6ff}
.sub{position:absolute;left:72px;top:390px;font-size:34px;color:#93a0b2}
.chips{position:absolute;left:72px;top:480px;display:flex;gap:14px;font:600 24px ${MONO}}
.chips span{border:1px solid #283140;background:#151a22;border-radius:8px;padding:8px 16px;color:#93a0b2}
.card{position:absolute;right:64px;bottom:56px;width:430px;background:#151a22;border:1px solid #283140;border-radius:14px;overflow:hidden;box-shadow:0 30px 70px -20px rgba(0,0,0,.7);font-family:${MONO}}
.bar{display:flex;justify-content:space-between;border-bottom:1px solid #283140;padding:12px 18px;font-size:18px;color:#d9e0ea}
.bar s{text-decoration:none;color:#6b788a}
.bar span:first-child:before{content:'';display:inline-block;width:10px;height:10px;border-radius:50%;background:#8fa6ff;margin-right:8px}
pre{padding:18px;font:500 22px/1.6 ${MONO};color:#d9e0ea;white-space:pre}
.k{color:#8fa6ff}.s{color:#e6c78f}.f{color:#c4a7ff}
table{width:100%;border-collapse:collapse;font-size:19px;border-top:1px solid #283140}
th,td{padding:8px 18px;text-align:left}th{color:#93a0b2;background:#1c232d;font-weight:500}td{border-top:1px solid #283140}
td.n{color:#c4a7ff;text-align:right}th.n{text-align:right}
.ok{padding:10px 18px;border-top:1px solid #283140;font-size:20px;color:#4ade9a;font-weight:700}
</style></head><body><div class="glow"></div>
<div class="brand">sqler<b>=#</b><i></i></div>
<h1>SQL は、解いた数だけ<br><em>強くなる</em>。</h1>
<p class="sub">ブラウザで解く SQL 練習問題</p>
<div class="chips"><span>PostgreSQL</span><span>全 40 問</span><span>登録不要</span></div>
<div class="card">
<div class="bar"><span>query.sql</span><s>PostgreSQL</s></div>
<pre><span class="k">SELECT</span> name, <span class="f">COUNT</span>(*) <span class="k">AS</span> n
<span class="k">FROM</span> orders <span class="k">GROUP BY</span> name;</pre>
<table><tr><th>name</th><th class="n">n</th></tr><tr><td>Alice</td><td class="n">12</td></tr><tr><td>Bob</td><td class="n">7</td></tr></table>
<div class="ok">✓ Accepted　3 / 3</div>
</div></body></html>`;

const iconHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}body{width:180px;height:180px;background:#0a0d12;display:flex;align-items:center;justify-content:center;font:800 62px ${MONO};color:#8fa6ff;letter-spacing:-2px}
span{color:#f1f5fa}
</style></head><body><span>sq</span>=#</body></html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(ogHtml);
  await page.screenshot({ path: out('og.png') });
  await page.setViewportSize({ width: 180, height: 180 });
  await page.setContent(iconHtml);
  await page.screenshot({ path: out('apple-touch-icon.png') });
} finally {
  await browser.close();
}
console.log('public/og.png と public/apple-touch-icon.png を生成しました');
