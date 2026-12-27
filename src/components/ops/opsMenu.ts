import {
  OperationId,
  OpsRoleFlags,
  allowedOperations,
} from '@/shared/permissions/opsOperations';
import { isKohoMember, isOfficeClerk, isOpsAdmin } from '@/shared/utils/auth';

/**
 * 組合運用ページ（/ops/）の左のメニュー（OPS-PORTAL.md 2-4）。役割ではなく、仕事で分ける。
 * どれか 1 つでも使える操作があるメニューだけを出す。だれが何を使えるかは shared/permissions/opsOperations.ts。
 * 画面の出し分けだけに使う。データを返すかどうかは、各 Worker が JWT の署名と役割を確かめて決める
 */
export interface OpsMenuItem {
  label: string;
  /** ページのパス（basePath なし、末尾の「/」なし） */
  href: string;
  /** このメニューから開く、別のパスのページ */
  subPaths?: readonly string[];
  /** このページで使う操作 */
  operations: readonly OperationId[];
  /** メニューの印の色（Tailwind のクラス） */
  accent: string;
}

export const OPS_MENU: readonly OpsMenuItem[] = [
  {
    label: '組合員への発信',
    href: '/ops/publish',
    subPaths: ['/ops/notice'],
    operations: [
      'announcements',
      'events',
      'circulars',
      'minutes',
      'greenwellness',
      'applications',
    ],
    accent: 'bg-emerald-700',
  },
  {
    label: '台帳の管理',
    href: '/ops/office',
    operations: ['ledger'],
    accent: 'bg-blue-700',
  },
  {
    label: 'ホームページの編集',
    href: '/ops/koho',
    operations: ['siteContent', 'siteRequests'],
    accent: 'bg-purple-700',
  },
  {
    label: 'システム管理',
    href: '/ops/it',
    operations: ['system'],
    accent: 'bg-slate-700',
  },
];

/** 使える操作から、出すメニューを決める */
export function menuForOperations(
  operations: readonly OperationId[]
): OpsMenuItem[] {
  return OPS_MENU.filter((item) =>
    item.operations.some((id) => operations.includes(id))
  );
}

/** パス（usePathname の値。basePath なし）が、どのメニューのページか。ダッシュボードや知らないパスは undefined */
export function findMenuForPath(pathname: string): OpsMenuItem | undefined {
  const path = pathname.replace(/\/+$/, '');
  return OPS_MENU.find((item) =>
    [item.href, ...(item.subPaths ?? [])].some(
      (href) => path === href || path.startsWith(`${href}/`)
    )
  );
}

/** ログイン中の人の役割の印（画面の側だけで JWT を読む。署名は確かめない） */
function currentFlags(): Required<OpsRoleFlags> {
  return {
    clerk: isOfficeClerk(),
    koho: isKohoMember(),
    admin: isOpsAdmin(),
  };
}

/** ログイン中の人が使える操作 */
export function currentOperations(): OperationId[] {
  return allowedOperations(currentFlags());
}

/** 役割の名前（ログイン中の表示に使う） */
export function roleLabels(flags: OpsRoleFlags): string[] {
  return [
    ...(flags.clerk ? ['事務員'] : []),
    ...(flags.koho ? ['広報委員'] : []),
    ...(flags.admin ? ['システム管理'] : []),
  ];
}

/** ログイン中の人の役割の名前 */
export function currentRoleLabels(): string[] {
  return roleLabels(currentFlags());
}
