#!/usr/bin/env node
/**
 * 開発用の既存のアプリを、定義（workers/kintone/*.json）に合わせて直す。管理者の PC で実行する。Worker からは使わない。
 * 本番のアプリは、このスクリプトではなく create-kintone-apps.mjs で定義のとおりに作る。
 *
 * - M_駐車場（118）: 区画のルックアップ・駐車場コード・用途などを足し、ドロップダウンの「区分」を消した（OFFICE.md 0-9-1-1）
 * - 駐車場予約（151）: 予約者を文字列から kintone ユーザー（ユーザー選択）に作り直す（OFFICE.md 0-9-2）
 *
 * 直し方:
 * - 定義にあって今ないフィールドを足す
 * - 定義の remove（名前と種類）に当てはまるフィールドを消す。そのフィールドに入っている値もなくなる
 * - 同じコードで種類が違うフィールドは、定義に「_置き換える」の印があれば消して作り直す（kintone は種類を変えられないため。値はなくなる）。
 *   印がなければ止める
 * - 「_既存」の印のあるフィールドが今なければ、足さずに止める（フィールドコードが違うまま足すと、同じ名前のフィールドが 2 つできるため）
 * - 定義にないほかのフィールドは残して知らせる
 * - 残すフィールドの自動計算の式が、消すフィールドを使っていれば（118 の「名前」がそうだった）、その自動計算をやめる。今入っている値は残る
 * - 途中で失敗したら、テスト環境の変更を取り消して元に戻す（運用環境には反映しない）
 * - アプリの設定を変える操作は API トークンではできないので、cybozu.com のログイン名とパスワードで認証する。
 *   パスワードは環境変数で渡し、ファイルには書かない・画面にも出さない
 * - ほかの人がアプリの設定を変えている途中（テスト環境のフィールドが運用環境と違う）なら、一緒に反映しないよう止める
 * - 何度実行してもよい（直すものがなければ何もしない）
 *
 * 使い方（workers/ で）:
 *
 *   PowerShell:
 *     $env:KINTONE_USERNAME = "admin"; $env:KINTONE_PASSWORD = "..."
 *     node scripts/update-kintone-app.mjs --domain example.cybozu.com --definition parking-reservation.json --app 151 --lookup-apps parking=118,property=40 --dry-run
 *     node scripts/update-kintone-app.mjs --domain example.cybozu.com --definition parking-reservation.json --app 151 --lookup-apps parking=118,property=40
 *     Remove-Item Env:KINTONE_PASSWORD
 *
 * 引数:
 *   --domain       cybozu.com のドメイン（例: example.cybozu.com）。環境変数 KINTONE_DOMAIN でもよい
 *   --definition   workers/kintone/ の定義のファイル名（parking-space.json・parking-reservation.json など）
 *   --app          直すアプリの ID
 *   --lookup-app   足すフィールドにルックアップが 1 つあるとき、参照するアプリの ID（M_駐車場なら M_駐車区画の ID）
 *   --lookup-apps  ルックアップが複数あるとき、フィールドごとの参照先（駐車場予約なら parking=<M_駐車場の ID>,property=<M_物件の ID>）。
 *                  足すフィールドにルックアップがなければ、どちらも要らない
 *   --dry-run      kintone の今の設定を読んで、足す・消すフィールドを表示するだけ（書き換えない・反映しない。読むのにパスワードは要る）
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeClient, oneLine, parseArgs, toDomain, toId, waitForDeploy } from './_kintone-cli.mjs';
import { parseLookupApps, planFieldChanges, toKintoneProperties } from './_kintone-definition.mjs';
import { sameFields } from './_ledger-log-options.mjs';

const KINTONE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'kintone');

/** 引数を読む */
function readOptions(argv) {
  const args = parseArgs(argv);
  const domain = toDomain(args.domain ?? process.env.KINTONE_DOMAIN);
  const definition = args.definition;
  if (typeof definition !== 'string' || !/^[a-z0-9-]+\.json$/.test(definition)) {
    throw new Error('--definition（workers/kintone/ の定義のファイル名。parking-reservation.json など）を指定してください');
  }
  const app = toId(args.app, '--app');
  if (!app) throw new Error('--app（直すアプリの ID）を指定してください');
  const lookupApp = toId(args['lookup-app'], '--lookup-app');
  if (lookupApp && args['lookup-apps']) throw new Error('--lookup-app と --lookup-apps は、どちらか一方だけを指定してください');
  const lookupApps = lookupApp ?? parseLookupApps(args['lookup-apps']);
  return { domain, definition, app, lookupApps, dryRun: Boolean(args['dry-run']) };
}

/**
 * 直す計画を表示する。kintone から読んだフィールドの名前・コード・式は、oneLine で 1 行にしてから出す
 * （改行などの制御文字で、画面の表示を偽れないように）
 */
function printPlan(app, current, plan, labelOf) {
  const fields = Object.values(current).map(
    (field) => `${oneLine(field.label)}（${oneLine(field.code)}・${oneLine(field.type)}）`
  );
  console.log(`アプリ ${app} の今のフィールド: ${fields.join('、')}`);
  const lines = [
    [plan.extra, '定義にないフィールドがあります（消さずに残します）'],
    [plan.add.filter((code) => !plan.replace.includes(code)), '足すフィールド'],
    [plan.remove.filter((code) => !plan.replace.includes(code)), '消すフィールド（入っている値もなくなります）'],
    [plan.replace, '種類を変えるために、消して作り直すフィールド（入っている値はなくなります）'],
  ];
  for (const [codes, title] of lines) {
    if (codes.length > 0) console.log(`${title}: ${codes.map(labelOf).join('、')}`);
  }
  for (const code of plan.clearExpression) {
    console.log(
      `自動計算をやめるフィールド: ${labelOf(code)}（今の式: ${oneLine(current[code].expression)}。今入っている値は残る）`
    );
  }
}

/**
 * テスト環境で、式をやめてから消し、消してから足す（式が使うフィールドは消せない。消すフィールドと足すフィールドのコードがぶつからないように）。
 * 途中で失敗したら、テスト環境の変更を取り消して元に戻す（途中までの変更が残ると、次の実行が「反映していない変更がある」で止まるため）
 */
async function applyChanges(request, app, current, plan, properties, labelOf) {
  const steps = [
    [
      plan.clearExpression,
      'PUT',
      {
        app,
        properties: Object.fromEntries(
          plan.clearExpression.map((code) => [code, { type: current[code].type, expression: '', hideExpression: false }])
        ),
      },
      '自動計算をやめました',
    ],
    [plan.remove, 'DELETE', { app, fields: plan.remove }, '消しました'],
    [plan.add, 'POST', { app, properties }, '足しました'],
  ];
  try {
    for (const [codes, method, body, done] of steps) {
      if (codes.length === 0) continue;
      await request(method, '/k/v1/preview/app/form/fields.json', body);
      console.log(`${done}: ${codes.map(labelOf).join('、')}`);
    }
  } catch (error) {
    await request('POST', '/k/v1/preview/app/deploy.json', { apps: [{ app }], revert: true });
    await waitForDeploy(request, app);
    throw new Error(`${error.message}\nテスト環境の変更は取り消しました（アプリは元のままです）`);
  }
}

async function main() {
  const { domain, definition: file, app, lookupApps, dryRun } = readOptions(process.argv.slice(2));

  // ドライランでも今の設定は読む（読むのは本物に送り、書き換え・反映だけを止める）
  const request = makeClient({ domain });
  const definition = JSON.parse(readFileSync(join(KINTONE_DIR, file), 'utf8'));

  const [preview, live] = await Promise.all([
    request('GET', '/k/v1/preview/app/form/fields.json', { app }),
    request('GET', '/k/v1/app/form/fields.json', { app }),
  ]);
  const current = preview.properties ?? {};
  const labelOf = (code) => `${oneLine(current[code]?.label ?? definition.properties[code]?.label)}（${oneLine(code)}）`;

  const plan = planFieldChanges(current, definition);
  printPlan(app, current, plan, labelOf);
  if (plan.errors.length > 0) {
    throw new Error(`定義と合わないところがあるので、何も変えずに止めます:\n- ${plan.errors.map(oneLine).join('\n- ')}`);
  }
  if (plan.add.length === 0 && plan.remove.length === 0) {
    console.log('直すものはありません。定義のとおりです');
    return;
  }
  if (!sameFields(preview.properties, live.properties)) {
    throw new Error(
      'このアプリには、運用環境に反映していないフィールドの変更があります（ほかの人が設定を変えている途中かもしれません）。' +
        'kintone の画面で、その変更を反映するか取り消してから、もう一度実行してください'
    );
  }
  const properties = toKintoneProperties(
    Object.fromEntries(plan.add.map((code) => [code, definition.properties[code]])),
    lookupApps
  );
  if (dryRun) {
    console.log('\n[dry-run] 足すフィールドの定義（kintone に送る形）:');
    console.log(JSON.stringify(properties, null, 2));
    console.log('\n[dry-run] 書き換えと反映はしていません。--dry-run を外して実行すると反映します');
    return;
  }

  await applyChanges(request, app, current, plan, properties, labelOf);
  await request('POST', '/k/v1/preview/app/deploy.json', { apps: [{ app }] });
  await waitForDeploy(request, app);
  console.log(`アプリ ${app} を運用環境に反映しました`);
  console.log('\n次に行うこと:');
  console.log('- kintone の画面で、フォームの並びを整える（足したフィールド・作り直したフィールドは下に並ぶ）');
  if (plan.replace.length > 0) {
    console.log(`- 作り直したフィールド（${plan.replace.map(labelOf).join('、')}）は空になったので、今あるレコードに入れ直す`);
  }
}

try {
  await main();
} catch (error) {
  console.error(`エラー: ${error.message}`);
  process.exit(1);
}
