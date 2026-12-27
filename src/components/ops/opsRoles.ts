import { isKohoMember, isOfficeClerk, isOpsAdmin } from '@/shared/utils/auth';
import {
  OperationId,
  OpsRoleFlags,
  allowedOperations,
} from '@/shared/permissions/opsOperations';

/**
 * 組合運用ページ（/ops/）の役割と、役割ごとのページ（OPS-PORTAL.md 2 章）。
 * 画面の出し分けだけに使う。データを返すかどうかは、各 Worker が JWT の署名と役割を確かめて決める
 */

export type OpsRoleId = 'clerk' | 'koho' | 'it';

export interface OpsRole {
  id: OpsRoleId;
  /** 役割の名前（メニュー・カードの見出し・ログイン中の表示） */
  label: string;
  /** ページのパス（basePath なし、末尾の「/」なし） */
  href: string;
  /** カードに出す、そのページでできること */
  description: string;
  /** メニューの印とカードの見出しの背景の色（Tailwind のクラス。役割ごとに見分けるため。白い文字が読める濃さにする） */
  accent: string;
}

export const OPS_ROLES: readonly OpsRole[] = [
  {
    id: 'clerk',
    label: '事務員',
    href: '/ops/office',
    description:
      '台帳（組合員・所有状況・駐車場の契約）を調べ、届を受け取ったら更新します。来客用・臨時駐車場の予約も受け付けます',
    accent: 'bg-blue-700',
  },
  {
    id: 'koho',
    label: '広報委員',
    href: '/ops/koho',
    description:
      'お知らせを出す・ホームページの文章の直しを頼む・kintone と microCMS を開きます',
    accent: 'bg-emerald-700',
  },
  {
    id: 'it',
    label: 'IT委員',
    href: '/ops/it',
    description:
      'ホームページの運用、kintone のユーザーの管理、組合費収納管理アプリの運用をまとめます',
    accent: 'bg-slate-700',
  },
];

/** JWT の印（clerk・koho・admin）から、持っている役割を並べる。IT委員はシステム管理グループ（admin）で判定する */
export function rolesFromFlags(flags: {
  clerk: boolean;
  koho: boolean;
  admin: boolean;
}): OpsRole[] {
  const has: Record<OpsRoleId, boolean> = {
    clerk: flags.clerk,
    koho: flags.koho,
    it: flags.admin,
  };
  return OPS_ROLES.filter((role) => has[role.id]);
}

function currentFlags(): Required<OpsRoleFlags> {
  return {
    clerk: isOfficeClerk(),
    koho: isKohoMember(),
    admin: isOpsAdmin(),
  };
}

/** ログイン中の人が持っている役割（画面の側だけで JWT を読む。署名は確かめない） */
export function currentOpsRoles(): OpsRole[] {
  return rolesFromFlags(currentFlags());
}

/** ログイン中の人が使える操作（対応表は shared/permissions/opsOperations.ts） */
export function currentOperations(): OperationId[] {
  return allowedOperations(currentFlags());
}

/** 専用のページがある操作。使える人のメニューとダッシュボードに出す */
export interface OpsOperationPage {
  id: OperationId;
  label: string;
  href: string;
  description: string;
}

export const OPS_OPERATION_PAGES: readonly OpsOperationPage[] = [
  {
    id: 'announcements',
    label: 'お知らせを出す',
    href: '/ops/notice',
    description:
      '組合員専用ページの「お知らせ」に出し、組合員の kintone に通知します',
  },
];

/** パスがどの操作のページか。操作のページでなければ undefined */
export function findOperationForPath(
  pathname: string
): OpsOperationPage | undefined {
  const path = pathname.replace(/\/+$/, '');
  return OPS_OPERATION_PAGES.find(
    (page) => path === page.href || path.startsWith(`${page.href}/`)
  );
}

/** パス（usePathname の値。basePath なし）が、どの役割のページか。ダッシュボード（/ops/）や知らないパスは undefined */
export function findRoleForPath(pathname: string): OpsRole | undefined {
  const path = pathname.replace(/\/+$/, '');
  return OPS_ROLES.find(
    (role) => path === role.href || path.startsWith(`${role.href}/`)
  );
}
