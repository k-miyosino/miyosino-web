#!/usr/bin/env node
/**
 * 開発用の既存の M_駐車場アプリ（118）を、定義（workers/kintone/parking-space.json）に合わせて直す（OFFICE.md 0-9-1-1）。
 * 管理者の PC で実行する。Worker からは使わない。本番の M_駐車場は、このスクリプトではなく create-kintone-apps.mjs で作る。
 *
 * - 定義にあって今ないフィールド（区画のルックアップ・駐車場コード・用途・利用・有効期間・備考）を足す
 * - 定義の remove に当てはまるフィールド（ドロップダウンの「区分」）を消す。そのフィールドに入っている値もなくなる
 * - 前からあるフィールド（番号・料金・名前）は直さない。フィールドコードが定義と違えば、足さずに止める
 * - 定義にないほかのフィールドは残して知らせる
 * - 残すフィールドの自動計算の式が「区分」を使っていれば（118 の「名前」がそうだった）、その自動計算をやめる。
 *   名前は手で入れるものにする（OFFICE.md 0-9-1-1）。今入っている値はそのまま残る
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
 *     node scripts/update-parking-space-app.mjs --domain example.cybozu.com --app 118 --lookup-app 150 --dry-run
 *     node scripts/update-parking-space-app.mjs --domain example.cybozu.com --app 118 --lookup-app 150
 *     Remove-Item Env:KINTONE_PASSWORD
 *
 * 引数:
 *   --domain      cybozu.com のドメイン（例: example.cybozu.com）。環境変数 KINTONE_DOMAIN でもよい
 *   --app         M_駐車場アプリの ID（開発用 118）
 *   --lookup-app  「区画」のルックアップが参照する M_駐車区画アプリの ID（開発用 150）
 *   --dry-run     kintone の今の設定を読んで、足す・消すフィールドを表示するだけ（書き換えない・反映しない。読むのにパスワードは要る）
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeClient, parseArgs, toDomain, toId, waitForDeploy } from './_kintone-cli.mjs';
import { planFieldChanges, toKintoneProperties } from './_kintone-definition.mjs';
import { sameFields } from './_ledger-log-options.mjs';

const DEFINITION = join(dirname(fileURLToPath(import.meta.url)), '..', 'kintone', 'parking-space.json');

async function main() {
  const args = parseArgs(process.argv.slice(2));
  args.domain = toDomain(args.domain ?? process.env.KINTONE_DOMAIN);
  const app = toId(args.app, '--app');
  if (!app) throw new Error('--app（M_駐車場アプリの ID。開発用 118）を指定してください');
  const lookupApp = toId(args['lookup-app'], '--lookup-app');
  if (!lookupApp) throw new Error('--lookup-app（M_駐車区画アプリの ID。開発用 150）を指定してください');
  const dryRun = Boolean(args['dry-run']);

  // ドライランでも今の設定は読む（読むのは本物に送り、書き換え・反映だけを止める）
  const request = makeClient({ domain: args.domain });
  const definition = JSON.parse(readFileSync(DEFINITION, 'utf8'));

  const [preview, live] = await Promise.all([
    request('GET', '/k/v1/preview/app/form/fields.json', { app }),
    request('GET', '/k/v1/app/form/fields.json', { app }),
  ]);
  const current = preview.properties ?? {};
  const labelOf = (code) => `${current[code]?.label ?? definition.properties[code]?.label}（${code}）`;

  const { add, remove, clearExpression, extra, errors } = planFieldChanges(current, definition);
  console.log(
    `アプリ ${app} の今のフィールド: ${Object.values(current)
      .map((field) => `${field.label}（${field.code}・${field.type}）`)
      .join('、')}`
  );
  if (errors.length > 0) {
    throw new Error(`定義と合わないところがあるので、何も変えずに止めます:\n- ${errors.join('\n- ')}`);
  }
  if (extra.length > 0) console.log(`定義にないフィールドがあります（消さずに残します）: ${extra.map(labelOf).join('、')}`);
  if (add.length === 0 && remove.length === 0) {
    console.log('直すものはありません。定義のとおりです');
    return;
  }
  if (add.length > 0) console.log(`足すフィールド: ${add.map(labelOf).join('、')}`);
  if (remove.length > 0) console.log(`消すフィールド（入っている値もなくなります）: ${remove.map(labelOf).join('、')}`);
  if (clearExpression.length > 0) {
    for (const code of clearExpression) {
      console.log(`自動計算をやめるフィールド: ${labelOf(code)}（今の式: ${current[code].expression}。今入っている値は残る）`);
    }
  }

  if (!sameFields(preview.properties, live.properties)) {
    throw new Error(
      'このアプリには、運用環境に反映していないフィールドの変更があります（ほかの人が設定を変えている途中かもしれません）。' +
        'kintone の画面で、その変更を反映するか取り消してから、もう一度実行してください'
    );
  }
  const properties = toKintoneProperties(
    Object.fromEntries(add.map((code) => [code, definition.properties[code]])),
    lookupApp
  );
  if (dryRun) {
    console.log('\n[dry-run] 足すフィールドの定義（kintone に送る形）:');
    console.log(JSON.stringify(properties, null, 2));
    console.log('\n[dry-run] 書き換えと反映はしていません。--dry-run を外して実行すると反映します');
    return;
  }

  try {
    // 式をやめてから消し、消してから足す（式が使うフィールドは消せない。消すフィールドと足すフィールドのコードがぶつからないように）
    if (clearExpression.length > 0) {
      await request('PUT', '/k/v1/preview/app/form/fields.json', {
        app,
        properties: Object.fromEntries(
          clearExpression.map((code) => [code, { type: current[code].type, expression: '', hideExpression: false }])
        ),
      });
      console.log(`自動計算をやめました: ${clearExpression.map(labelOf).join('、')}`);
    }
    if (remove.length > 0) {
      await request('DELETE', '/k/v1/preview/app/form/fields.json', { app, fields: remove });
      console.log(`消しました: ${remove.map(labelOf).join('、')}`);
    }
    if (add.length > 0) {
      await request('POST', '/k/v1/preview/app/form/fields.json', { app, properties });
      console.log(`足しました: ${add.map(labelOf).join('、')}`);
    }
  } catch (error) {
    // テスト環境に途中までの変更が残ると、次の実行が「反映していない変更がある」で止まるので、取り消して元に戻す
    await request('POST', '/k/v1/preview/app/deploy.json', { apps: [{ app }], revert: true });
    await waitForDeploy(request, app);
    throw new Error(`${error.message}\nテスト環境の変更は取り消しました（アプリは元のままです）`);
  }
  await request('POST', '/k/v1/preview/app/deploy.json', { apps: [{ app }] });
  await waitForDeploy(request, app);
  console.log(`アプリ ${app} を運用環境に反映しました`);
  console.log('\n次に行うこと:');
  console.log('- kintone の画面で、フォームの並びを整える（足したフィールドは下に並ぶ）');
  console.log('- 試しのレコード（5・６号棟前-01）に、区画・駐車場コード・用途を入れ直すか、消す');
}

try {
  await main();
} catch (error) {
  console.error(`エラー: ${error.message}`);
  process.exit(1);
}
