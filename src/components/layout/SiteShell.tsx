'use client';

import { ReactNode, useState } from 'react';
import { usePathname } from 'next/navigation';
import BottomMenu from './BottomMenu';
import Footer from './Footer';
import Header from './Header';
import { findMenuItem } from './menuItem';
import { CONTACT_LINK, MEMBER_LINK, SITE_MENU } from './siteMenu';

const TAB_ITEMS = [...SITE_MENU.filter((item) => item.tabLabel), MEMBER_LINK];
const MORE_ITEMS = [
  ...SITE_MENU.filter((item) => !item.tabLabel),
  CONTACT_LINK,
];

/** 公開ページの外枠。ヘッダー・フッターと、スマホ・タブレットの下のメニューを出す */
export default function SiteShell({
  children,
}: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  // 「メニュー」を開いたときのパス。ページを移ったら閉じたことにする
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const menuOpen = openedAt === pathname;

  return (
    // --chat-bottom: チャットのボタンを、下のメニューに重ならない高さに上げる（ChatWidget）
    <div className="max-lg:[--chat-bottom:calc(5.5rem+env(safe-area-inset-bottom))]">
      <Header />
      {children}
      <Footer />
      <BottomMenu
        label="下のメニュー"
        color="green"
        tabs={TAB_ITEMS}
        more={MORE_ITEMS}
        memberHref={MEMBER_LINK.href}
        currentHref={
          findMenuItem([...TAB_ITEMS, ...MORE_ITEMS], pathname)?.href
        }
        menuOpen={menuOpen}
        onToggleMenu={() => setOpenedAt(menuOpen ? null : pathname)}
      />
    </div>
  );
}
