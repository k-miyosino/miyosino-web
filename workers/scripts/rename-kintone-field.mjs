#!/usr/bin/env node
/**
 * 作ってある kintone のアプリの、フィールドのフィールドコードを変える。管理者の PC で実行する。Worker からは使わない。
 * 例: M_駐車区画（開発用 150）の並び順のコード order を sort_order にする（OFFICE.md 0-9-1。order は kintone の検索の
 * 「order by」と同じ言葉で、並びの指定に使えなかったため）
 *
 * - フィールドの中身（入っている値）・名前・種類は変えない。一覧や絞り込みでそのフィールドを使っていれば、kintone が新しいコードに直す
 * - アプリの設定を変える操作は API トークンではできないので、cybozu.com のログイン名とパスワードで認証する。
 *   パスワードは環境変数で渡し、ファイルには書かない・画面にも出さない
 * - ほかの人がアプリの設定を変えている途中（テスト環境のフィールドが運用環境と違う）なら、一緒に反映しないよう止める
 * - 途中で失敗したら、テスト環境の変更を取り消して元に戻す
 * - 何度実行してもよい（すでに新しいコードなら何もしない）
 *
 * 使い方（workers/ で）:
 *
 *   PowerShell:
 *     $env:KINTONE_USERNAME = "admin"; $env:KINTONE_PASSWORD = "..."
 *     node scripts/rename-kintone-field.mjs --domain example.cybozu.com --app 150 --from order --to sort_order --dry-run
 *     node scripts/rename-kintone-field.mjs --domain example.cybozu.com --app 150 --from order --to sort_order
 *     Remove-Item Env:KINTONE_PASSWORD
 *
 * 引数:
 *   --domain    cybozu.com のドメイン（例: example.cybozu.com）。環境変数 KINTONE_DOMAIN でもよい
 *   --app       アプリの ID
 *   --from      今のフィールドコード
 *   --to        新しいフィールドコード（半角の英小文字・数字・_ だけ）
 *   --dry-run   kintone の今の設定を読んで、変える内容を表示するだけ（書き換えない・反映しない。読むのにパスワードは要る）
 */

import { makeClient, oneLine, parseArgs, toDomain, toId, waitForDeploy } from './_kintone-cli.mjs';
import { sameFields } from './_ledger-log-options.mjs';

const CODE = /^[a-z_][a-z0-9_]{0,63}$/;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  args.domain = toDomain(args.domain ?? process.env.KINTONE_DOMAIN);
  const app = toId(args.app, '--app');
  if (!app) throw new Error('--app（アプリの ID）を指定してください');
  for (const option of ['from', 'to']) {
    if (!CODE.test(args[option] ?? '')) {
      throw new Error(`--${option} は半角の英小文字・数字・_ のフィールドコードで指定してください`);
    }
  }
  const { from, to } = args;
  const dryRun = Boolean(args['dry-run']);

  // ドライランでも今の設定は読む（読むのは本物に送り、書き換え・反映だけを止める）
  const request = makeClient({ domain: args.domain });
  const [preview, live] = await Promise.all([
    request('GET', '/k/v1/preview/app/form/fields.json', { app }),
    request('GET', '/k/v1/app/form/fields.json', { app }),
  ]);
  const current = preview.properties ?? {};
  if (!current[from] && current[to]) {
    console.log(`アプリ ${app} の「${oneLine(current[to].label)}」は、すでに ${to} です。何もしません`);
    return;
  }
  if (!current[from]) throw new Error(`アプリ ${app} に、フィールドコード ${from} のフィールドがありません`);
  if (current[to]) throw new Error(`アプリ ${app} には、すでにフィールドコード ${to} のフィールドがあります`);
  const field = current[from];
  // kintone から読んだ名前・種類は、1 行にしてから出す（改行などで画面の表示を偽れないように）
  console.log(`アプリ ${app} の「${oneLine(field.label)}」（${oneLine(field.type)}）のフィールドコードを ${from} から ${to} に変えます`);

  if (!sameFields(preview.properties, live.properties)) {
    throw new Error(
      'このアプリには、運用環境に反映していないフィールドの変更があります（ほかの人が設定を変えている途中かもしれません）。' +
        'kintone の画面で、その変更を反映するか取り消してから、もう一度実行してください'
    );
  }
  if (dryRun) {
    console.log('\n[dry-run] 書き換えと反映はしていません。--dry-run を外して実行すると反映します');
    return;
  }

  try {
    await request('PUT', '/k/v1/preview/app/form/fields.json', {
      app,
      properties: { [from]: { type: field.type, code: to } },
    });
  } catch (error) {
    await request('POST', '/k/v1/preview/app/deploy.json', { apps: [{ app }], revert: true });
    await waitForDeploy(request, app);
    throw new Error(`${error.message}\nテスト環境の変更は取り消しました（アプリは元のままです）`);
  }
  await request('POST', '/k/v1/preview/app/deploy.json', { apps: [{ app }] });
  await waitForDeploy(request, app);
  console.log(`アプリ ${app} のフィールドコードを ${to} に変え、運用環境に反映しました`);
}

try {
  await main();
} catch (error) {
  console.error(`エラー: ${error.message}`);
  process.exit(1);
}
