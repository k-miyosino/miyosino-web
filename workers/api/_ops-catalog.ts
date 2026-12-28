/**
 * 運用ダッシュボードに出す定期タスク・秘密情報・リンクの定義（ops Worker から管理者にだけ返す）
 *
 * フロントエンドのコードに置かないのは、静的エクスポートの HTML や JS はだれでも読めるため。
 * 項目を足す・直すときはここを書き換えて PR を出す（OPS.md）。
 * 秘密情報の「値」は絶対に書かない。名前・置き場所・入れ替え手順だけを書く。
 */

import { CLOUDFLARE_ACCOUNT_ID } from './_worker-errors';

const REPO_URL = 'https://github.com/k-miyosino/miyosino-web';

/** 周期: 月1・年1・期限日（その日までに1回）・きっかけがあったとき */
export type OpsCadence =
  | { type: 'monthly' }
  | { type: 'yearly' }
  | { type: 'deadline'; date: string } // YYYY-MM-DD（日本時間）
  | { type: 'event'; when: string };

export interface OpsLink {
  label: string;
  url: string;
}

export interface OpsTask {
  id: string;
  title: string;
  cadence: OpsCadence;
  steps: string[];
  links?: OpsLink[];
}

export type OpsSecretCategoryId =
  | 'login'
  | 'data'
  | 'office'
  | 'koho'
  | 'chat'
  | 'form'
  | 'deploy'
  | 'monitor'
  | 'personal'
  | 'public';

/** 登録先の1か所。url があれば、その設定画面へのリンクにする */
export interface OpsPlace {
  /** 場所の種類（画面ではこの単位でまとめる。例: Cloudflare Workers、GitHub Secrets） */
  place: string;
  label: string;
  url?: string;
}

export interface OpsSecretCategory {
  id: OpsSecretCategoryId;
  label: string;
  description: string;
}

export interface OpsSecret {
  id: string;
  category: OpsSecretCategoryId;
  name: string;
  /** 何に使っているか */
  purpose: string;
  /** 登録先: 入れ替えたあとに新しい値を設定し直す場所 */
  registeredIn: OpsPlace[];
  /** 発行元: 新しい値を作る場所 */
  issuer: { label: string; url?: string };
  /** 漏れたとき（または担当交代のとき）の入れ替え手順 */
  rotate: string[];
  /** 入れ替えたあとに起きること・やること */
  after?: string;
}

export interface OpsLinkGroup {
  title: string;
  links: OpsLink[];
}

export const OPS_TASKS: OpsTask[] = [
  {
    id: 'dependabot-prs',
    title: 'Dependabot の PR を確かめてマージする',
    cadence: { type: 'monthly' },
    steps: [
      '月はじめに Dependabot が develop 向けに更新の PR を作る',
      '1件ずつ型チェック・ビルドで確かめ、develop → staging → main の順にマージする',
      'メジャー更新で使えないものは閉じて .github/dependabot.yml の ignore に足す',
    ],
    links: [
      { label: 'Dependabot の PR', url: `${REPO_URL}/pulls/app%2Fdependabot` },
      { label: 'Dependabot alerts', url: `${REPO_URL}/security/dependabot` },
    ],
  },
  {
    id: 'usage-fees',
    title: '利用料を確かめる',
    cadence: { type: 'monthly' },
    steps: [
      'Anthropic コンソールでチャットの利用額を見る（目安は月 1,500 円前後）。spend limit が設定されているかも確かめる',
      'Google Cloud の請求で Places API（Sync Places が毎週使う）と Maps の利用額を見る',
      'Cloudflare で Workers と D1 の利用量が無料枠に収まっているかを見る',
      'Cloudflare の Workers KV で、LINE に載せる写真の置き場所（miyosino-line-images）が無料枠（保存 1 GB・書き込み 1 日 1,000 回）に収まっているかを見る（LINE.md 7 章）',
    ],
    links: [
      { label: 'Anthropic コンソール', url: 'https://console.anthropic.com/' },
      { label: 'Google Cloud の請求', url: 'https://console.cloud.google.com/billing' },
      { label: 'Cloudflare', url: 'https://dash.cloudflare.com/' },
    ],
  },
  {
    id: 'scheduled-jobs',
    title: '自動実行が失敗していないか確かめる',
    cadence: { type: 'monthly' },
    steps: [
      'このページの「GitHub の状態」で Sync Places（毎週月曜 3:00）が成功しているかを見る',
      'このページの「Worker」で、エラーが出ている Worker がないかを見る（チャット Worker の定期実行（毎日 4:00、古いログの削除）と office Worker の定期実行（毎日 4:30、1 年たった駐車場予約の来客の氏名・ナンバーを空にする）の失敗もここに数えられる）',
      'Check Worker Errors（毎日 9:00）が失敗したときは GitHub からメールが届く。届いたら Cloudflare の Worker の「Logs」で中身を確かめる',
      'Rebuild Contents（毎日 4:00 と microCMS の更新のたび）が、Deploy を staging で動かせているかを見る。Deploy が失敗していると、microCMS の更新がサイトに出ない',
    ],
    links: [
      { label: 'GitHub Actions', url: `${REPO_URL}/actions` },
      { label: 'Cloudflare Workers', url: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages' },
    ],
  },
  {
    id: 'line-quota',
    title: 'LINE の通数と友だちの数を見る',
    cadence: { type: 'monthly' },
    steps: [
      'LINE Official Account Manager の「分析」で、先月に送った通数と友だちの数を見る',
      '無料プランは月 200 通まで（友だちの数 × 送った回数。例: 友だち 50 人なら月 4 回）。超えるとその月は送れず、広報ページの「お知らせを出す」も「今月はもう送れません」と止める',
      '足りなくなりそうなら、有料プラン（ライトプラン）に上げるかを理事会で決める。料金は申し込む前に公式の料金ページで確かめる（LINE.md 9 章）',
      'ブロックが増えていたら、LINE で送るお知らせを絞るよう広報委員に伝える',
    ],
    links: [
      { label: 'LINE Official Account Manager', url: 'https://manager.line.biz/' },
      { label: 'LINE公式アカウントの料金プラン', url: 'https://www.lycbiz.com/jp/service/line-official-account/plan/' },
    ],
  },
  {
    id: 'chat-review',
    title: 'チャットの質問ログと評価を見る',
    cadence: { type: 'monthly' },
    steps: [
      'このページの「チャット」→「見直し」で、未対応の質問と答えを見る（「わからなかった」「少しわかった」の評価、答えられなかった・断った答えが入る）',
      '答えが足りない質問は、ページの中身や案内文（workers/api/chat-guide.ts、ページの一覧は src/shared/constants/sitePages.ts）を直し、「直した」を記録する。直さなくてよいものは「対応不要」を記録する',
      '直した質問は「想定質問の行をコピー」で workers/eval/chat-questions.md に足し、npm run chat:eval で答えが良くなったかを確かめる（CHATBOT.md の 4 章）',
    ],
  },
  {
    id: 'domain-ssl',
    title: 'ドメインと SSL 証明書を確かめる',
    cadence: { type: 'yearly' },
    steps: [
      'k-miyosino.com の更新期限と自動更新の設定を確かめる',
      'さくらのコントロールパネルで、無料 SSL が自動で更新されているかを確かめる',
    ],
    links: [{ label: 'さくらのコントロールパネル', url: 'https://secure.sakura.ad.jp/rs/cp/' }],
  },
  {
    id: 'hazard-map',
    title: 'ハザードマップの記述を確かめる',
    cadence: { type: 'yearly' },
    steps: [
      '川越市の「小江戸川越マップ」（洪水・内水・地域の危険度・液状化）で団地の想定が変わっていないかを見る',
      '変わっていたら src/components/features/HazardMapSection.tsx の記述と確認した年月を直す',
    ],
    links: [{ label: '川越市のハザードマップ', url: 'https://www.city.kawagoe.saitama.jp/kurashi/anshin/1001545/1001576/index.html' }],
  },
  {
    id: 'chat-model',
    title: 'チャットのモデルを確かめる',
    cadence: { type: 'yearly' },
    steps: [
      'workers/wrangler.chat.toml の CHAT_MODEL が廃止予定になっていないかを確かめる',
      '切り替えるときは npm run chat:eval で比べてから（CHATBOT.md）',
    ],
    links: [{ label: 'Claude のモデルの廃止予定', url: 'https://platform.claude.com/docs/en/about-claude/model-deprecations' }],
  },
  {
    id: 'compat-date',
    title: 'Workers の compatibility_date を上げる',
    cadence: { type: 'yearly' },
    steps: [
      '前回の日付以降に入った互換性フラグを Cloudflare のドキュメントで洗い出し、コードと照らし合わせる',
      '手元の wrangler dev で新旧の日付の応答を比べ、全 Worker を --dry-run でまとめてから PR にする',
    ],
    links: [
      { label: '互換性フラグの一覧', url: 'https://developers.cloudflare.com/workers/configuration/compatibility-flags/' },
    ],
  },
  {
    id: 'node-24-eol',
    title: 'Node.js 24 のサポートが切れる前に上げる',
    cadence: { type: 'deadline', date: '2028-04-30' },
    steps: [
      'GitHub Actions の node-version、Dockerfile、@types/node を次の LTS（26 など）に上げる',
      '.github/dependabot.yml の @types/node の ignore も見直す',
    ],
    links: [{ label: 'Node.js のリリース予定', url: 'https://nodejs.org/en/about/previous-releases' }],
  },
  {
    id: 'nextjs-16',
    title: 'Next.js 16 に移行する',
    // Next.js 15 は Maintenance LTS。セキュリティ修正は 2027-01-31 まで（2026-11 時点のサポート方針のページ）
    cadence: { type: 'deadline', date: '2027-01-31' },
    steps: [
      'Next.js 15 のセキュリティ修正が終わる（2027-01-31）前に移行する',
      '移行のときに ESLint 10・TypeScript 7 もまとめて上げ、.github/dependabot.yml の ignore を外す',
    ],
    links: [{ label: 'Next.js のサポート方針', url: 'https://nextjs.org/support-policy' }],
  },
  {
    id: 'microcms-webhook-token',
    title: 'microCMS の Webhook に入れた GitHub のトークンを入れ替える',
    cadence: { type: 'yearly' },
    steps: [
      'GitHub の Fine-grained token は期限がある。切れると microCMS を更新してもサイトに出なくなる（毎日 4:00 の定期ビルドで1日遅れで出る）',
      '期限の前に、このページの「秘密情報」の MICROCMS_WEBHOOK_GITHUB_TOKEN の手順で入れ替える',
    ],
    links: [{ label: 'GitHub のトークン', url: 'https://github.com/settings/personal-access-tokens' }],
  },
  {
    id: 'handover',
    title: '担当が替わったら秘密情報とアカウントを引き継ぐ',
    cadence: { type: 'event', when: '役員・担当の交代のとき' },
    steps: [
      'このページの「秘密情報」を上から順に入れ替える',
      'GitHub・Cloudflare・Google Cloud・Anthropic・さくら・microCMS・ドメインの管理者を新しい担当に替える',
      'LINE公式アカウント（LINE Official Account Manager の「権限」）と LINE Developers のプロバイダの管理者に新しい担当を足し、前の担当を外す。テスト送信の宛先（LINE_TEST_USER_IDS）も新しい担当の LINE にする',
      'kintone の「システム管理」グループ（Administrators）のメンバーを替える（ダッシュボードを見られる人が替わる）',
    ],
  },
];

/** 秘密情報の種類（画面ではこの順に表を分ける） */
export const OPS_SECRET_CATEGORIES: OpsSecretCategory[] = [
  { id: 'login', label: 'ログイン', description: '組合員のログインに使うもの' },
  {
    id: 'data',
    label: 'データの読み込み',
    description: 'kintone・microCMS・Google からデータを読むためのもの',
  },
  {
    id: 'office',
    label: '事務員ページ',
    description: '台帳（組合員・所有状況・駐車場の契約）を読み書きするもの',
  },
  {
    id: 'koho',
    label: '広報ページ',
    description: '広報委員の依頼から、Claude が直して PR を作るのと、お知らせを出して LINE でも知らせるのに使うもの',
  },
  {
    id: 'chat',
    label: 'チャット（AI）',
    description: 'サイト案内チャットに使うもの',
  },
  {
    id: 'form',
    label: 'お問い合わせフォーム',
    description: 'フォームのロボット対策に使うもの',
  },
  {
    id: 'deploy',
    label: 'デプロイ（公開の作業）',
    description: 'GitHub Actions がサイトや Worker を公開するときに使うもの',
  },
  {
    id: 'monitor',
    label: '見張り',
    description: 'Worker のエラーを調べるのに使うもの（読み取りだけ）',
  },
  {
    id: 'personal',
    label: '各自の PC で使うもの',
    description: '管理者が自分の PC の道具で使うもの',
  },
  {
    id: 'public',
    label: '公開してよいキー',
    description:
      'ブラウザに出る前提のキー。漏れても入れ替えは不要で、使える場所の制限がかかっているかを確かめる',
  },
];


/** Cloudflare Workers の設定画面（変数とシークレット）へのリンク。name は Worker の名前（miyosino-… の後ろ） */
function worker(name: string, note?: string): OpsPlace {
  return {
    place: 'Cloudflare Workers',
    label: note ? `${name}（${note}）` : name,
    url: `https://dash.cloudflare.com/${CLOUDFLARE_ACCOUNT_ID}/workers/services/view/miyosino-${name}/production/settings`,
  };
}

/** GitHub の Actions の Secrets の画面へのリンク */
function githubSecret(name: string): OpsPlace {
  return {
    place: 'GitHub Secrets',
    label: name,
    url: `${REPO_URL}/settings/secrets/actions`,
  };
}

export const JWT_WORKERS = [
  'auth',
  'announcements',
  'applications',
  'chat',
  'circulars',
  'events',
  'greenwellness',
  'koho',
  'minutes',
  'office',
  'ops',
];

export const OPS_SECRETS: OpsSecret[] = [
  {
    id: 'jwt-secret',
    category: 'login',
    name: 'JWT_SECRET',
    purpose: 'ログインの印（トークン）に署名し、本物かを確かめる',
    registeredIn: JWT_WORKERS.map((name) => worker(name)),
    issuer: { label: '自分で作る（npm run rotate-jwt-secret。値は画面にも出さない。だれも知らなくてよい）' },
    rotate: [
      'workers/ で npm run rotate-jwt-secret -- --dry-run を実行し、入れる Worker の一覧を見る（コードが JWT_SECRET を読む Worker を自動で見つける）',
      'npm run rotate-jwt-secret を実行する。新しい値を作り、すべての Worker に入れる（途中で失敗したら、もう一度実行して全部を入れ直す）',
      'ログインし直して、お知らせ・事務員ページ・運用ダッシュボードなどが開くかを確かめる',
    ],
    after: 'ログイン中の全員がログアウトされ、ログインし直しになる',
  },
  {
    id: 'kintone-client-secret',
    category: 'login',
    name: 'KINTONE_CLIENT_SECRET',
    purpose: 'kintone のアカウントでログインする（OAuth）',
    registeredIn: [worker('auth')],
    issuer: { label: 'cybozu.com 共通管理 → 外部連携 → OAuth クライアント' },
    rotate: [
      'cybozu.com 共通管理 → 外部連携 → OAuth クライアントで、クライアントシークレットを作り直す',
      'wrangler secret put KINTONE_CLIENT_SECRET --config wrangler.auth.toml で設定する',
    ],
    after: '入れ替えるまでの間はログインできない',
  },
  {
    id: 'kintone-api-tokens',
    category: 'data',
    name: 'kintone の API トークン（アプリごと）',
    purpose:
      '組合員専用ページのデータ（お知らせ・回覧板・議事録など）と、あゆみ・周辺施設を kintone から読む',
    registeredIn: [
      worker('announcements', 'KINTONE_API_TOKEN'),
      worker('greenwellness', 'KINTONE_API_TOKEN'),
      worker('applications', 'KINTONE_API_TOKEN_APPLICATIONS'),
      worker('circulars', 'KINTONE_API_TOKEN_CIRCULARS'),
      worker('events', 'KINTONE_API_TOKEN_EVENTS'),
      worker('history-api', 'KINTONE_API_TOKEN_HISTORY'),
      worker('minutes', 'KINTONE_API_TOKEN_MINUTES'),
      worker('places-api', 'KINTONE_API_TOKEN_PLACES'),
      githubSecret('KINTONE_API_TOKEN_PLACES（Sync Places）'),
    ],
    issuer: { label: 'kintone の各アプリの設定 → API トークン' },
    rotate: [
      '漏れたトークンのアプリで「アプリの設定 → API トークン」を開き、トークンを作り直して「アプリを更新」する',
      '対応する Worker に wrangler secret put で設定する（周辺施設は GitHub Secrets の KINTONE_API_TOKEN_PLACES も）',
    ],
  },
  {
    id: 'kintone-office-token',
    category: 'office',
    name: 'KINTONE_API_TOKEN_OFFICE',
    purpose:
      '事務員ページが台帳を読み、名義変更・駐車場の契約・駐車場の予約などを書き込む。「アプリ ID:トークン」をカンマでつないで 1 つの値にし、Worker が通信ごとに要るトークンだけを送る（OFFICE.md 0-6）',
    registeredIn: [
      worker('office'),
      { place: '各自の PC', label: 'workers/.dev.vars（開発用の kintone のトークンだけ）' },
    ],
    issuer: { label: 'kintone の各アプリの設定 → API トークン（事務処理専用に作る。請求アプリのトークンとは分ける）' },
    rotate: [
      '次のアプリで、事務処理専用のトークンを作り直して「アプリを更新」する（削除の権限は付けない。かっこの中は本番のアプリ ID）。閲覧・追加・編集: M_組合員（131）・所有状況（132）・駐車場契約（136）・台帳の更新記録（147）・駐車場予約。閲覧: M_物件（133）・M_駐車区画・M_駐車場',
      '各アプリの「API トークン」の画面に出るトークンの文字列に、そのアプリ ID を「133:トークン」のように付けて、全部カンマでつなぎ（空白は入れない。順番は問わない）、wrangler secret put KINTONE_API_TOKEN_OFFICE --config wrangler.office.toml で設定する',
      '事務員ページで住戸の詳細と駐車場の契約が開くのを確かめてから、古いトークンを消す（請求アプリのトークンは消さない）',
    ],
    after: 'トークンが 1 つでも足りないと、そのアプリを使うところが 500 になり、Worker のログに「app ○○ のトークンがありません」と出る',
  },
  {
    id: 'kintone-billing-read-token',
    category: 'office',
    name: 'KINTONE_BILLING_READ_TOKEN',
    purpose:
      '組合運用ページの「引落の状況」が T_請求を読む（閲覧だけ。滞納の情報なので事務員にだけ返す。OPS-PORTAL.md 2-2）。書き込みのトークンのまとまり（KINTONE_API_TOKEN_OFFICE）には入れない',
    registeredIn: [worker('office')],
    issuer: { label: 'kintone の T_請求の設定 → API トークン（閲覧だけ。請求アプリのトークンとは分ける）' },
    rotate: [
      'T_請求（本番 137・開発用 46）で、閲覧だけの API トークンを作り直して「アプリを更新」する',
      'トークンの文字列だけを（アプリ ID は付けない）、wrangler secret put KINTONE_BILLING_READ_TOKEN --config wrangler.office.toml で設定する',
      '「引落の状況」が開くのを確かめてから、古いトークンを消す（請求アプリのトークンは消さない）',
    ],
    after: 'トークンが違うと「引落の状況」だけが読めなくなる。台帳の管理には影響しない',
  },
  {
    id: 'koho-github-token',
    category: 'koho',
    name: 'KOHO_GITHUB_TOKEN',
    purpose: '広報ページから、GitHub に直す作業を頼み（repository_dispatch）、PR の状態を読む',
    registeredIn: [worker('koho')],
    issuer: {
      label: 'GitHub → Settings → Developer settings → Fine-grained tokens',
      url: 'https://github.com/settings/personal-access-tokens',
    },
    rotate: [
      'GitHub で Fine-grained token を作る。Resource owner は k-miyosino、対象は miyosino-web だけ、権限は Contents・Pull requests の読み書き',
      'wrangler secret put KOHO_GITHUB_TOKEN --config wrangler.koho.toml で設定する',
      '広報ページで依頼の一覧が開くのを確かめてから、古いトークンを消す',
    ],
  },
  {
    id: 'kintone-announcements-write-token',
    category: 'koho',
    name: 'KINTONE_ANNOUNCEMENTS_WRITE_TOKEN',
    purpose: '広報ページの「お知らせを出す」で、お知らせアプリ（53）にレコードと添付を追加する（LINE.md）',
    registeredIn: [worker('koho')],
    issuer: { label: 'kintone のお知らせアプリ（53）の設定 → API トークン（閲覧・追加だけ。編集・削除は付けない）' },
    rotate: [
      'お知らせアプリ（53）の「アプリの設定 → API トークン」で、漏れたトークンを消して新しく作り（閲覧・追加だけ）、「アプリを更新」する',
      'wrangler secret put KINTONE_ANNOUNCEMENTS_WRITE_TOKEN --config wrangler.koho.toml で設定する',
    ],
    after: 'ホームページの「お知らせ」を読む announcements の KINTONE_API_TOKEN（閲覧だけ）とは別のトークン',
  },
  {
    id: 'kintone-events-write-token',
    category: 'koho',
    name: 'KINTONE_EVENTS_WRITE_TOKEN',
    purpose: '組合運用ページの「予定のカレンダー」で、イベントアプリ（49）の予定を登録・編集・削除する（OPS-PORTAL.md 2-5）',
    registeredIn: [worker('koho')],
    issuer: { label: 'kintone のイベントアプリ（49）の設定 → API トークン（閲覧・追加・編集・削除）' },
    rotate: [
      'イベントアプリ（49）の「アプリの設定 → API トークン」で、漏れたトークンを消して新しく作り（閲覧・追加・編集・削除）、「アプリを更新」する',
      'wrangler secret put KINTONE_EVENTS_WRITE_TOKEN --config wrangler.koho.toml で設定する',
    ],
    after:
      '自動登録のパソコンにも同じトークンを入れているときは、そちらも新しいものに入れ替える。ホームページの「イベント情報」を読む events の KINTONE_API_TOKEN_EVENTS（閲覧だけ）は別のものなので消さない',
  },
  {
    id: 'kintone-circulars-write-token',
    category: 'koho',
    name: 'KINTONE_CIRCULARS_WRITE_TOKEN',
    purpose: '組合運用ページで、回覧板・配布資料を配布資料アプリ（54）に登録する（OPS-PORTAL.md 2-6）',
    registeredIn: [worker('koho')],
    issuer: { label: 'kintone の配布資料アプリ（54）の設定 → API トークン（閲覧・追加）' },
    rotate: [
      '配布資料アプリ（54）の「アプリの設定 → API トークン」で、漏れたトークンを消して新しく作り（閲覧・追加）、「アプリを更新」する',
      'wrangler secret put KINTONE_CIRCULARS_WRITE_TOKEN --config wrangler.koho.toml で設定する',
    ],
    after:
      '自動登録のパソコンにも同じトークンを入れているときは、そちらも新しいものに入れ替える。組合員専用ページで読むトークン（閲覧だけ）は別のものなので消さない',
  },
  {
    id: 'kintone-minutes-write-token',
    category: 'koho',
    name: 'KINTONE_MINUTES_WRITE_TOKEN',
    purpose: '組合運用ページで、会議情報を会議情報アプリ（48）に登録し、議事録・音声をあとから足す（OPS-PORTAL.md 2-6）。予定とつなぐため KINTONE_EVENTS_WRITE_TOKEN も使う',
    registeredIn: [worker('koho')],
    issuer: { label: 'kintone の会議情報アプリ（48）の設定 → API トークン（閲覧・追加・編集）' },
    rotate: [
      '会議情報アプリ（48）の「アプリの設定 → API トークン」で、漏れたトークンを消して新しく作り（閲覧・追加・編集）、「アプリを更新」する',
      'wrangler secret put KINTONE_MINUTES_WRITE_TOKEN --config wrangler.koho.toml で設定する',
    ],
    after:
      '自動登録のパソコンにも同じトークンを入れているときは、そちらも新しいものに入れ替える。組合員専用ページで読むトークン（閲覧だけ）は別のものなので消さない',
  },
  {
    id: 'kintone-import-log-token',
    category: 'koho',
    name: 'KINTONE_IMPORT_LOG_TOKEN',
    purpose: '組合運用ページのダッシュボードに、配布資料・会議情報の自動登録の結果（152）を出す',
    registeredIn: [worker('koho')],
    issuer: { label: 'kintone の「配布資料 自動登録の記録」（152）の設定 → API トークン（閲覧だけ）' },
    rotate: [
      '「配布資料 自動登録の記録」（152）の「アプリの設定 → API トークン」で、漏れたトークンを消して新しく作り（閲覧だけ）、「アプリを更新」する',
      'wrangler secret put KINTONE_IMPORT_LOG_TOKEN --config wrangler.koho.toml で設定する',
    ],
    after: '自動登録のパソコンに入れた、記録を足すためのトークン（レコード追加）とは別のもの。そちらは消さない',
  },
  {
    id: 'kintone-site-settings-token',
    category: 'koho',
    name: 'KINTONE_SITE_SETTINGS_TOKEN',
    purpose: 'サイト設定アプリ（機能の ON・OFF。SITE-SETTINGS.md）を読む。読めないと、お知らせの LINE 配信は OFF になる',
    registeredIn: [worker('koho')],
    issuer: { label: 'kintone のサイト設定アプリの設定 → API トークン（閲覧だけ）' },
    rotate: [
      'サイト設定アプリの「アプリの設定 → API トークン」で、漏れたトークンを消して新しく作り（閲覧だけ）、「アプリを更新」する',
      'wrangler secret put KINTONE_SITE_SETTINGS_TOKEN --config wrangler.koho.toml で設定する',
    ],
  },
  {
    id: 'line-channel-access-token',
    category: 'koho',
    name: 'LINE_CHANNEL_ACCESS_TOKEN',
    purpose: '広報ページの「お知らせを出す」で、LINE公式アカウントの友だちに知らせる。どのアカウントから送るかは、このトークンだけで決まる（LINE.md 5-6）',
    registeredIn: [worker('koho')],
    issuer: {
      label: 'LINE Developers → チャネル → Messaging API 設定 → チャネルアクセストークン（長期）',
      url: 'https://developers.line.biz/console/',
    },
    rotate: [
      'LINE Developers のチャネルの「Messaging API 設定」で、チャネルアクセストークン（長期）を再発行する（古いトークンはすぐ使えなくなる）',
      'wrangler secret put LINE_CHANNEL_ACCESS_TOKEN --config wrangler.koho.toml で設定する',
      '広報ページの「お知らせを出す」で「テスト送信」を押し、運営の LINE に届くのを確かめる',
    ],
    after:
      '別の LINE公式アカウントに替えるときは、LINE_TEST_USER_IDS も入れ直す（ユーザー ID はプロバイダごとに違う）。友だちは引き継げない',
  },
  {
    id: 'koho-pr-token',
    category: 'koho',
    name: 'KOHO_PR_TOKEN',
    purpose: '広報の依頼（koho-edit.yml）で、直したものを push して PR を作る',
    registeredIn: [githubSecret('KOHO_PR_TOKEN')],
    issuer: {
      label: 'GitHub → Settings → Developer settings → Fine-grained tokens',
      url: 'https://github.com/settings/personal-access-tokens',
    },
    rotate: [
      'GitHub で Fine-grained token を作る。対象は miyosino-web だけ、権限は Contents・Pull requests の読み書き',
      'GitHub の Settings → Secrets and variables → Actions で KOHO_PR_TOKEN を書き換える',
      '広報ページから小さな依頼を 1 つ出し、PR ができるのを確かめてから、古いトークンを消す',
    ],
  },
  {
    id: 'koho-anthropic-api-key',
    category: 'koho',
    name: 'KOHO_ANTHROPIC_API_KEY',
    purpose: '広報の依頼（koho-edit.yml）で、Claude がサイトを直す（チャット用の ANTHROPIC_API_KEY とは分ける）',
    registeredIn: [githubSecret('KOHO_ANTHROPIC_API_KEY')],
    issuer: {
      label: 'Anthropic コンソールの「広報」ワークスペース',
      url: 'https://console.anthropic.com/',
    },
    rotate: [
      'Anthropic コンソールの「広報」ワークスペースで新しいキーを作る',
      'GitHub の Settings → Secrets and variables → Actions で KOHO_ANTHROPIC_API_KEY を書き換える',
      'コンソールで古いキーを削除する',
    ],
  },
  {
    id: 'microcms-api-key',
    category: 'data',
    name: 'MICROCMS_API_KEY',
    purpose: 'お知らせ・トップの写真など、microCMS の中身を読む',
    registeredIn: [worker('contents-api')],
    issuer: { label: 'microCMS の API キー', url: 'https://app.microcms.io/' },
    rotate: [
      'microCMS の「API キー」で新しいキーを作る（読み取りだけの権限）',
      'wrangler secret put MICROCMS_API_KEY --config wrangler.contents.toml で設定し、古いキーを削除する',
    ],
  },
  {
    id: 'google-places-api-key',
    category: 'data',
    name: 'GOOGLE_PLACES_API_KEY',
    purpose: 'Sync Places が周辺施設の情報を Google から取ってくる',
    registeredIn: [githubSecret('GOOGLE_PLACES_API_KEY')],
    issuer: {
      label: 'Google Cloud の認証情報',
      url: 'https://console.cloud.google.com/apis/credentials',
    },
    rotate: [
      'Google Cloud の「認証情報」で新しいキーを作り、Places API だけに制限する',
      'GitHub Secrets を書き換え、Sync Places を手動で実行して確かめてから古いキーを削除する',
    ],
  },
  {
    id: 'anthropic-api-key',
    category: 'chat',
    name: 'ANTHROPIC_API_KEY',
    purpose: 'サイト案内チャットの答えを作る（Claude）',
    registeredIn: [worker('chat')],
    issuer: {
      label: 'Anthropic コンソール',
      url: 'https://console.anthropic.com/',
    },
    rotate: [
      'Anthropic コンソールで新しいキーを作る',
      'wrangler secret put ANTHROPIC_API_KEY --config wrangler.chat.toml で設定する',
      'コンソールで古いキーを削除する',
    ],
  },
  {
    id: 'turnstile-secret-key',
    category: 'form',
    name: 'TURNSTILE_SECRET_KEY',
    purpose: 'お問い合わせフォームがロボットからの送信でないかを確かめる',
    registeredIn: [worker('contact-api')],
    issuer: {
      label: 'Cloudflare の Turnstile',
      url: 'https://dash.cloudflare.com/',
    },
    rotate: [
      'Cloudflare の Turnstile でシークレットキーを入れ替える（Rotate secret key）',
      'wrangler secret put TURNSTILE_SECRET_KEY --config wrangler.contact.toml で設定する',
    ],
  },
  {
    id: 'cloudflare-api-token',
    category: 'deploy',
    name: 'CLOUDFLARE_API_TOKEN',
    purpose: 'GitHub Actions から Cloudflare Workers をデプロイする',
    registeredIn: [
      githubSecret('CLOUDFLARE_API_TOKEN'),
      { place: '各自の PC', label: 'workers/.dev.vars（ある場合）' },
    ],
    issuer: {
      label: 'Cloudflare → My Profile → API Tokens',
      url: 'https://dash.cloudflare.com/profile/api-tokens',
    },
    rotate: [
      'Cloudflare → My Profile → API Tokens で「GitHub Actions - miyosino-web」を Roll する',
      'GitHub の Settings → Secrets and variables → Actions で CLOUDFLARE_API_TOKEN を書き換える',
    ],
  },
  {
    id: 'cloudflare-analytics-token',
    category: 'monitor',
    name: 'CLOUDFLARE_ANALYTICS_TOKEN',
    purpose:
      'Worker ごとのエラー数を Cloudflare の分析 API から読む（このページの「Worker」と、毎日の Check Worker Errors）',
    registeredIn: [
      worker('ops'),
      githubSecret('CLOUDFLARE_ANALYTICS_TOKEN'),
    ],
    issuer: {
      label: 'Cloudflare → My Profile → API Tokens',
      url: 'https://dash.cloudflare.com/profile/api-tokens',
    },
    rotate: [
      'Cloudflare → My Profile → API Tokens で「Worker のエラー確認 - miyosino-web」を Roll する（権限は Account Analytics: Read だけ）',
      'wrangler secret put CLOUDFLARE_ANALYTICS_TOKEN --config wrangler.ops.toml で設定し直す',
      'GitHub の Settings → Secrets and variables → Actions で CLOUDFLARE_ANALYTICS_TOKEN を書き換える',
    ],
  },
  {
    id: 'microcms-webhook-github-token',
    category: 'deploy',
    name: 'MICROCMS_WEBHOOK_GITHUB_TOKEN',
    purpose:
      'microCMS を更新したときに、GitHub の Rebuild Contents を呼んでサイトをビルドし直す（microCMS の Webhook「GitHub Actions」に入れる）',
    registeredIn: [
      {
        place: 'microCMS',
        label: '各 API の「API設定」→「Webhook」→ GitHub Actions',
      },
    ],
    issuer: {
      label: 'GitHub → Settings → Developer settings → Fine-grained tokens',
      url: 'https://github.com/settings/personal-access-tokens',
    },
    rotate: [
      'GitHub で Fine-grained token を作る。Resource owner は k-miyosino、対象は miyosino-web だけ、権限は Contents: Read and write だけ',
      'microCMS の各 API の Webhook（GitHub Actions）で、トークンを新しい値に書き換える',
      'microCMS の内容を1つ公開し直し、GitHub の Actions に Rebuild Contents と Deploy が出ることを確かめてから、古いトークンを消す',
    ],
    after: 'トークンの期限の日を、このページの定期タスク「microCMS の Webhook に入れた GitHub のトークンを入れ替える」の目安にする',
  },
  {
    id: 'sakura-ssh-key',
    category: 'deploy',
    name: 'SAKURA_SSH_KEY',
    purpose: 'さくらのサーバーにサイトのファイルを送る（/v2 のテスト、本番）',
    registeredIn: [
      githubSecret('SAKURA_SSH_KEY'),
      { place: 'さくらのサーバー', label: '~/.ssh/authorized_keys（公開鍵）' },
    ],
    issuer: { label: '自分で作る（ssh-keygen）' },
    rotate: [
      '新しい鍵の組を作り、公開鍵をさくらの ~/.ssh/authorized_keys に足す',
      'GitHub Secrets の SAKURA_SSH_KEY を新しい秘密鍵に書き換え、Deploy v2 Test で確かめる',
      'authorized_keys から古い公開鍵を消す',
    ],
  },
  {
    id: 'microcms-mcp-key',
    category: 'personal',
    name: 'microCMS の MCP 用キー',
    purpose: 'Claude から microCMS の中身を編集する',
    registeredIn: [
      {
        place: '各自の PC',
        label: 'MCP の設定（.mcp.json で参照する環境変数）',
      },
    ],
    issuer: { label: 'microCMS の API キー', url: 'https://app.microcms.io/' },
    rotate: [
      'microCMS の「API キー」で漏れたキーを削除し、新しいキーを作る',
      '使っている人の PC の環境変数を書き換える（MICROCMS_MCP.md）',
    ],
  },
  {
    id: 'google-maps-api-key',
    category: 'public',
    name: 'Google Maps の API キー（NEXT_PUBLIC_GOOGLE_MAPS_API_KEY）',
    purpose: 'アクセスページの地図を表示する',
    registeredIn: [
      {
        place: 'フロントエンドの環境変数',
        label: '.env.local、ビルドの環境',
      },
    ],
    issuer: {
      label: 'Google Cloud の認証情報',
      url: 'https://console.cloud.google.com/apis/credentials',
    },
    rotate: [
      'ブラウザに出る前提のキー。漏れたというより、HTTP リファラーの制限（k-miyosino.com・github.io）がかかっているかを確かめる',
      '入れ替えるときは Google Cloud で新しいキーを作って制限をかけ、環境変数を書き換えて再ビルドする',
    ],
  },
];

/** 秘密ではないが、Worker・GitHub に設定する値（アプリ ID・ドメインなど）。漏れても入れ替えは不要 */
export interface OpsSetting {
  id: string;
  name: string;
  /** 何に使っているか */
  purpose: string;
  /** 設定する場所 */
  registeredIn: OpsPlace[];
  /** 値（秘密でないものだけ。わからないものは書かない） */
  values?: { label: string; value: string }[];
}

/** kintone のアプリ ID の、本番と開発用の値（OFFICE.md 0-6 の表と同じ） */
function appIds(production: string, development?: string): { label: string; value: string }[] {
  return [
    { label: '本番', value: production },
    ...(development ? [{ label: '開発用', value: development }] : []),
  ];
}

const KINTONE_DOMAIN_WORKERS = [
  'announcements',
  'applications',
  'auth',
  'circulars',
  'events',
  'greenwellness',
  'history-api',
  'koho',
  'minutes',
  'office',
  'ops',
  'places-api',
];

export const OPS_SETTINGS: OpsSetting[] = [
  {
    id: 'kintone-domain',
    name: 'KINTONE_DOMAIN',
    purpose: 'kintone のドメイン（すべての kintone を使う Worker で同じ値）',
    registeredIn: [
      ...KINTONE_DOMAIN_WORKERS.map((name) => worker(name)),
      githubSecret('KINTONE_DOMAIN（Sync Places）'),
    ],
  },
  {
    id: 'kintone-client-id',
    name: 'KINTONE_CLIENT_ID',
    purpose: 'kintone のアカウントでログインする（OAuth のクライアント ID。KINTONE_CLIENT_SECRET と組）',
    registeredIn: [worker('auth')],
  },
  {
    id: 'kintone-login-log-app-id',
    name: 'KINTONE_LOGIN_LOG_APP_ID',
    purpose: 'ログイン記録アプリ。ログインした人を識別する（CHATBOT.md）',
    registeredIn: [worker('auth')],
  },
  {
    id: 'kintone-office-clerk-app-id',
    name: 'KINTONE_OFFICE_CLERK_APP_ID',
    purpose: '事務員判定アプリ。このアプリを読める人を事務員とみなす（OFFICE.md 3-2）',
    registeredIn: [worker('auth')],
  },
  {
    id: 'kintone-ops-admin-app-id',
    name: 'KINTONE_OPS_ADMIN_APP_ID',
    purpose: '管理者判定アプリ。このアプリを読める人を管理者とみなす（運用ダッシュボードを見られる。OPS.md）',
    registeredIn: [worker('auth')],
  },
  {
    id: 'kintone-koho-app-id',
    name: 'KINTONE_KOHO_APP_ID',
    purpose: '広報委員判定アプリ。このアプリを読める人を広報委員とみなす（KOHO.md）',
    registeredIn: [worker('auth')],
  },
  {
    id: 'line-test-user-ids',
    name: 'LINE_TEST_USER_IDS',
    purpose:
      '広報ページの「テスト送信」の宛先。運営の LINE のユーザー ID（LINE Developers のチャネル基本設定の「あなたのユーザーID」）をカンマ区切りで',
    registeredIn: [worker('koho')],
  },
  {
    id: 'kintone-app-id-site-settings',
    name: 'KINTONE_APP_ID_SITE_SETTINGS',
    purpose:
      'サイト設定アプリ（機能の ON・OFF。SITE-SETTINGS.md。KINTONE_SITE_SETTINGS_TOKEN と一緒に設定する。どちらかがないと、お知らせの LINE 配信は OFF になる）',
    registeredIn: [worker('koho')],
  },
  {
    id: 'kintone-app-id-property',
    name: 'KINTONE_APP_ID_PROPERTY',
    purpose: '事務員ページ: M_物件（住戸の一覧）',
    registeredIn: [worker('office')],
    values: appIds('133', '40'),
  },
  {
    id: 'kintone-app-id-ownership',
    name: 'KINTONE_APP_ID_OWNERSHIP',
    purpose: '事務員ページ: M_組合員物件所有状況',
    registeredIn: [worker('office')],
    values: appIds('132', '44'),
  },
  {
    id: 'kintone-app-id-member',
    name: 'KINTONE_APP_ID_MEMBER',
    purpose: '事務員ページ: M_組合員（名義変更・氏名の変更で書く）',
    registeredIn: [worker('office')],
    values: appIds('131', '96'),
  },
  {
    id: 'kintone-app-id-ledger-log',
    name: 'KINTONE_APP_ID_LEDGER_LOG',
    purpose: '事務員ページ: 台帳の更新記録（だれが・いつ・何を変えたか。取り消しにも使う）',
    registeredIn: [worker('office')],
    values: appIds('147', '146'),
  },
  {
    id: 'kintone-app-id-parking',
    name: 'KINTONE_APP_ID_PARKING',
    purpose:
      '事務員ページ: M_組合員駐車場契約（任意。設定しないと駐車場の表示・登録・更新ができない。設定するときは、このアプリのトークンも KINTONE_API_TOKEN_OFFICE に入れる）',
    registeredIn: [worker('office')],
    values: appIds('136', '43'),
  },
  {
    id: 'kintone-app-id-billing',
    name: 'KINTONE_APP_ID_BILLING',
    purpose:
      '組合運用ページの「引落の状況」: T_請求（任意。KINTONE_BILLING_READ_TOKEN と一緒に設定する。どちらかがないと「準備がまだできていません」と出る）',
    registeredIn: [worker('office')],
    values: appIds('137', '46'),
  },
  {
    id: 'kintone-app-id-parking-section',
    name: 'KINTONE_APP_ID_PARKING_SECTION',
    purpose:
      '事務員ページ: M_駐車区画（来客用・臨時駐車場の予約。OFFICE.md 0-9。設定しないと予約の API が使えない。このアプリのトークン（閲覧）も KINTONE_API_TOKEN_OFFICE に入れる）',
    registeredIn: [worker('office')],
    values: [{ label: '開発用', value: '150' }],
  },
  {
    id: 'kintone-app-id-parking-space',
    name: 'KINTONE_APP_ID_PARKING_SPACE',
    purpose:
      '事務員ページ: M_駐車場（来客用・臨時駐車場の予約。予約できる駐車場と有効期間。このアプリのトークン（閲覧）も KINTONE_API_TOKEN_OFFICE に入れる）',
    registeredIn: [worker('office')],
    values: [{ label: '開発用', value: '118' }],
  },
  {
    id: 'kintone-app-id-parking-reservation',
    name: 'KINTONE_APP_ID_PARKING_RESERVATION',
    purpose:
      '事務員ページ: 駐車場予約（来客用・臨時駐車場の予約の記録。このアプリのトークン（閲覧・追加・編集）も KINTONE_API_TOKEN_OFFICE に入れる）',
    registeredIn: [worker('office')],
    values: [{ label: '開発用', value: '151' }],
  },
  {
    id: 'kintone-app-id-history',
    name: 'KINTONE_APP_ID_HISTORY',
    purpose: 'あゆみのアプリ',
    registeredIn: [worker('history-api')],
  },
  {
    id: 'kintone-app-id-places',
    name: 'KINTONE_APP_ID_PLACES',
    purpose: '周辺施設のアプリ（表示と、Sync Places の書き込み）',
    registeredIn: [worker('places-api'), githubSecret('KINTONE_APP_ID_PLACES（Sync Places）')],
  },
  {
    id: 'microcms-api-base-url',
    name: 'MICROCMS_API_BASE_URL',
    purpose: 'microCMS の API の URL',
    registeredIn: [worker('contents-api')],
  },
  {
    id: 'turnstile-site-key',
    name: 'TURNSTILE_SITE_KEY',
    purpose: 'お問い合わせフォームのロボット対策の「サイトキー」（ブラウザに出る前提。TURNSTILE_SECRET_KEY と組）',
    registeredIn: [worker('contact-api')],
  },
  {
    id: 'sakura-connection',
    name: 'さくらの接続先（SAKURA_SSH_HOST・SAKURA_SSH_USERNAME・SAKURA_DEPLOY_PATH）',
    purpose: 'さくらのサーバーにサイトのファイルを送るときの、サーバー名・ユーザー名・置き場所（鍵は SAKURA_SSH_KEY）',
    registeredIn: [
      githubSecret('SAKURA_SSH_HOST'),
      githubSecret('SAKURA_SSH_USERNAME'),
      githubSecret('SAKURA_DEPLOY_PATH'),
    ],
  },
  {
    id: 'next-public-env',
    name: '画面の環境変数（NEXT_PUBLIC_…）',
    purpose:
      '画面から呼ぶ Worker の URL・GA の ID など。ビルドのときに画面に埋め込まれる（ブラウザに出る前提）',
    registeredIn: [
      githubSecret('NEXT_PUBLIC_…（Deploy のビルド）'),
      { place: '各自の PC', label: '.env.local（npm run dev）' },
    ],
  },
];

export function buildLinkGroups(kintoneDomain?: string): OpsLinkGroup[] {
  return [
    {
      title: 'アクセス解析',
      links: [
        { label: 'Google Analytics', url: 'https://analytics.google.com/' },
        { label: 'Looker Studio', url: 'https://lookerstudio.google.com/' },
        { label: 'Google Search Console', url: 'https://search.google.com/search-console' },
      ],
    },
    {
      title: 'サーバー・サービス',
      links: [
        { label: 'Cloudflare', url: 'https://dash.cloudflare.com/' },
        { label: 'Anthropic コンソール', url: 'https://console.anthropic.com/' },
        { label: 'Google Cloud', url: 'https://console.cloud.google.com/' },
        { label: 'さくらのコントロールパネル', url: 'https://secure.sakura.ad.jp/rs/cp/' },
        { label: 'microCMS', url: 'https://app.microcms.io/' },
        { label: 'LINE Official Account Manager', url: 'https://manager.line.biz/' },
        { label: 'LINE Developers', url: 'https://developers.line.biz/console/' },
        ...(kintoneDomain
          ? [{ label: 'kintone', url: `https://${kintoneDomain}/k/` }]
          : []),
      ],
    },
    {
      title: 'GitHub',
      links: [
        { label: 'リポジトリ', url: REPO_URL },
        { label: 'Actions', url: `${REPO_URL}/actions` },
        { label: 'Pull requests', url: `${REPO_URL}/pulls` },
        { label: 'Dependabot alerts', url: `${REPO_URL}/security/dependabot` },
        { label: 'Settings', url: `${REPO_URL}/settings` },
      ],
    },
  ];
}
