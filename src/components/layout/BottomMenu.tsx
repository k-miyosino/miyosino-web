import type { ReactNode } from 'react';
import Link from 'next/link';
import { Bars3Icon, ChevronRightIcon } from '@heroicons/react/24/outline';
import type { MenuIcon, MenuItem } from './menuItem';

/** 今いるページの色。公開ページは緑、組合員専用ページは青 */
const COLORS = {
  green: {
    tab: 'text-green-800 bg-green-100',
    text: 'text-green-800',
    icon: 'text-green-700',
  },
  blue: {
    tab: 'text-blue-800 bg-blue-100',
    text: 'text-blue-800',
    icon: 'text-blue-700',
  },
};

interface BottomMenuProps {
  /** 読み上げ用の名前 */
  label: string;
  color: keyof typeof COLORS;
  /** 下に並べるページ（tabLabel のあるもの） */
  tabs: readonly MenuItem[];
  /** 「メニュー」の中に入れるページ */
  more: readonly MenuItem[];
  /** いつも青で目立たせるページ（公開ページの「組合員専用」） */
  memberHref?: string;
  currentHref: string | undefined;
  menuOpen: boolean;
  onToggleMenu: () => void;
}

/**
 * スマホ・タブレットの下のメニュー。よく使うページを並べ、残りは「メニュー」を押すと出す。
 * 公開ページ（SiteShell）と組合員専用ページ（MemberShell）で使う。
 * 置く側は、チャットのボタンが重ならないように --chat-bottom を決め、ページの下に余白を空ける
 */
export default function BottomMenu({
  label: menuLabel,
  color,
  tabs,
  more,
  memberHref,
  currentHref,
  menuOpen,
  onToggleMenu,
}: Readonly<BottomMenuProps>) {
  const colors = COLORS[color];
  const inMore = more.some((item) => item.href === currentHref);
  const tabClass = (current: boolean, idle = 'text-slate-600') =>
    `flex w-full flex-col items-center justify-center gap-0.5 h-18 text-base max-[359px]:text-sm whitespace-nowrap ${
      current ? `font-bold ${colors.tab}` : idle
    }`;

  return (
    <nav
      aria-label={menuLabel}
      className="lg:hidden fixed z-40 inset-x-0 bottom-0 bg-white border-t border-slate-300 pb-[env(safe-area-inset-bottom)]"
    >
      {menuOpen && (
        <ul
          id="bottom-menu-more"
          className="absolute inset-x-0 bottom-full bg-white border-t border-slate-300 shadow-[0_-8px_16px_rgba(0,0,0,0.12)] divide-y divide-slate-200"
        >
          {more.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={currentHref === href ? 'page' : undefined}
                className={`flex items-center gap-3 min-h-14 px-5 text-lg ${
                  currentHref === href
                    ? `font-bold ${colors.text}`
                    : 'text-gray-900'
                }`}
              >
                <Icon
                  className={`w-6 h-6 shrink-0 ${colors.icon}`}
                  aria-hidden="true"
                />
                <span className="flex-1">{label}</span>
                <ChevronRightIcon
                  className="w-5 h-5 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {/* 幅は文字の長さに合わせて分ける（「組合員専用」が、せまいスマホでも切れないように） */}
      <ul className="flex">
        {tabs.map(({ href, label, tabLabel, icon }) => (
          <li key={href} className="flex-auto">
            <Link
              href={href}
              aria-label={label}
              aria-current={currentHref === href ? 'page' : undefined}
              className={tabClass(
                currentHref === href && !menuOpen,
                href === memberHref ? 'font-bold text-blue-700' : undefined
              )}
            >
              <TabContent icon={icon}>{tabLabel}</TabContent>
            </Link>
          </li>
        ))}
        <li className="flex-auto">
          <button
            type="button"
            onClick={onToggleMenu}
            aria-expanded={menuOpen}
            aria-controls="bottom-menu-more"
            className={tabClass(menuOpen || inMore)}
          >
            <TabContent icon={Bars3Icon}>メニュー</TabContent>
          </button>
        </li>
      </ul>
    </nav>
  );
}

function TabContent({
  icon: Icon,
  children,
}: Readonly<{ icon: MenuIcon; children: ReactNode }>) {
  return (
    <>
      <Icon className="w-7 h-7" aria-hidden="true" />
      {children}
    </>
  );
}
