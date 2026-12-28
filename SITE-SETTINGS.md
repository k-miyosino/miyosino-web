# サイト設定（機能の切り替え）

機能の ON・OFF や、これから増える選択（問い合わせの受け取り先など）を、kintone の「サイト設定」アプリで切り替えるしくみです。
変えるのにコードの変更や公開は要りません。だれがいつ変えたかは、kintone のレコードの変更履歴に残ります。

## 1. 今ある設定

| 設定名 | 設定キー | 値 | 読めないとき | 使うところ |
|---|---|---|---|---|
| お知らせの LINE 配信 | `line_notice` | ON / OFF | OFF | koho Worker（`LINE.md` 11 章） |

## 2. しくみ

- アプリの項目: 設定名（`name`）・値（`value`。ドロップダウン）・説明（`description`）・設定キー（`key`。重複禁止）。定義は `workers/kintone/site-settings.json`
- 見る・変えるのは管理者（Administrators）だけ。レコードの削除はだれにもさせない
- Worker（`workers/api/_site-settings.ts`）が、使うたびに kintone を読む。ためておかないので、変えたら画面を開き直したときから効く
- **画面で隠すだけにしない。** 値は Worker が画面に渡し、Worker 自身も操作のたびに確かめて断る
- **設定は権限の代わりにならない。** 引落情報のように本人にだけ見せるものは、ON・OFF とは別に、本人の分だけを返す確認を必ず行う
- 読めない・レコードがない・決めた値でないときは、決めておいた値（上の表の「読めないとき」）を使う。機能を出すかどうかの設定は OFF にする
- トークンなどの秘密の値は入れない（今までどおり Worker のシークレットに置く）
- ステージングと本番は同じ Worker を使うので、**切り替えは両方に同時に効く**

## 3. 使い始める設定（1 回だけ）

済むまでは、すべて「読めないとき」の値になる（LINE 配信は OFF のまま）。`workers/` で行う（値はチャットや PR に貼らない）。

1. アプリを作る（LINE 配信のレコードも OFF で入る）。`--domain` は自分のドメイン、`--clerk-group` は事務員グループのコード（事務員には見えない設定で作る）

   ```powershell
   $env:KINTONE_USERNAME = "admin"; $env:KINTONE_PASSWORD = "..."
   node scripts/create-kintone-apps.mjs --domain example.cybozu.com --clerk-group clerks --definition site-settings.json
   Remove-Item Env:KINTONE_PASSWORD
   ```

2. アプリの設定 → API トークンで、**レコード閲覧だけ**のトークンを作り、「アプリを更新」する
3. `npx wrangler secret put KINTONE_APP_ID_SITE_SETTINGS --config wrangler.koho.toml`（1 で表示されたアプリの ID）
4. `npx wrangler secret put KINTONE_SITE_SETTINGS_TOKEN --config wrangler.koho.toml`（2 のトークン）

## 4. 設定を足すとき

1. `workers/api/_site-settings.ts` の `SITE_SETTINGS` に、設定キー・値・読めないときの値を足す
2. `workers/kintone/site-settings.json` の「値」の選択肢（今ないものがあれば）と `initialRecords` に足す。kintone のアプリにも、手で同じ選択肢とレコードを足す
3. 使う Worker で `readSiteSettings` を呼ぶ。koho 以外の Worker なら、シークレット 2 つをその Worker にも設定する
4. 1 章の表に足す

予定しているもの（それぞれの機能を作るときに足す）: 組合員専用ページのダッシュボードに引落情報を出すか（読めないときは OFF）、問い合わせを LINE・kintone のどちらで受け取るか（読めないときは、届かなくならないよう決まった受け取り先）。
