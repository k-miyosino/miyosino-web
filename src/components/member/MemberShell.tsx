'use client';

import { ReactNode, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowTopRightOnSquareIcon,
  Bars3Icon,
  ChevronRightIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';
import { currentRoleLabels } from '@/components/ops/opsMenu';
import {
  AUTH_CHANGE_EVENT,
  getRefreshToken,
  getToken,
  getTokenUserName,
  logout,
} from '@/shared/utils/auth';
import ChatWidgetGate from './ChatWidgetGate';
import LoggedOutNotice from './LoggedOutNotice';
import MemberAuthWrapper from './MemberAuthWrapper';
import MemberSessionGate from './MemberSessionGate';
import UserLabel from './UserLabel';
import { MEMBER_MENU, MemberIcon, findMemberMenu } from './memberMenu';

/**
 * 組合員専用ページ（/member/）の外枠。すべてのページに、青いバー（団地名・ログイン中の人・ログアウト）とメニューを出す。
 * 高齢の利用者が多いので、組合運用ページのバーより文字とボタンを大きくしている（ボタンは高さ 48px）。
 * バーはスクロールしても上に残る。メニューは、パソコンではバーの下（同じく残る）、スマホ・タブレットでは画面の下に置く
 */
export default function MemberShell({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <MemberAuthWrapper>
      <MemberFrame>{children}</MemberFrame>
    </MemberAuthWrapper>
  );
}

/** スマホで開いている欄。ページを移ったら閉じたことにするため、開いたときのパスも持つ */
interface OpenPanel {
  name: 'account' | 'menu';
  path: string;
}

function MemberFrame({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const [userName, setUserName] = useState(getTokenUserName);
  // 役割の名前。1 つでもあれば、組合運用ページへのボタンを出す（表示だけ。データを返すかどうかは各 Worker が確かめる）
  const [roles, setRoles] = useState(currentRoleLabels);
  const [loggedOut, setLoggedOut] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [panel, setPanel] = useState<OpenPanel | null>(null);
  const openPanel = panel?.path === pathname ? panel.name : null;

  useEffect(() => {
    const refresh = () => {
      // 別のウィンドウ（組合運用ページなど）でログアウトしたら、画面を消して案内を出す
      if (!getToken() && !getRefreshToken()) {
        setLoggedOut(true);
        return;
      }
      setUserName(getTokenUserName());
      setRoles(currentRoleLabels());
    };
    window.addEventListener(AUTH_CHANGE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const togglePanel = (name: OpenPanel['name']) =>
    setPanel(openPanel === name ? null : { name, path: pathname });
  const handleLogout = async () => {
    setIsLoggingOut(true);
    await logout();
  };

  if (isLoggingOut) {
    return (
      <p className="min-h-screen bg-slate-100 flex items-center justify-center text-lg text-gray-700">
        ログアウトしています...
      </p>
    );
  }
  if (loggedOut) return <LoggedOutNotice />;

  const current = findMemberMenu(pathname);

  return (
    // --chat-bottom: チャットのボタンを、下のメニューに重ならない高さに上げる（ChatWidget）
    <div className="min-h-screen bg-slate-100 text-gray-900 flex flex-col max-lg:[--chat-bottom:calc(5.5rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-40 bg-blue-800 text-white">
        <div className="max-w-7xl mx-auto flex items-center gap-3 h-16 px-4 sm:px-6 lg:px-8">
          <Link href="/member" className="flex items-center gap-2 shrink-0">
            <span className="w-10 h-10 shrink-0 rounded-lg overflow-hidden bg-white">
              <Image
                src={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/icon-miyosino.png`}
                alt=""
                width={40}
                height={40}
                className="w-full h-full object-contain"
                unoptimized
              />
            </span>
            <span className="flex flex-col xl:flex-row xl:items-baseline xl:gap-3 leading-tight">
              <span className="font-bold text-lg sm:text-xl xl:text-2xl tracking-wide whitespace-nowrap">
                かわつる三芳野団地
              </span>
              <span className="text-base text-blue-100 whitespace-nowrap">
                組合員専用ページ
              </span>
            </span>
          </Link>
          <div className="ml-auto hidden lg:flex items-center gap-3 min-w-0">
            {userName && <UserLabel name={userName} textSize="text-base" />}
            {roles.length > 0 && (
              <OpsPageLink className="flex shrink-0 items-center gap-1 h-12 rounded-lg bg-white hover:bg-blue-50 text-blue-900 text-base font-bold px-3" />
            )}
            <Link
              href="/"
              className="flex shrink-0 items-center h-12 rounded-lg border border-blue-300 hover:bg-blue-700 text-base px-3"
            >
              ホームページへ
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="shrink-0 h-12 rounded-lg border border-blue-300 hover:bg-blue-700 text-base px-3"
            >
              ログアウト
            </button>
          </div>
          <button
            type="button"
            onClick={() => togglePanel('account')}
            aria-expanded={openPanel === 'account'}
            aria-controls="member-account"
            className="lg:hidden ml-auto -mr-2 p-1 rounded-lg hover:bg-blue-700"
          >
            <span className="sr-only">アカウントとログアウト</span>
            <UserCircleIcon className="w-10 h-10" aria-hidden="true" />
          </button>
        </div>
        {openPanel === 'account' && (
          <div
            id="member-account"
            className="lg:hidden absolute inset-x-0 top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto flex flex-col gap-3 bg-blue-800 border-t border-blue-600 shadow-lg p-4"
          >
            {userName && <UserLabel name={userName} textSize="text-lg" />}
            {roles.length > 0 && (
              <OpsPageLink className="flex items-center justify-center gap-2 min-h-12 rounded-xl bg-white text-blue-900 text-lg font-bold" />
            )}
            <Link
              href="/"
              className="flex items-center justify-center min-h-12 rounded-xl border border-blue-300 text-lg"
            >
              ホームページへ
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-12 rounded-xl border border-blue-300 text-lg"
            >
              ログアウト
            </button>
          </div>
        )}
      </header>

      <nav
        aria-label="組合員専用ページのメニュー"
        className="hidden lg:block sticky top-16 z-30 bg-white border-b border-slate-300 shadow-sm"
      >
        <ul className="max-w-7xl mx-auto flex px-5">
          {MEMBER_MENU.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={current?.href === href ? 'page' : undefined}
                className={`flex items-center gap-1.5 h-14 px-3 border-b-4 text-lg whitespace-nowrap ${
                  current?.href === href
                    ? 'border-blue-700 text-blue-800 font-bold'
                    : 'border-transparent text-slate-700 hover:text-blue-800 hover:bg-blue-50'
                }`}
              >
                <Icon
                  className="hidden xl:block w-6 h-6 shrink-0"
                  aria-hidden="true"
                />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <main className="flex-1">
        <MemberSessionGate key={pathname}>{children}</MemberSessionGate>
      </main>
      <MemberFooter />
      <BottomMenu
        currentHref={current?.href}
        menuOpen={openPanel === 'menu'}
        onToggleMenu={() => togglePanel('menu')}
      />
      <ChatWidgetGate />
    </div>
  );
}

/** 役員・委員・事務員の仕事は別の画面（組合運用ページ）で、新しいウィンドウに開く（OPS-PORTAL.md 3-4） */
function OpsPageLink({ className }: Readonly<{ className: string }>) {
  return (
    <a
      href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/ops/`}
      target="_blank"
      rel="noopener"
      className={className}
    >
      組合運用ページ
      <ArrowTopRightOnSquareIcon className="w-4 h-4" aria-hidden="true" />
      <span className="sr-only">（新しいウィンドウで開く）</span>
    </a>
  );
}

function MemberFooter() {
  return (
    <footer className="border-t border-slate-300 pb-36 lg:pb-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 text-sm text-gray-600 flex flex-col gap-2">
        <p>
          組合員専用のページです。個人情報の取り扱いには十分ご注意ください。ご不明な点は、管理組合事務所までお問い合わせください。
        </p>
        <p className="flex gap-5">
          <Link href="/contact" className="underline py-2">
            お問い合わせ
          </Link>
          <Link href="/privacy" className="underline py-2">
            プライバシーポリシー
          </Link>
        </p>
      </div>
    </footer>
  );
}

const TAB_ITEMS = MEMBER_MENU.filter((item) => item.tabLabel);
const MORE_ITEMS = MEMBER_MENU.filter((item) => !item.tabLabel);

function tabClass(current: boolean): string {
  return `flex w-full flex-col items-center justify-center gap-0.5 h-18 text-base max-[359px]:text-sm whitespace-nowrap ${
    current ? 'font-bold text-blue-800 bg-blue-100' : 'text-slate-600'
  }`;
}

function TabContent({
  icon: Icon,
  children,
}: Readonly<{ icon: MemberIcon; children: ReactNode }>) {
  return (
    <>
      <Icon className="w-7 h-7" aria-hidden="true" />
      {children}
    </>
  );
}

/** スマホ・タブレットの下のメニュー。よく使うページを並べ、残りは「メニュー」を押すと出す */
function BottomMenu({
  currentHref,
  menuOpen,
  onToggleMenu,
}: Readonly<{
  currentHref: string | undefined;
  menuOpen: boolean;
  onToggleMenu: () => void;
}>) {
  const inMore = MORE_ITEMS.some((item) => item.href === currentHref);
  return (
    <nav
      aria-label="組合員専用ページの下のメニュー"
      className="lg:hidden fixed z-40 inset-x-0 bottom-0 bg-white border-t border-slate-300 pb-[env(safe-area-inset-bottom)]"
    >
      {menuOpen && (
        <ul
          id="member-more"
          className="absolute inset-x-0 bottom-full bg-white border-t border-slate-300 shadow-[0_-8px_16px_rgba(0,0,0,0.12)] divide-y divide-slate-200"
        >
          {MORE_ITEMS.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={currentHref === href ? 'page' : undefined}
                className={`flex items-center gap-3 min-h-14 px-5 text-lg ${
                  currentHref === href ? 'font-bold text-blue-800' : ''
                }`}
              >
                <Icon
                  className="w-6 h-6 shrink-0 text-blue-700"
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
      <ul className="flex">
        {TAB_ITEMS.map(({ href, label, tabLabel, icon }) => (
          <li key={href} className="flex-1">
            <Link
              href={href}
              aria-label={label}
              aria-current={currentHref === href ? 'page' : undefined}
              className={tabClass(currentHref === href && !menuOpen)}
            >
              <TabContent icon={icon}>{tabLabel}</TabContent>
            </Link>
          </li>
        ))}
        <li className="flex-1">
          <button
            type="button"
            onClick={onToggleMenu}
            aria-expanded={menuOpen}
            aria-controls="member-more"
            className={tabClass(menuOpen || inMore)}
          >
            <TabContent icon={Bars3Icon}>メニュー</TabContent>
          </button>
        </li>
      </ul>
    </nav>
  );
}
