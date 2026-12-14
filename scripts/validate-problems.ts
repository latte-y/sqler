/**
 * 全問題の検証（spec 8 章）。1 つでも失敗したら終了コード 1。
 * 実行: npm run validate
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { DATASET_NAMES, TEST_CASES, type TestCaseId, parseProblemPath, problemSchema, type ProblemFrontmatter } from '../src/lib/problem-schema';
import { judge, type ResultSet } from '../src/lib/judge';
import { describeJudgeResult } from '../src/lib/judge/messages';
import { getPristine, runAnswer, runAnswerShuffled, runIsolated } from '../src/lib/build/pglite';
import { withCheck } from '../src/lib/check-sql';

const PROBLEMS_DIR = path.resolve(process.cwd(), 'src/content/problems');

const errors: string[] = [];
const fail = (where: string, msg: string) => errors.push(`${where}: ${msg}`);

function listProblemFiles(): string[] {
  const files: string[] = [];
  for (const course of readdirSync(PROBLEMS_DIR)) {
    const dir = path.join(PROBLEMS_DIR, course);
    if (!statSync(dir).isDirectory()) continue;
    for (const f of readdirSync(dir)) files.push(path.join(course, f));
  }
  return files.sort();
}

function readFrontmatter(file: string): unknown {
  const text = readFileSync(path.join(PROBLEMS_DIR, file), 'utf8');
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!m) throw new Error('frontmatter（--- で囲まれた YAML）が見つかりません');
  return parseYaml(m[1]);
}

interface Loaded {
  file: string;
  slug: string;
  data: ProblemFrontmatter;
}

// 環境変数 VALIDATE_DATASET=ec のように指定すると、そのデータセットの問題だけを調べる（作業中の確認を速くするため。CI は全件）
const ONLY_DATASET = process.env.VALIDATE_DATASET;

async function main() {
  // 5. データセットの schema と seed（サンプル・隠し 1〜3）が読み込める
  for (const name of DATASET_NAMES) {
    if (ONLY_DATASET && name !== ONLY_DATASET) continue;
    for (const testCase of TEST_CASES) {
      try {
        await getPristine(name, testCase);
      } catch (e) {
        fail(`datasets/${name}/${testCase}`, `schema/seed の読み込みに失敗: ${(e as Error).message}`);
      }
    }
  }

  // 1. frontmatter・slug・(course, order) の一意性
  const loaded: Loaded[] = [];
  const slugs = new Map<string, string>();
  const orders = new Map<string, string>();
  for (const file of listProblemFiles()) {
    const parsed = parseProblemPath(file);
    if (!parsed) {
      fail(file, 'ファイル名は <コース>/<3桁の順番>-<英小文字とハイフンの slug>.md の形式にしてください');
      continue;
    }
    let raw: unknown;
    try {
      raw = readFrontmatter(file);
    } catch (e) {
      fail(file, (e as Error).message);
      continue;
    }
    const result = problemSchema.safeParse(raw);
    if (!result.success) {
      for (const issue of result.error.issues) {
        fail(file, `frontmatter: ${issue.path.join('.') || '(root)'} ${issue.message}`);
      }
      continue;
    }
    const data = result.data;
    if (data.course !== parsed.course) {
      fail(file, `フォルダ（${parsed.course}）と frontmatter の course（${data.course}）が一致しません`);
    }
    const dupSlug = slugs.get(parsed.slug);
    if (dupSlug) fail(file, `slug "${parsed.slug}" が ${dupSlug} と重複しています`);
    else slugs.set(parsed.slug, file);
    const orderKey = `${data.course}#${data.order}`;
    const dupOrder = orders.get(orderKey);
    if (dupOrder) fail(file, `course "${data.course}" の order ${data.order} が ${dupOrder} と重複しています`);
    else orders.set(orderKey, file);
    loaded.push({ file, slug: parsed.slug, data });
  }

  // 2〜4. 模範解答・ORDER BY・誤答
  for (const { file, data } of loaded) {
    if (ONLY_DATASET && data.dataset !== ONLY_DATASET) continue;
    // check がある問題は、check の SELECT の結果で採点する
    const modelSql = withCheck(data.answers.postgres, data.check);
    if (data.ordered && !/\border\s+by\b/i.test(data.check ?? data.answers.postgres)) {
      fail(file, data.check ? 'ordered: true ですが check に ORDER BY がありません' : 'ordered: true ですが模範解答に ORDER BY がありません');
    }
    // 模範解答が全テストケースでエラーなく 1 行以上返す
    const expectedByCase = new Map<TestCaseId, ResultSet>();
    for (const testCase of TEST_CASES) {
      const answer = await runAnswer(data.dataset, modelSql, testCase);
      if (!answer.ok) {
        fail(file, `模範解答がエラーになりました（${testCase}）: ${answer.error.message}`);
      } else if (!answer.result || answer.result.rows.length < 1) {
        fail(file, `模範解答が 1 行も返しません（${testCase}）`);
      } else {
        expectedByCase.set(testCase, answer.result);
        // 模範解答自身を判定すると正解になること（判定ロジックの自己整合）
        const self = judge(answer.result, answer.result, data.ordered);
        if (!self.ok) {
          fail(file, `模範解答が自分自身と一致しません（${testCase}）: ${describeJudgeResult(self, data.ordered)}`);
        }
      }
    }
    if (expectedByCase.size < TEST_CASES.length) continue;

    // ordered: true の問題は、行の物理的な並びを入れ替えても同じ順序になる（ORDER BY で一意に決まる）
    if (data.ordered) {
      for (const testCase of TEST_CASES) {
        for (const variant of ['reverse', 'random'] as const) {
          const out = await runAnswerShuffled(data.dataset, modelSql, testCase, variant);
          if (!out.ok || !out.result) continue; // 通常実行で検証済み
          const same = judge(expectedByCase.get(testCase)!, out.result, true);
          if (!same.ok) {
            fail(file, `ORDER BY だけでは順序が一意に決まりません（${testCase} / ${variant}）: ${describeJudgeResult(same, true)}`);
            break;
          }
        }
      }
    }

    if (!data.wrongAnswers?.length) {
      console.warn(`  警告 ${file}: wrongAnswers がありません（1 件以上を推奨）`);
    }
    // 各誤答は、少なくとも 1 つのテストケースでエラーまたは不正解になること（エラー・結果なしも不正解）。
    // 列名だけの違いは数えない（誤答は中身の間違いを見分けるためのもの）
    for (const [i, w] of (data.wrongAnswers ?? []).entries()) {
      let failsSomewhere = false;
      for (const testCase of TEST_CASES) {
        const out = await runIsolated(data.dataset, withCheck(w.sql, data.check), testCase);
        const expected = expectedByCase.get(testCase)!;
        // 列名を期待どおりにそろえたうえで判定する（列名以外に違いがあるか）
        const verdict =
          out.ok && out.result
            ? judge(expected, { ...out.result, fields: out.result.fields.map((f, c) => ({ ...f, name: expected.fields[c]?.name ?? f.name })) }, data.ordered)
            : null;
        if (!verdict || !verdict.ok) {
          failsSomewhere = true;
          break;
        }
      }
      if (!failsSomewhere) fail(file, `wrongAnswers[${i}]（${w.reason}）が全テストケースで正解と判定されてしまいます`);
    }
  }

  console.log(
    ONLY_DATASET
      ? `データセット ${ONLY_DATASET} の問題 ${loaded.filter((l) => l.data.dataset === ONLY_DATASET).length} 件 × テストケース ${TEST_CASES.length} 種を検証しました（ほかのデータセットは省略）`
      : `問題 ${loaded.length} 件 / データセット ${DATASET_NAMES.length} 件 × テストケース ${TEST_CASES.length} 種を検証しました`,
  );
  if (errors.length > 0) {
    console.error(`\n失敗 ${errors.length} 件:`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log('OK');
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
