import type { ComponentType } from 'react';
import {
  BanknotesIcon,
  BookOpenIcon,
  Cog6ToothIcon,
  MegaphoneIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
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
/** アイコンの部品（heroicons と、同じ形の自作のもの） */
export type OpsIcon = ComponentType<{
  className?: string;
  'aria-hidden'?: 'true';
}>;

export interface OpsMenuItem {
  label: string;
  /** スマホの下のメニューに出す短い名前 */
  shortLabel: string;
  /** ページのパス（basePath なし、末尾の「/」なし） */
  href: string;
  /** このメニューから開く、別のパスのページ */
  subPaths?: readonly string[];
  /** このページで使う操作 */
  operations: readonly OperationId[];
  icon: OpsIcon;
  /** 仕事の色（globals.css の data-ops-theme） */
  theme: 'publish' | 'ledger' | 'site' | 'system';
}

export const OPS_MENU: readonly OpsMenuItem[] = [
  {
    label: '組合員への発信',
    shortLabel: '発信',
    href: '/ops/publish',
    subPaths: ['/ops/notice', '/ops/events', '/ops/circulars', '/ops/minutes'],
    operations: [
      'announcements',
      'events',
      'circulars',
      'minutes',
      'greenwellness',
      'applications',
    ],
    icon: MegaphoneIcon,
    theme: 'publish',
  },
  {
    label: '台帳の管理',
    shortLabel: '台帳',
    href: '/ops/office',
    operations: ['ledger'],
    icon: BookOpenIcon,
    theme: 'ledger',
  },
  {
    label: '引落の状況',
    shortLabel: '引落',
    href: '/ops/dues',
    operations: ['dues'],
    icon: BanknotesIcon,
    theme: 'ledger',
  },
  {
    label: 'ホームページの編集',
    shortLabel: '編集',
    href: '/ops/koho',
    operations: ['siteContent', 'siteRequests'],
    icon: PencilSquareIcon,
    theme: 'site',
  },
  {
    label: 'システム管理',
    shortLabel: '管理',
    href: '/ops/it',
    operations: ['system'],
    icon: Cog6ToothIcon,
    theme: 'system',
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
