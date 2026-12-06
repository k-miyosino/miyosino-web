#!/usr/bin/env node
/**
 * 作ってある「台帳の更新記録」アプリの「手続き」（type）に、定義（workers/kintone/ledger-log.json）にあって
 * まだない選択肢を足し、運用環境に反映する（OFFICE.md 0-7 の準備）。管理者の PC で実行する。Worker からは使わない。
 *
 * - 足すだけで、今ある選択肢は消さない（定義にない選択肢は後ろに残し、知らせる）。並びは定義の順にそろえる
 * - アプリの設定を変える操作は API トークンではできないので、cybozu.com のログイン名とパスワードで認証する。
 *   パスワードは環境変数で渡し、ファイルには書かない・画面にも出さない
 * - ほかの人がアプリの設定を変えている途中（テスト環境のフィールドが運用環境と違う）なら、一緒に反映しないよう止める
 * - 何度実行してもよい（足すものがなければ何もしない）
 *
 * 使い方（workers/ で。まず開発用の kintone で試す）:
 *
 *   PowerShell:
 *     $env:KINTONE_USERNAME = "admin"; $env:KINTONE_PASSWORD = "..."
 *     node scripts/update-ledger-log-options.mjs --domain example.cybozu.com --app 146 --dry-run
 *     node scripts/update-ledger-log-options.mjs --domain example.cybozu.com --app 146
 *     Remove-Item Env:KINTONE_PASSWORD
 *
 * 引数:
 *   --domain    cybozu.com のドメイン（例: example.cybozu.com）。環境変数 KINTONE_DOMAIN でもよい
 *   --app       台帳の更新記録アプリの ID（開発用 146・本番 147）
 *   --dry-run   kintone の今の設定を読んで、足す選択肢を表示するだけ（書き換えない・反映しない。読むのにパスワードは要る）
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeClient, parseArgs, toDomain, toId, waitForDeploy } from './_kintone-cli.mjs';
import { mergeOptions, optionLabels, sameFields } from './_ledger-log-options.mjs';

const DEFINITION = join(dirname(fileURLToPath(import.meta.url)), '..', 'kintone', 'ledger-log.json');
const FIELD = 'type';

async function main() {
  const args = parseArgs(process.argv.slice(2));
  args.domain = toDomain(args.domain ?? process.env.KINTONE_DOMAIN);
  const app = toId(args.app, '--app');
  if (!app) throw new Error('--app（台帳の更新記録アプリの ID。開発用 146・本番 147）を指定してください');
  const dryRun = Boolean(args['dry-run']);

  // ドライランでも今の設定は読む（読むのは本物に送り、書き換え・反映だけを止める）
  const request = makeClient({ domain: args.domain });
  const desired = JSON.parse(readFileSync(DEFINITION, 'utf8')).properties[FIELD];

  const [preview, live] = await Promise.all([
    request('GET', '/k/v1/preview/app/form/fields.json', { app }),
    request('GET', '/k/v1/app/form/fields.json', { app }),
  ]);
  const field = preview.properties?.[FIELD];
  if (field?.type !== 'DROP_DOWN') {
    throw new Error(
      `アプリ ${app} に、ドロップダウンの「${FIELD}」（手続き）がありません。台帳の更新記録アプリの ID か確かめてください`
    );
  }
  console.log(`アプリ ${app} の「手続き」の今の選択肢: ${optionLabels(field.options).join('、')}`);

  const { options, added, extra, changed } = mergeOptions(field.options, desired.options);
  if (extra.length > 0) {
    console.log(`定義にない選択肢があります（消さずに後ろに残します）: ${extra.join('、')}`);
  }
  if (!changed) {
    console.log('足す選択肢はありません。定義のとおりです');
    return;
  }
  console.log(added.length > 0 ? `足す選択肢: ${added.join('、')}` : '足す選択肢はありません（並びだけ定義の順にそろえます）');
  console.log(`変更後の選択肢: ${optionLabels(options).join('、')}`);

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

  await request('PUT', '/k/v1/preview/app/form/fields.json', {
    app,
    properties: { [FIELD]: { type: 'DROP_DOWN', options } },
  });
  await request('POST', '/k/v1/preview/app/deploy.json', { apps: [{ app }] });
  await waitForDeploy(request, app);
  console.log(`アプリ ${app} の「手続き」に選択肢を足し、運用環境に反映しました`);
}

try {
  await main();
} catch (error) {
  console.error(`エラー: ${error.message}`);
  process.exit(1);
}
