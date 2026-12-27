import type { ComponentType } from 'react';
import {
  BookOpenIcon,
  BuildingOffice2Icon,
  CalendarDaysIcon,
  DocumentDuplicateIcon,
  HomeIcon,
  MegaphoneIcon,
  PencilSquareIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';

export type MemberIcon = ComponentType<{
  className?: string;
  'aria-hidden'?: 'true';
}>;

export interface MemberMenuItem {
  label: string;
  /** スマホの下のメニューに出す短い名前。なければ「メニュー」の中に入れる */
  tabLabel?: string;
  /** ページのパス（basePath なし、末尾の「/」なし） */
  href: string;
  icon: MemberIcon;
}

/** 組合員専用ページのメニュー。パソコンでは上、スマホ・タブレットでは画面の下に出す */
export const MEMBER_MENU: readonly MemberMenuItem[] = [
  { label: 'ホーム', tabLabel: 'ホーム', href: '/member', icon: HomeIcon },
  {
    label: 'お知らせ',
    tabLabel: 'お知らせ',
    href: '/member/announcements',
    icon: MegaphoneIcon,
  },
  {
    label: 'イベント情報',
    tabLabel: 'イベント',
    href: '/member/events',
    icon: CalendarDaysIcon,
  },
  {
    label: '回覧板・配布資料',
    tabLabel: '資料',
    href: '/member/circulars',
    icon: DocumentDuplicateIcon,
  },
  { label: '会議情報', href: '/member/minutes', icon: UserGroupIcon },
  { label: '各種申請', href: '/member/applications', icon: PencilSquareIcon },
  { label: '団地運営', href: '/member/management', icon: BuildingOffice2Icon },
  {
    label: 'グリーンウェルネス',
    href: '/member/green-wellness',
    icon: BookOpenIcon,
  },
];

/** パス（usePathname の値。末尾の「/」はあってもなくてもよい）が、どのメニューのページか */
export function findMemberMenu(pathname: string): MemberMenuItem | undefined {
  return MEMBER_MENU.find(
    ({ href }) => pathname === href || pathname === `${href}/`
  );
}
