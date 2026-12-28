# CLAUDE.md - miyosino-web プロジェクト指示書

かわつる三芳野団地のホームページ（Next.js 15 + TypeScript + Tailwind CSS、静的エクスポート）と、
API キーを預かる Cloudflare Workers（`workers/`）。構成の詳細は `README.md` と `.claude/commands/architect.md` を参照。
組合員向けチャットボット（`miyosino-chat`）の運用・設定は `CHATBOT.md` を参照。
IT委員（管理者）向けの「ホームページの運用」（以前の運用ダッシュボード。`/ops/it/`・`miyosino-ops`）と定期タスク・秘密情報の一覧は `OPS.md` を参照。
事務員のページ（以前の事務員専用ページ。`/ops/office/`・`miyosino-office`。事務員が台帳（組合員・所有状況・駐車場契約）を登録・更新する入口。住所・電話番号などの個人情報を扱う申請のしくみは総会の承認まで止めている）の設計は `OFFICE.md` を参照。
広報委員のページ（以前の広報ページ。`/ops/koho/`・`miyosino-koho`。kintone・microCMS へのリンク集、言葉で頼むと PR ができる）の設計は `KOHO.md` を参照。
事務員専用ページ・広報ページ・運用ダッシュボードを、ホームページとは別の外枠の「組合運用ページ」（`/ops/`。左のメニューは役割ではなく仕事で分ける: 組合員への発信（お知らせ・会議情報・配布資料など）・台帳の管理・引落の状況・ホームページの編集・システム管理。以前の運用ダッシュボードはシステム管理 `/ops/it/` の「ホームページの運用」）にまとめた（段階 1 を実装済み）。設計は `OPS-PORTAL.md` を参照。
どの役割がどの操作を使えるかは `src/shared/permissions/opsOperations.ts` の表で決め、画面と Worker（今は koho）の両方が読む（`OPS-PORTAL.md` 2-4）。
組合員専用ページ（`/member/`）の外枠は `src/components/member/MemberShell.tsx`（上のバー・メニュー（パソコンは左、スマホ・タブレットは画面の下）・ログインの確認）、メニューは `memberMenu.ts`、ホームは `home/MemberHome.tsx`。文字の大きさ・ボタンは組合運用ページと同じ決まり（`OPS-PORTAL.md` 3-2）で、色は青。
お知らせを LINE公式アカウントでも配信するしくみ（広報ページの「お知らせを出す」。段階 1・2 を実装済み。正式に使うと決まるまで、kintone の「サイト設定」で OFF にしている。LINE には本文を出さず、タイトルとリンクと、チェックした画像だけ送る）の設計は `LINE.md` を参照。
機能の ON・OFF などの切り替えは、コードのフラグではなく kintone の「サイト設定」アプリで行い、Worker（`workers/api/_site-settings.ts`）が読む。足し方は `SITE-SETTINGS.md` を参照。

## 確認のコマンド

変更は型チェックと ESLint、テスト（Vitest）で確かめる。フロントエンドのテストは `src/` の `*.test.ts(x)`（チャットの答えのリンク、ログインのトークン、モーダルの開閉など）、Workers のテストは `workers/test/`（ログイン・JWT・管理者の判定など）。

```bash
npx tsc --noEmit                 # フロントエンド（ルートの tsconfig.json）
npx tsc --noEmit -p workers      # Workers とそのテスト（以前からの型エラーが数件ある）
npx eslint src                   # src/ だけ。workers/ は Prettier の既存エラーが多いので対象外
npm test                         # フロントエンドのテスト（画面を使うものは jsdom で動かす）
cd workers && npm test           # Workers のテスト（外への通信は差し替えるので、秘密情報なしで動く）
```

フロントエンドのテストは、PR と develop への push で `Test Frontend` が、staging・main では Deploy がビルドの前に動かす。
Workers のテストは、PR と develop・staging への push で `Test Workers` が、main へのマージでは Deploy Workers がデプロイの前に動かす。どちらも通らなければ公開しない。
チャットの答えの表示（`ChatAnswer.tsx`）・ログインのトークン（`src/shared/utils/auth.ts`）・認証の Worker（`auth.ts`・`_jwt.ts`）・運用ダッシュボード（`ops.ts`）を変えたら、テストも直すか足す。

`npm run build` は GitHub Secrets の環境変数（`NEXT_PUBLIC_*`）が前提なので、ローカルやクラウドでは通らないことがある。

### フック（`.claude/settings.json`）

- 編集後: 編集したファイルを型チェックと ESLint で確かめ、エラーがあれば知らせる（`.claude/hooks/post_edit_check.py`）
- 終了前: 未コミットのコード変更があれば型チェックと ESLint を実行し、エラーなら終了させない（`.claude/hooks/stop_check.py`）
- `git add`/`git commit`: 秘密情報のファイルが含まれていればブロックする（`.claude/hooks/pre_git_guard.py`）

Workers の既存の型エラーは `.claude/hooks/_checks.py` の `KNOWN_WORKER_ERRORS` で除外している。直したらそこから消す。

## ブランチ

`develop` → `staging` → `main` の順に PR でマージする。作業ブランチは `develop` から切り、PR も `develop` に向ける。
`staging` へのマージで GitHub Pages に、`main` へのマージ（`workers/` に変更があるとき）で Cloudflare Workers にデプロイされる。

## セキュリティ制約

- `.env*`（`.env.local` など）・`workers/.dev.vars`・`*.pem` は秘密情報。読んだ内容を出力しない・コミットしない
  （見本の `workers/.dev.vars.example` は追跡してよい）
- Kintone・microCMS の API キーは Workers の secrets にだけ置く。フロントエンドのコードに書かない

## クラウド（claude.ai/code）で作業するとき

- クラウド環境は Linux（Ubuntu 24.04）。Node.js は入っている。依存パッケージは `scripts/cloud-setup.sh`（環境のセットアップスクリプト）で入れる。
  `node_modules` がなければ、まず `npm ci --ignore-scripts` と `cd workers && npm ci --ignore-scripts` を実行する
- 秘密情報（`.env.local`・`workers/.dev.vars`）はないので、`npm run dev`・`npm run build`・`wrangler dev` で実際のデータを使った画面や API は確かめられない。
  Kintone・microCMS・Cloudflare へのデプロイ（`wrangler deploy`）もしない
- 確かめられるのは型チェックと ESLint まで。画面や Workers の動作を変えたときは、確かめていないことを PR に書き、
  利用者にローカル（`npm run dev`）や staging での確認を頼む
