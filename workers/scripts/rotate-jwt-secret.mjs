#!/usr/bin/env node
/**
 * JWT_SECRET（ログインの印の署名に使う値）を新しく作り、使っているすべての Worker に入れる。
 *
 * - JWT_SECRET を知っている必要があるのは Worker だけ。人は値を知らなくてよいので、画面には出さない
 * - 入れる Worker は、wrangler.*.toml のコードが env.JWT_SECRET を読むものを自動で見つける（一覧を手で持たない）
 * - 入れ替えると、ログイン中の全員が一度ログインし直しになる
 * - Worker を新しく足したときも、このスクリプトで全部の Worker を入れ替える（今の値はだれも知らないので、1 つだけには入れられない）
 *
 * 使い方（workers/ で。wrangler にログインしておく）:
 *   npm run rotate-jwt-secret -- --dry-run          入れる Worker を見るだけ
 *   npm run rotate-jwt-secret                       新しい値を作り、確かめてから全部の Worker に入れる
 *   npm run rotate-jwt-secret -- --write-dev-vars   あわせて .dev.vars の JWT_SECRET も書き換える
 *                                                   （手元の Worker で本番のログインを確かめたいときだけ。ふつうは要らない）
 *   npm run rotate-jwt-secret -- --yes              確かめの質問をしない
 */

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { jwtWorkers, replaceJwtSecretLine } from './_jwt-workers.mjs';

const WORKERS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const FLAGS = new Set(['--dry-run', '--write-dev-vars', '--yes']);

/** wrangler secret put に、値を標準入力で渡す（コマンドの引数や画面には出さない） */
function putSecret(config, secret) {
  // Windows では npx は npx.cmd なので、シェルを通して 1 行のコマンドで呼ぶ。
  // コマンドに入れるのは形を確かめた設定ファイルの名前だけで、値は標準入力で渡す
  if (!/^wrangler\.[a-z0-9-]+\.toml$/.test(config)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const child = spawn(`npx wrangler secret put JWT_SECRET --config ${config}`, {
      cwd: WORKERS_DIR,
      shell: true,
      stdio: ['pipe', 'inherit', 'inherit'],
    });
    child.stdin.end(`${secret}\n`);
    child.on('close', (code) => resolve(code === 0));
    child.on('error', () => resolve(false));
  });
}

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => !FLAGS.has(a));
  if (unknown.length > 0) throw new Error(`知らない引数です: ${unknown.join(' ')}`);
  const dryRun = args.includes('--dry-run');
  const writeDevVars = args.includes('--write-dev-vars');

  const workers = jwtWorkers(WORKERS_DIR);
  if (workers.length === 0) throw new Error('JWT_SECRET を使う Worker が見つかりません');
  console.log(`JWT_SECRET を入れる Worker（${workers.length} 個）:`);
  for (const w of workers) console.log(`  - miyosino-${w.name}（${w.config}）`);
  if (writeDevVars) console.log('あわせて workers/.dev.vars の JWT_SECRET も書き換えます');

  if (dryRun) {
    console.log('\n[dry-run] 値は作っていません。--dry-run を外すと、新しい値を作って入れます');
    return;
  }
  console.log('\n入れ替えると、ログイン中の全員が一度ログインし直しになります。');
  if (!args.includes('--yes') && !(await confirm('続けますか？ (y/N): '))) {
    console.log('やめました。何も変えていません');
    return;
  }

  // 32 バイトのでたらめな値（base64 で 44 文字）。画面には出さない
  const secret = randomBytes(32).toString('base64');
  const failed = [];
  for (const w of workers) {
    console.log(`\nmiyosino-${w.name} に入れています...`);
    if (!(await putSecret(w.config, secret))) failed.push(w.name);
  }

  if (writeDevVars) {
    const file = join(WORKERS_DIR, '.dev.vars');
    const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
    writeFileSync(file, replaceJwtSecretLine(text, secret));
    console.log('\nworkers/.dev.vars の JWT_SECRET を書き換えました');
  }

  if (failed.length > 0) {
    // 一部の Worker だけ新しい値になっていると、その Worker ではログインが通らない。今の値はだれも知らないので、全部を入れ直す
    console.error(
      `\n入れられなかった Worker があります: ${failed.map((n) => `miyosino-${n}`).join('、')}\n` +
        'このままでは、それらのページでログインが通りません。原因（wrangler のログイン切れなど）を直してから、もう一度このスクリプトを実行して、全部を入れ直してください'
    );
    process.exit(1);
  }
  console.log(
    `\n${workers.length} 個の Worker すべてに、新しい JWT_SECRET を入れました（値は表示していません）。` +
      '\n運用ダッシュボードの秘密情報タブで、JWT_SECRET の「入れ替えた」を記録してください'
  );
}

try {
  await main();
} catch (error) {
  console.error(`エラー: ${error.message}`);
  process.exit(1);
}
