import {
  BuildingStorefrontIcon,
  EnvelopeIcon,
  HomeIcon,
  LockClosedIcon,
  MapPinIcon,
  SparklesIcon,
  UserGroupIcon,
  BuildingLibraryIcon,
} from '@heroicons/react/24/outline';
import type { MenuItem } from './menuItem';

/** 公開ページのメニュー。ヘッダーと、スマホの下のメニューに出す */
export const SITE_MENU: readonly MenuItem[] = [
  { href: '/', label: 'ホーム', tabLabel: 'ホーム', icon: HomeIcon },
  { href: '/features', label: '特徴', tabLabel: '特徴', icon: SparklesIcon },
  { href: '/community', label: 'コミュニティ', icon: UserGroupIcon },
  {
    href: '/facilities',
    label: '共有施設・サービス',
    icon: BuildingLibraryIcon,
  },
  { href: '/surrounding', label: '周辺施設', icon: BuildingStorefrontIcon },
  {
    href: '/access',
    label: 'アクセス',
    tabLabel: 'アクセス',
    icon: MapPinIcon,
  },
];

export const MEMBER_LINK: MenuItem = {
  href: '/member',
  label: '組合員専用',
  tabLabel: '組合員専用',
  icon: LockClosedIcon,
};

export const CONTACT_LINK: MenuItem = {
  href: '/contact',
  label: 'お問い合わせ',
  icon: EnvelopeIcon,
};
