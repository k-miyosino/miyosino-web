# 広報ページ（設計）

広報委員会が、ホームページで発信する情報をまとめて扱うためのページの設計です。
**段階 1（広報委員の判定・広報ページ・リンク集）を作りました。** 段階 2・3 はまだです。

- ページ: `/member/koho`（広報委員にだけ、組合員専用ページのトップにリンクを出す）
- API: Cloudflare Worker `miyosino-koho`（`workers/api/koho.ts`）
- しくみは事務員専用ページ（`OFFICE.md`）・運用ダッシュボード（`OPS.md`）と同じ（kintone のアプリのアクセス権で役割を判定し、JWT に印を入れる）

## 目次

1. [全体像](#1-全体像)
2. [進め方](#2-進め方)
3. [広報委員の判定](#3-広報委員の判定)
4. [段階 1: リンク集](#4-段階-1-リンク集)
5. [段階 2: 言葉で頼むと PR ができる](#5-段階-2-言葉で頼むと-pr-ができる)
6. [段階 3: よく使う情報の入力画面](#6-段階-3-よく使う情報の入力画面)
7. [セキュリティ](#7-セキュリティ)
8. [決めてほしいこと・決まったこと](#8-決めてほしいこと決まったこと)

## 1. 全体像

```
【広報委員】組合員専用ページ →「広報ページ」（/member/koho）
   │
   ├─ ① kintone の情報（お知らせ・回覧板・イベントなど）を登録・更新・削除する
   │     段階 1: kintone の各アプリの画面へのリンク集
   │     段階 3: よく使うものは専用の入力画面
   │
   ├─ ② microCMS の中身（トップの写真など）を直す
   │     microCMS の編集画面へのリンク
   │
   └─ ③ ホームページの文言などを、言葉で頼んで直す（段階 2）
         「アクセスのページの〜を…に直して」と書いて送る
           → GitHub Actions の上で Claude がソースを直し、develop 向けの PR を作る
           → システム管理者がレビューしてマージする（自動ではマージしない）
           → 広報ページに「依頼 → PR → マージ → 公開」の進み具合を出す
```

ホームページのどの部分を、どこで直すかが 1 ページで分かることを、いちばん大事にします。

## 2. 進め方

| 段階 | 内容 | 状態 |
|---|---|---|
| 1 | 広報委員の判定、広報ページ、kintone と microCMS へのリンク集（「この部分はここで直す」の案内つき） | 実装済み（本番の設定は 4-3） |
| 2 | 言葉で頼むと PR ができる（GitHub Actions ＋ Claude） | 未着手 |
| 3 | よく使う情報の専用の入力画面（kintone の画面が難しいという声があったものから） | 未着手 |

- 段階 1 は、事務員専用ページで作ったしくみ（役割の判定・ページ・Worker の骨組み）がほぼそのまま使えるので、小さく始められる
- kintone の情報の更新は、どれも月に数回ずつ（決定済み）。件数は多くないので、まずリンク集で使ってもらい、段階 3 で入力画面を作るかは使ってみてから決める

## 3. 広報委員の判定

事務員の判定（`OFFICE.md` 3-2）と同じしくみにします。

1. kintone の「広報委員判定」アプリ（ID 145。「広報」スペース（ID 21）に置く）を、**「広報」グループ（グループコード `PublicRelations`）だけ閲覧可、Everyone はなし** にする。レコードは入れず、空のまま使う（読む権限があれば 0 件が返り、なければ 403。判定には閲覧の権限だけを使う）
2. 認証 Worker（`auth.ts`）が、ログインとトークン更新のたびに本人のトークンでこのアプリを読み、読めれば JWT に `koho: true` を入れる（`canReadApp` をそのまま使う）
3. `miyosino-koho` は `koho` が `true` でなければ 403 を返す

- 広報委員は全員 kintone にログインできる（決定済み）。kintone のグループは「広報」（グループコード `PublicRelations`）
- 広報委員は自宅の PC で使う前提なので、JWT の有効期限は組合員と同じ 7 日のままにする（事務員は窓口の PC をほかの人も使うので 12 時間）
- 判定は本人のトークンで読むので、「広報委員判定」アプリの API トークンは要らない
- 設定（判定のコードができてから）: `npx wrangler secret put KINTONE_KOHO_APP_ID --config wrangler.auth.toml`（値は 145）

## 4. 段階 1: リンク集

### 4-1. kintone の情報

ホームページは、次の kintone のアプリから表示しています（アプリ ID はコードから調べたもの）。

| ホームページの場所 | kintone のアプリ（ID） | 表示する Worker |
|---|---|---|
| 組合員専用ページのお知らせ | お知らせ（53） | `announcements` |
| 回覧板・配布資料 | 配布資料（54） | `circulars` |
| イベント情報 | イベント（49） | `events` |
| グリーンウェルネス | グリーンウェルネス（51） | `greenwellness` |
| 会議情報（議事録） | 会議情報（48） | `minutes` |
| 各種申請（届出・申請書のダウンロード） | 申請書（56） | `applications` |
| 団地の歴史 | 歴史（ID は `KINTONE_APP_ID_HISTORY`） | `history` |
| 周辺施設（**出さない**） | 周辺施設（ID は `KINTONE_APP_ID_PLACES`） | `places` |

- **周辺施設はリンク集に出さない**（決定済み）。周辺施設のアプリは、GitHub Actions のスケジュール（Sync Places）が Google の Places API の情報で毎月自動で入れるもので、広報委員が手で書くことはない。手で直しても次の同期で書き換わることがあり、リンクがあるとまぎらわしい。koho Worker に `KINTONE_APP_ID_PLACES` を入れなければ出ない（コードはそのまま。説明を直したい・閉店した施設を隠したいなど、手で直す使い方が出てきたら、ID を入れればリンクが出る）
- 1 つのアプリにつき「新しく書く（レコードの追加）」と「一覧を開く」のボタンを並べ、その情報がホームページのどこに出るかを一文で書く（例:「組合員専用ページのトップの『お知らせ』に、公開日の新しい順に出ます」）
- 公開・非公開の切り替え（`published` など）があるアプリは、その使い方も書く
- **リンクの一覧はページのコードに書かず、`miyosino-koho` が広報委員にだけ返す**（ページの HTML はだれでも取得できるため。運用ダッシュボードのリンク集と同じ）。kintone のドメイン・アプリ ID は Worker のシークレットと定義から作る
- kintone の画面の権限はアプリごとのアクセス権で決まるので、広報委員グループに、それぞれのアプリの「レコード追加・編集」の権限があることを確かめる（足りなければ管理者が足す）

### 4-2. microCMS の中身

- microCMS（`k-miyoshino.microcms.io`）で管理しているもの（トップの写真など）の編集画面へのリンク
- 「kintone で直すもの」と「microCMS で直すもの」と「ソースを直す（段階 2）もの」の見分けがつくよう、ホームページの主な場所ごとに「ここで直す」の早見表を付ける

### 4-3. 段階 1 の設定（本番）

1. 認証 Worker に「広報委員判定」アプリの ID を設定する（`workers/` で）:

   ```bash
   npx wrangler secret put KINTONE_KOHO_APP_ID --config wrangler.auth.toml   # 値は 145
   ```

2. koho Worker にシークレットを設定し、初回は手でデプロイする（以後は main へのマージで自動デプロイ）:

   ```bash
   npx wrangler secret put JWT_SECRET --config wrangler.koho.toml             # ほかの Worker と同じ値
   npx wrangler secret put KINTONE_DOMAIN --config wrangler.koho.toml
   npx wrangler secret put KINTONE_APP_ID_HISTORY --config wrangler.koho.toml # 任意。団地の歴史のアプリ ID
   # KINTONE_APP_ID_PLACES（周辺施設）は入れない（4-1。リンク集に出さない）
   npx wrangler deploy --config wrangler.koho.toml
   ```

3. Worker の URL が `https://miyosino-koho.anorimura-miyosino.workers.dev` でなければ、GitHub Secrets と `deploy.yml` に `NEXT_PUBLIC_KOHO_API_URL` を足す
4. 広報委員のアカウントでログインし直すと、組合員専用ページのトップに「広報ページ」のリンクが出る

**手元で試す**: `npm run koho:practice` で、本物の Worker・kintone の代わりに架空のデータを返す練習用のサーバー（`scripts/office-practice.mjs`）につないで画面を開ける（`http://localhost:3000/member/koho/`）。ログインも練習用のサーバーが広報委員としてログインしたことにするので、kintone にはつながない。リンク先は練習用の仮のもの。止めるときは Ctrl + C

## 5. 段階 2: 言葉で頼むと PR ができる

### 5-1. 流れ

```
[広報ページ] 依頼を書く（どのページの、どこを、どう直すか）→ 確認 → 送る
   ↓ miyosino-koho（広報委員だけ）
[D1: miyosino-koho] 依頼を記録（依頼番号・依頼した人・本文・状態）
   ↓ GitHub の repository_dispatch（本文は公開されない経路で渡す）
[GitHub Actions: koho-edit.yml] Claude（claude-code-action）がブランチを作ってソースを直し、
   develop 向けの PR を作る（PR には依頼番号と Claude の説明。依頼の本文は載せない。ラベル「広報の依頼」）
   ↓
[システム管理者] PR をレビューしてマージする（develop → staging → main の順に公開）
   ↓
[広報ページ] 依頼ごとに「受付 → PR ができた → マージ済み → 公開済み」と、PR へのリンクを出す
```

### 5-2. 決まりごと

- **マージは必ず人が行う**（決定済み。レビューとマージはシステム管理者）。自動ではマージしない。依頼の文章によっては思わぬ所まで直すことがあるため
- **直してよい範囲を絞る**: 表示の文言・画像の差し替えなど、ページの中身だけ。Worker・認証・設定のファイルは触らないよう、Action の指示と、PR の変更ファイルの確認（範囲外のファイルが入っていたら PR に印を付ける）の両方で守る
- **リポジトリは公開されている**: PR・Actions のログ・ソースの変更はだれでも見られる。そこで依頼の本文は D1 と広報ページにだけ置き、PR とログには出さない（2026-12）。Action には repository_dispatch で渡し、イベントのファイルから `.koho-request.md` に書き出して Claude に読ませる（手順の `with`・`env` に書くとログに出るため）。Claude のやりとりもログに出さない（`show_full_output`・`display_report` は false）。直した結果はホームページで公開されるので、広報ページで「個人情報は書かない」と案内する。依頼した人の名前も GitHub に渡さない
- **回数の上限**: AI の利用料は依頼の回数で決まるので、依頼は月 20 件までにする（決定済み。日本時間の月で数え、GitHub に渡せなかった依頼は数えない）
- **確かめやすくする**: PR に、直す前と直したあとの画面のスクリーンショットを付ける（Action の中で画面を開いて撮る）。システム管理者が画面の変化を見てレビューできるように
- **CLAUDE.md の決まりを守る**: Action の中の Claude もこのリポジトリの `CLAUDE.md` に従う（型チェック・ESLint・テストを通してから PR にする）

### 5-3. 作ったもの（2026-11）

| 部品 | ファイル | すること |
|---|---|---|
| 依頼の画面 | `src/components/member/koho/KohoRequestSection.tsx`・`KohoRequestList.tsx` | 広報ページの「ページの文章を言葉で頼む」。ページを選んで書く → 確認 → 頼む。今月の件数・これまでの依頼と状態（受付／PR ができた／マージ済み／取りやめ）・PR へのリンクを出す。一覧は動いている依頼を上に出し、済んだ依頼（マージ済み・取りやめ・送れなかった）はたたんで 10 件ずつ出す。長い本文は 2 行・80 文字で折りたたみ、「続きを見る」で開く（2026-12）。受付から 1 時間たっても PR がなければ「システム管理者に確かめてもらってください」と出す |
| 受付 | `workers/api/koho.ts`・`_koho-requests.ts` | `GET /koho/requests`（依頼と状態・今月の件数）、`POST /koho/requests`（月の上限まで受け付け、D1 に記録し、repository_dispatch `koho-edit` を送る）。状態はブランチ `koho/request-<依頼番号>` の PR を GitHub に問い合わせて決め、D1 に残す。依頼した人の名前は GitHub に渡さない |
| 記録 | `workers/migrations/koho/0001_create_koho_requests.sql` | D1 `miyosino-koho` の `koho_requests` |
| 直す | `.github/workflows/koho-edit.yml` | Claude（claude-code-action、`--model claude-opus-5-5`・`--max-turns 40`）がソースを直す。使えるのはファイルの読み書きと、型チェック・ESLint・テストだけ（push・PR はさせない。読み取りだけの GITHUB_TOKEN を渡す） |
| サブエージェント | `.claude/agents/koho-finder.md`（Haiku）・`koho-checker.md`（Sonnet） | 直す場所探しと、直したあとの型チェック・ESLint・テスト。中心の Opus は依頼を読んで直すことと説明に集中し、読むだけ・動かすだけの仕事を安いモデルに任せて利用料を抑える |
| 範囲の確かめ | `.github/koho/check-paths.sh` | 変わったファイルを、直してよい範囲（公開ページの中身・画像・定数）の中と外に分ける。範囲の外があれば PR を下書きにし、ファイルを PR に書く |
| PR | `.github/koho/open-pr.sh` | ブランチ `koho/request-<依頼番号>` に積み、develop 向けの PR（ラベル「広報の依頼」）を作る。PR の説明は、Claude が書いた `.koho-summary.md` と、本文を広報ページで見る案内（本文は載せない）。変更がなければ PR は作らない |

まだできないこと: 画像の差し替え（画像のファイルを依頼に付けられない）、直す前と後のスクリーンショット（ビルドに本番の環境変数が要るため）。

### 5-4. 使い始める準備

1. **D1 のテーブルを作る**（`workers/` で）: D1 `miyosino-koho` は作成済みで、`database_id` も `wrangler.koho.toml` に書いてある（2026-11）。残りはテーブルを作るだけ: `npx wrangler d1 migrations apply miyosino-koho --remote --config wrangler.koho.toml`
2. **GitHub のトークン**: このリポジトリだけの fine-grained トークンを作る（Contents と Pull requests の読み書き。Metadata の読み取りは自動で付く）。同じトークンを次の 2 か所に入れる
   - koho Worker: `npx wrangler secret put KOHO_GITHUB_TOKEN --config wrangler.koho.toml`（repository_dispatch を送り、PR の状態を読む）
   - GitHub Secrets の `KOHO_PR_TOKEN`（Action が push と PR に使う。GITHUB_TOKEN で作った PR では Test Frontend などが動かないため）
3. **Anthropic の API キー**: Claude Console で、チャットボットと同じ組織に「広報」のワークスペースを作り、その中で API キーを作って GitHub Secrets の `KOHO_ANTHROPIC_API_KEY` に入れる。請求はチャットボットと 1 つのまま、利用料はワークスペースごとに分けて見られる。Console の「Spend limits」で、広報のワークスペースに月の上限金額も決めておく（件数の上限と合わせて二重の歯止めにする）
4. 月の上限件数は `wrangler.koho.toml` の `KOHO_MONTHLY_LIMIT`（20）。変えるときはここを直して main に出す
5. 広報委員のアカウントで、試しに 1 件頼む → Actions の「Koho Edit」が動き、PR ができることを確かめる

## 6. 段階 3: よく使う情報の入力画面

- kintone の画面が難しいという声があった情報（例: お知らせ）だけ、事務員専用ページと同じ「1 画面に 1 つの質問」の入力画面を作る
- **お知らせは作った**（2026-12）: 広報ページの「お知らせを出す」。kintone に登録し、LINE公式アカウントでも知らせる。設計と設定は `LINE.md`
- 今の Worker の API トークンは読むだけの権限なので、書き込み（追加・編集）の権限を持つ広報用のトークンを新しく作る。削除の権限は付けない（削除は非公開にする操作で代える）
- 公開する前に、ホームページでの見え方を確かめられるようにする
- 段階 1 のリンク集を使ってもらってから、作るか・どの情報から作るかを決める

## 7. セキュリティ

- 広報ページと `miyosino-koho` は広報（JWT の `koho`）にだけ答える。リンク集・依頼の記録はページのコードに書かない
- GitHub のトークンはこのリポジトリだけ・必要な権限だけ。Worker のシークレットにだけ置く
- 言葉の依頼でできた PR は、必ずシステム管理者がレビューしてマージする。範囲外のファイルを直した PR には印を付ける
- 依頼の本文は PR・Actions のログに出さない。直した結果は公開されるので、個人情報を書かないよう画面で案内する
- 広報委員をやめた人は「広報」グループから外す（反映は次のログインかトークン更新の時点）

## 8. 決めてほしいこと・決まったこと

### 決めてほしいこと

いまはない。

### 決まったこと

| 日付 | 決めたこと | 設計への反映 |
|---|---|---|
| 2026-11 | 広報委員会のための広報ページを作る。kintone の情報の登録・更新・削除、microCMS へのリンク、言葉で頼むと PR ができる、の 3 つを入口にする | 1 章 |
| 2026-11 | 広報委員は全員 kintone にログインできる | 3 章 |
| 2026-11 | kintone の情報の更新は、それぞれ月に数回 | 2 章 |
| 2026-11 | 言葉の依頼でできた PR のレビューとマージは、システム管理者が行う | 5-2 |
| 2026-11 | kintone のグループは「広報」（コード `PublicRelations`）。広報用のスペース（ID 21）を作り、判定に使う「広報委員判定」アプリ（ID 145）を置いた。判定に API トークンは要らない | 3 章 |
| 2026-11 | 判定用のアプリの名前を「広報委員判定」「事務員判定」にする（コードはアプリ ID だけを見るので、名前を変えても動きは変わらない） | 3 章 |
| 2026-11 | 「広報」グループには、リンク集の kintone のアプリ（お知らせなど）の追加・編集の権限がある | 4-1 |
| 2026-11 | 周辺施設はリンク集に出さない（Places API で毎月自動で入れるので、広報委員は手で書かない）。koho Worker に `KINTONE_APP_ID_PLACES` を入れない | 4-1 |
| 2026-11 | 「言葉で頼む」の依頼の上限は、1 日ではなく月で数え、月 20 件まで | 5-2 |
| 2026-11 | Anthropic の API キーは、チャットボットと同じ組織の「広報」ワークスペースで作る（請求は 1 つのまま、利用料を分けて見る。ワークスペースに月の上限金額も決める） | 5-4 |
| 2026-11 | 依頼を直す Claude は Opus を中心にし、場所探し（Haiku）と確かめ（Sonnet）をサブエージェントに任せて利用料を抑える | 5-3 |
