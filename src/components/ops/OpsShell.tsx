'use client';

import { ReactNode, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import MemberAuthWrapper from '@/components/member/MemberAuthWrapper';
import { Squares2X2Icon, UserCircleIcon } from '@heroicons/react/24/outline';
import { MemberIdentityCard } from '@/components/member/MemberMenu';
import LoggedOutNotice from '@/components/member/LoggedOutNotice';
import UserLabel from '@/components/member/UserLabel';
import {
  AUTH_CHANGE_EVENT,
  getRefreshToken,
  getToken,
  getTokenUserName,
  logout,
} from '@/shared/utils/auth';
import {
  OpsIcon,
  OpsMenuItem,
  currentOperations,
  currentRoleLabels,
  findMenuForPath,
  menuForOperations,
} from './opsMenu';

/**
 * 組合運用ページ（/ops/）の外枠（OPS-PORTAL.md 3-2）。
 * ホームページのヘッダー・フッター・チャット欄は出さず、上のバー（ページ名・ログイン中の人・ログアウト）と
 * メニュー（ダッシュボードと、使える仕事のページ）を出す。メニューは、パソコンでは左、スマホでは画面の下に置く
 */
export default function OpsShell({ children }: { children: ReactNode }) {
  return (
    <MemberAuthWrapper>
      <OpsFrame>{children}</OpsFrame>
    </MemberAuthWrapper>
  );
}

function OpsFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // JWT を読むのは画面に出てから（サーバーで書き出すときには localStorage がない）
  const [menu, setMenu] = useState<OpsMenuItem[] | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [role, setRole] = useState('');
  // スマホでアカウントの欄を開いたときのパス。ページを移ったら（パスが変わったら）閉じたことになる
  const [accountOpenedAt, setAccountOpenedAt] = useState<string | null>(null);
  const accountOpen = accountOpenedAt === pathname;
  const [loggedOut, setLoggedOut] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    const refresh = () => {
      // 別のウィンドウ（組合員専用ページなど）でログアウトしたら、トークンがどちらも消える。画面を消して案内を出す
      if (!getToken() && !getRefreshToken()) {
        setLoggedOut(true);
        return;
      }
      setMenu(menuForOperations(currentOperations()));
      setUserName(getTokenUserName());
      setRole(currentRoleLabels().join('・'));
    };
    refresh();
    window.addEventListener(AUTH_CHANGE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  if (loggedOut) {
    return <LoggedOutNotice />;
  }

  if (menu === null) return null;

  const page = findMenuForPath(pathname);
  const isDashboard = pathname.replace(/\/+$/, '') === '/ops';
  const canSeePage =
    page === undefined || menu.some((item) => item.href === page.href);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await logout();
  };
  const logoutLabel = isLoggingOut ? 'ログアウト中...' : 'ログアウト';

  return (
    <div
      data-ops-theme={page?.theme}
      className="min-h-screen bg-slate-100 flex flex-col"
    >
      <header className="relative bg-slate-900 text-white">
        <div className="flex items-center gap-3 px-4 h-14">
          {/* ホームページのヘッダーと同じアイコンと団地名。押すと運用ダッシュボードに戻る */}
          <Link href="/ops" className="flex items-center gap-2 shrink-0">
            <span className="w-7 h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center overflow-hidden bg-white">
              <Image
                src={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/icon-miyosino.png`}
                alt=""
                width={32}
                height={32}
                className="w-full h-full object-contain"
                unoptimized
              />
            </span>
            <span className="flex flex-col sm:flex-row sm:items-baseline sm:gap-3 leading-tight">
              <span className="font-bold text-base sm:text-lg lg:text-xl tracking-wide whitespace-nowrap">
                かわつる三芳野団地
              </span>
              <span className="text-xs sm:text-sm text-slate-300 whitespace-nowrap">
                組合運用ページ
              </span>
            </span>
          </Link>
          <div className="ml-auto hidden md:flex items-center gap-3 min-w-0">
            {userName && <UserLabel name={userName} />}
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="shrink-0 bg-slate-700 hover:bg-slate-600 disabled:opacity-60 text-white text-sm px-3 py-2 rounded-lg"
            >
              {logoutLabel}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setAccountOpenedAt(accountOpen ? null : pathname)}
            aria-expanded={accountOpen}
            aria-controls="ops-account"
            className="md:hidden ml-auto -mr-2 p-2 rounded-lg hover:bg-slate-800"
          >
            <span className="sr-only">アカウントとログアウト</span>
            <UserCircleIcon className="w-8 h-8" aria-hidden="true" />
          </button>
        </div>
        {accountOpen && (
          <div
            id="ops-account"
            className="md:hidden absolute z-30 inset-x-0 top-14 flex flex-col gap-3 bg-white border-b border-slate-300 shadow-lg p-4 text-gray-900"
          >
            {userName && <MemberIdentityCard name={userName} role={role} />}
            <MemberPageLink className="flex items-center min-h-12 px-1 text-base text-slate-700 underline" />
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="min-h-12 rounded-xl bg-slate-700 hover:bg-slate-900 disabled:opacity-60 text-white text-lg font-bold"
            >
              {logoutLabel}
            </button>
          </div>
        )}
      </header>

      <div className="flex flex-1 min-h-0">
        <nav
          aria-label="組合運用ページのメニュー"
          className="hidden md:block w-60 shrink-0 bg-white border-r border-slate-200"
        >
          <ul className="py-3">
            <MenuLink href="/ops" current={isDashboard} icon={Squares2X2Icon}>
              ダッシュボード
            </MenuLink>
            {menu.map((item) => (
              <MenuLink
                key={item.href}
                href={item.href}
                current={page?.href === item.href}
                icon={item.icon}
                theme={item.theme}
              >
                {item.label}
              </MenuLink>
            ))}
          </ul>
          <div className="border-t border-slate-200 py-3">
            <MemberPageLink className="block px-5 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900" />
          </div>
        </nav>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-5 pb-24 md:py-6">
          {menu.length === 0 ? (
            <NoRoleNotice />
          ) : canSeePage ? (
            children
          ) : (
            <Notice>
              このページは、今のアカウントの役割では使えません。
              左のメニューから、ほかのページを開いてください。
            </Notice>
          )}
        </main>
      </div>

      {menu.length > 0 && (
        <nav
          aria-label="組合運用ページの下のメニュー"
          className="md:hidden fixed z-20 inset-x-0 bottom-0 bg-white border-t border-slate-300 pb-[env(safe-area-inset-bottom)]"
        >
          <ul className="flex">
            <TabLink href="/ops" current={isDashboard} icon={Squares2X2Icon}>
              ホーム
            </TabLink>
            {menu.map((item) => (
              <TabLink
                key={item.href}
                href={item.href}
                current={page?.href === item.href}
                icon={item.icon}
                theme={item.theme}
                label={item.label}
              >
                {item.shortLabel}
              </TabLink>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

function MemberPageLink({ className }: { className: string }) {
  return (
    <a
      href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/member/`}
      target="_blank"
      rel="noopener"
      className={className}
    >
      組合員専用ページを開く ↗
    </a>
  );
}

interface MenuLinkProps {
  href: string;
  current: boolean;
  icon: OpsIcon;
  theme?: OpsMenuItem['theme'];
  children: ReactNode;
}

function MenuLink({
  href,
  current,
  icon: Icon,
  theme,
  children,
}: MenuLinkProps) {
  return (
    <li data-ops-theme={theme ?? 'system'}>
      <Link
        href={href}
        aria-current={current ? 'page' : undefined}
        className={`flex items-center gap-3 px-5 py-2.5 ${
          current
            ? 'bg-ops-soft font-bold text-ops-strong'
            : 'text-slate-700 hover:bg-slate-50'
        }`}
      >
        <Icon className="w-6 h-6 shrink-0 text-ops" aria-hidden="true" />
        {children}
      </Link>
    </li>
  );
}

/** スマホの下のメニューの 1 つ。短い名前を出し、読み上げには元の名前（label）を使う */
function TabLink({
  href,
  current,
  icon: Icon,
  theme,
  label,
  children,
}: MenuLinkProps & { label?: string }) {
  return (
    <li data-ops-theme={theme ?? 'system'} className="flex-1">
      <Link
        href={href}
        aria-label={label}
        aria-current={current ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 h-16 text-sm ${
          current ? 'font-bold text-ops bg-ops-soft' : 'text-slate-600'
        }`}
      >
        <Icon className="w-6 h-6" aria-hidden="true" />
        {children}
      </Link>
    </li>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 text-gray-800">
      {children}
    </div>
  );
}

function NoRoleNotice() {
  return (
    <Notice>
      <p className="mb-4">
        この画面は、組合の役員・委員・事務員の方のためのページです。今のアカウントには、組合運用ページの役割がありません。
      </p>
      <a
        href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/member/`}
        className="text-blue-700 underline"
      >
        組合員専用ページへ
      </a>
    </Notice>
  );
}
