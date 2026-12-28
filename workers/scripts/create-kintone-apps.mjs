#!/usr/bin/env node
/**
 * 事務員専用ページで使う kintone のアプリを、定義の JSON（workers/kintone/*.json）から作る。
 * 既定は「台帳の更新記録」（ledger-log.json。OFFICE.md 0-3）。--definition で M_駐車区画（parking-section.json。0-9-1）なども作れる。
 * 管理者の PC で、アプリごとに一度だけ実行する。Worker からは使わない。
 * （事務員の判定に使う空の「事務員判定」アプリは、手で作る。OFFICE.md 3-2）
 *
 * アプリを作る操作は API トークンではできないので、cybozu.com のログイン名とパスワードで認証する。
 * パスワードは環境変数で渡し、ファイルには書かない・画面にも出さない。
 *
 * 使い方（workers/ で。まず開発用の kintone で試す）:
 *
 *   PowerShell:
 *     $env:KINTONE_USERNAME = "admin"; $env:KINTONE_PASSWORD = "..."
 *     node scripts/create-kintone-apps.mjs --domain example.cybozu.com --space 20 --clerk-group clerks
 *     node scripts/create-kintone-apps.mjs --domain example.cybozu.com --space 6 --clerk-group clerks --definition parking-section.json
 *     node scripts/create-kintone-apps.mjs --domain example.cybozu.com --space 6 --clerk-group clerks --definition parking-reservation.json --lookup-apps parking=118,property=40
 *     node scripts/create-kintone-apps.mjs --domain example.cybozu.com --clerk-group clerks --definition site-settings.json   （SITE-SETTINGS.md）
 *     Remove-Item Env:KINTONE_PASSWORD
 *
 * 引数:
 *   --domain        cybozu.com のドメイン（例: example.cybozu.com）。環境変数 KINTONE_DOMAIN でもよい
 *   --clerk-group   「事務員」グループのグループコード（cybozu.com 共通管理 → 組織/グループ で確かめる）
 *   --admin-group   管理者のグループコード（既定: Administrators）
 *   --space         アプリを作るスペースの ID（任意。無ければスペースに入れず、ポータルの「アプリ」の一覧に作る）。
 *                   スペースの ID は、スペースを開いたときの URL の /k/#/space/ のあとの数字（「事務処理」は 20）
 *   --thread        スペースの中のスレッドの ID（任意。無ければそのスペースの既定のスレッド）
 *   --definition    workers/kintone/ の定義のファイル名（既定: ledger-log.json）
 *   --lookup-app    定義にルックアップが 1 つあるとき、参照するアプリの ID（M_駐車場なら M_駐車区画の ID）
 *   --lookup-apps   ルックアップが複数あるとき、フィールドごとの参照先（駐車場予約なら parking=<M_駐車場の ID>,property=<M_物件の ID>）
 *   --dry-run       kintone に送らず、送る内容（パスワードを除く）を表示する
 *
 * できあがったら、kintone の画面で次を行う（API ではできない）:
 *   - アプリの API トークンを作る（定義の nextSteps に書いた権限で）
 *   - 表示されたアプリ ID を、Worker のシークレットに設定する（最後に表示するコマンド）
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeClient, parseArgs, toDomain, toId, waitForDeploy } from './_kintone-cli.mjs';
import { parseLookupApps, toKintoneProperties } from './_kintone-definition.mjs';

const DEFINITIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'kintone');
const DEFAULT_DEFINITION = 'ledger-log.json';

function loadDefinition(file) {
  // workers/kintone/ の中のファイル名だけを受け付ける（パスを渡して、ほかの場所の JSON を読まないように）
  if (!/^[a-z0-9-]+\.json$/.test(file)) {
    throw new Error(`--definition には workers/kintone/ の定義のファイル名を指定してください（例: parking-section.json）: ${file}`);
  }
  return JSON.parse(readFileSync(join(DEFINITIONS_DIR, file), 'utf8'));
}

/** アクセス権: 事務員グループ・管理者グループに定義どおり、ほかの人（everyone）にはなし */
function buildRights(definition, args) {
  const none = {
    recordViewable: false,
    recordAddable: false,
    recordEditable: false,
    recordDeletable: false,
    recordImportable: false,
    recordExportable: false,
    appEditable: false,
  };
  return [
    { entity: { type: 'GROUP', code: args['admin-group'] }, includeSubs: false, ...definition.rights.adminGroup },
    { entity: { type: 'GROUP', code: args['clerk-group'] }, includeSubs: false, ...definition.rights.clerkGroup },
    { entity: { type: 'GROUP', code: 'everyone' }, includeSubs: false, ...none },
  ];
}

/** スペースに作るときの space・thread。スレッドの指定がなければ、スペースの既定のスレッドを問い合わせる */
async function resolvePlace(request, args) {
  if (!args.space) {
    if (args.thread) throw new Error('--thread を使うときは --space も指定してください');
    return {};
  }
  const thread =
    args.thread ??
    toId(String((await request('GET', '/k/v1/space.json', { id: args.space })).defaultThread), 'kintone が返したスレッドの ID');
  return { space: args.space, thread };
}

/** ルックアップの参照先（--lookup-app ならすべてに、--lookup-apps ならフィールドごとに） */
function lookupAppsOf(args) {
  return args['lookup-apps'] ?? args['lookup-app'];
}

async function createApp(request, definition, args) {
  const place = await resolvePlace(request, args);
  const created = await request('POST', '/k/v1/preview/app.json', {
    name: definition.name,
    ...place,
  });
  // kintone の応答も、数字だけかを確かめてから使う（ログ・以後のリクエストに入れるため）
  const appId = toId(String(created.app), 'kintone が返したアプリの ID');
  console.log(
    `- 「${definition.name}」アプリを作りました（アプリ ID: ${appId}。${
      place.space ? `スペース ${place.space} のスレッド ${place.thread}` : 'スペースに入れず、ポータルのアプリ一覧'
    }）`
  );

  await request('PUT', '/k/v1/preview/app/settings.json', {
    app: appId,
    description: definition.description,
  });
  if (Object.keys(definition.properties).length > 0) {
    await request('POST', '/k/v1/preview/app/form/fields.json', {
      app: appId,
      properties: toKintoneProperties(definition.properties, lookupAppsOf(args)),
    });
    console.log(`  フィールドを ${Object.keys(definition.properties).length} 個足しました`);
  }
  await request('PUT', '/k/v1/preview/app/acl.json', {
    app: appId,
    rights: buildRights(definition, args),
  });
  console.log('  アクセス権を設定しました');
  await request('POST', '/k/v1/preview/app/deploy.json', { apps: [{ app: appId }] });
  await waitForDeploy(request, appId);
  console.log('  運用環境に反映しました');
  if (definition.initialRecords?.length > 0) {
    await request('POST', '/k/v1/records.json', { app: appId, records: definition.initialRecords });
    console.log(`  最初のレコードを ${definition.initialRecords.length} 件入れました`);
  }
  return appId;
}

async function main() {
  const args = parseArgs(process.argv.slice(2), { 'admin-group': 'Administrators', definition: DEFAULT_DEFINITION });
  args.domain = toDomain(args.domain ?? process.env.KINTONE_DOMAIN);
  args.space = toId(args.space, '--space');
  args.thread = toId(args.thread, '--thread');
  args['lookup-app'] = toId(args['lookup-app'], '--lookup-app');
  if (args['lookup-app'] && args['lookup-apps']) throw new Error('--lookup-app と --lookup-apps は、どちらか一方だけを指定してください');
  args['lookup-apps'] = parseLookupApps(args['lookup-apps']);
  if (!args['clerk-group']) throw new Error('--clerk-group（「事務員」グループのグループコード）を指定してください');

  // ドライランでは、仮の ID（0）を返す
  const request = makeClient(args, (method, path) => {
    if (path === '/k/v1/preview/app.json') return { app: '0' };
    if (path === '/k/v1/space.json') return { defaultThread: '0' };
    return { apps: [{ status: 'SUCCESS' }] };
  });
  const definition = loadDefinition(args.definition);
  // ルックアップの参照先が足りなければ、アプリを作る前に止める（作ってから失敗すると、空のアプリが残るため）
  toKintoneProperties(definition.properties, lookupAppsOf(args));
  const appId = await createApp(request, definition, args);

  console.log('\n次に行うこと:');
  for (const step of definition.nextSteps ?? []) console.log(`- ${step}`);
  if (definition.secret) {
    const worker = definition.worker ?? 'office';
    console.log(
      `- ${worker} Worker に「${definition.name}」アプリの ID を設定する: npx wrangler secret put ${definition.secret} --config wrangler.${worker}.toml   （値: ${appId}）`
    );
  }
}

main().catch((error) => {
  console.error(`エラー: ${error.message}`);
  process.exit(1);
});
