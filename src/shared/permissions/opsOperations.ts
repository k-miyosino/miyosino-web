/**
 * 組合運用ページの「操作」と、それを使える役割の対応表（OPS-PORTAL.md 2-4）。
 *
 * だれが何をできるかは、ここだけで決める。画面（ダッシュボードに出すか）と Worker（API が答えるか）の
 * 両方が、この表で判定する。画面から変えられるようにはしない（変更の履歴を残し、公開の前に確かめるため）。
 *
 * このファイルは Worker（workers/api/koho.ts）からも読み込むので、ほかのファイルを読み込まないこと。
 * 広報の依頼（koho-edit.yml）が直してよい範囲（src/shared/constants/）には置かないこと。
 *
 * ledger・dues・system は画面の出し分けだけに使う。データは office・ops の Worker が、今までどおり自分で判定する
 */

/** 役割。JWT の印の名前と同じ（clerk: 事務員、koho: 広報委員、admin: システム管理） */
export type OpsRoleFlag = 'clerk' | 'koho' | 'admin';

/** JWT の中の役割の印（JWT の中身をそのまま渡せる） */
export type OpsRoleFlags = Partial<Record<OpsRoleFlag, boolean>>;

export const OPERATION_ROLES = {
  /** お知らせを出す（kintone への登録、LINE での発信・送り直し・テスト送信、出したものの一覧） */
  announcements: ['clerk', 'koho'],
  /** 予定のカレンダー（登録・直す・消す） */
  events: ['clerk', 'koho'],
  /** 専用の画面で登録し、直す・消すのは kintone を開いてする（kintone のアプリのアクセス権も要る） */
  circulars: ['clerk', 'koho'],
  minutes: ['clerk', 'koho'],
  /** kintone を開いて登録・編集する（kintone のアプリのアクセス権も要る） */
  greenwellness: ['clerk', 'koho'],
  applications: ['clerk', 'koho'],
  /** 公開ページの中身（microCMS・団地の歴史・周辺施設）を直す */
  siteContent: ['koho'],
  /** ページの文章の直しを言葉で頼む */
  siteRequests: ['koho'],
  /** 台帳の管理（住戸・名義変更・駐車場の契約と予約） */
  ledger: ['clerk'],
  /** 引落の状況（請求・入金と未入金の住戸。見るだけ）。滞納の情報なので、広げるときは OPS-PORTAL.md 2-2 を見る */
  dues: ['clerk'],
  /** システム管理（ホームページの運用など） */
  system: ['admin'],
  /** ダッシュボードの「発信の状況」（組合員専用ページに出ているもの。組合員ならだれでも読める API を使う） */
  publishStatus: ['clerk', 'koho', 'admin'],
  /** 「組合員への発信」の自動登録の結果と、ダッシュボードの「確かめてほしいこと」（kintone のアプリ 152 を見られる役割と合わせる） */
  importLog: ['clerk', 'admin'],
  /** ダッシュボードの「アクセス解析」（Looker Studio の共有が特定のユーザーなので、システム管理だけ） */
  analytics: ['admin'],
} as const satisfies Record<string, readonly OpsRoleFlag[]>;

export type OperationId = keyof typeof OPERATION_ROLES;

/** この役割で、その操作を使えるか。印が true のときだけ通す */
export function canOperate(
  flags: OpsRoleFlags,
  operation: OperationId
): boolean {
  const roles: readonly OpsRoleFlag[] = OPERATION_ROLES[operation];
  return roles.some((role) => flags[role] === true);
}

/** この役割で使える操作（表の順） */
export function allowedOperations(flags: OpsRoleFlags): OperationId[] {
  return (Object.keys(OPERATION_ROLES) as OperationId[]).filter((id) =>
    canOperate(flags, id)
  );
}
