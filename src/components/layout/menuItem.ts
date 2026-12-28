import type { ComponentType } from 'react';

export type MenuIcon = ComponentType<{
  className?: string;
  'aria-hidden'?: 'true';
}>;

export interface MenuItem {
  label: string;
  /** スマホの下のメニューに出す短い名前。なければ「メニュー」の中に入れる */
  tabLabel?: string;
  /** ページの見出し。メニューの名前（label）と同じなら書かない */
  pageTitle?: string;
  /** ページのパス（basePath なし、末尾の「/」なし） */
  href: string;
  icon: MenuIcon;
}

/** パス（usePathname の値。末尾の「/」はあってもなくてもよい）が、どのメニューのページか */
export function findMenuItem(
  items: readonly MenuItem[],
  pathname: string
): MenuItem | undefined {
  return items.find(({ href }) => pathname === href || pathname === `${href}/`);
}
