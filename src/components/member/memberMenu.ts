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
import { type MenuItem, findMenuItem } from '@/components/layout/menuItem';

/** 組合員専用ページのメニュー。パソコンでは上、スマホ・タブレットでは画面の下に出す */
export const MEMBER_MENU: readonly MenuItem[] = [
  { label: 'ホーム', tabLabel: 'ホーム', href: '/member', icon: HomeIcon },
  {
    label: 'お知らせ',
    tabLabel: 'お知らせ',
    href: '/member/announcements',
    icon: MegaphoneIcon,
  },
  {
    label: '予定',
    tabLabel: '予定',
    // 自分の駐車場の予約などと見分けられるように、見出しには「団地の」を付ける
    pageTitle: '団地の予定',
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

export function findMemberMenu(pathname: string): MenuItem | undefined {
  return findMenuItem(MEMBER_MENU, pathname);
}
