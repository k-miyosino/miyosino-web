'use client';

import { ReactNode, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import MemberAuthWrapper from '@/components/member/MemberAuthWrapper';
import { parseDisplayName } from '@/components/member/MemberMenu';
import {
  AUTH_CHANGE_EVENT,
  getRefreshToken,
  getToken,
  getTokenUserName,
  logout,
  redirectToLogin,
} from '@/shared/utils/auth';
import {
  OPS_OPERATION_PAGES,
  OpsRole,
  currentOperations,
  currentOpsRoles,
  findOperationForPath,
  findRoleForPath,
} from './opsRoles';
import { OperationId } from '@/shared/permissions/opsOperations';

/**
 * 組合運用ページ（/ops/）の外枠（OPS-PORTAL.md 3-2）。
 * ホームページのヘッダー・フッター・チャット欄は出さず、上のバー（ページ名・ログイン中の人・ログアウト）と
 * 左のメニュー（ダッシュボードと、使える操作・持っている役割のページ）を出す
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
  const [roles, setRoles] = useState<OpsRole[] | null>(null);
  const [operations, setOperations] = useState<OperationId[]>([]);
  const [userName, setUserName] = useState<string | null>(null);
  // スマホでメニューを開いたときのパス。ページを移ったら（パスが変わったら）閉じたことになる
  const [menuOpenedAt, setMenuOpenedAt] = useState<string | null>(null);
  const menuOpen = menuOpenedAt === pathname;
  const [loggedOut, setLoggedOut] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    const refresh = () => {
      // 別のウィンドウ（組合員専用ページなど）でログアウトしたら、トークンがどちらも消える。画面を消して案内を出す
      if (!getToken() && !getRefreshToken()) {
        setLoggedOut(true);
        return;
      }
      setRoles(currentOpsRoles());
      setOperations(currentOperations());
      setUserName(getTokenUserName());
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
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl shadow p-8 max-w-md text-center">
          <h1 className="text-xl font-bold text-gray-900 mb-3">
            ログアウトしました
          </h1>
          <p className="text-gray-700 mb-6">
            続けて使うときは、もう一度ログインしてください。
          </p>
          <button
            type="button"
            onClick={() => redirectToLogin()}
            className="bg-slate-800 hover:bg-slate-900 text-white px-6 py-3 rounded-lg font-medium"
          >
            もう一度ログインする
          </button>
        </div>
      </div>
    );
  }

  if (roles === null) return null;

  const pageRole = findRoleForPath(pathname);
  const pageOperation = findOperationForPath(pathname);
  const isDashboard = pathname.replace(/\/+$/, '') === '/ops';
  const canSeePage =
    (pageRole === undefined || roles.some((role) => role.id === pageRole.id)) &&
    (pageOperation === undefined || operations.includes(pageOperation.id));

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <header className="bg-slate-900 text-white">
        <div className="flex items-center gap-3 px-4 h-14">
          <button
            type="button"
            onClick={() => setMenuOpenedAt(menuOpen ? null : pathname)}
            aria-expanded={menuOpen}
            aria-controls="ops-menu"
            className="md:hidden -ml-1 p-2 rounded hover:bg-slate-800"
          >
            <span className="sr-only">メニューを開く</span>
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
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
          <div className="ml-auto flex items-center gap-3 min-w-0">
            {userName && <UserLabel name={userName} />}
            <button
              type="button"
              onClick={async () => {
                setIsLoggingOut(true);
                await logout();
              }}
              disabled={isLoggingOut}
              className="shrink-0 bg-slate-700 hover:bg-slate-600 disabled:opacity-60 text-white text-sm px-3 py-2 rounded-lg"
            >
              {isLoggingOut ? 'ログアウト中...' : 'ログアウト'}
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <nav
          id="ops-menu"
          aria-label="組合運用ページのメニュー"
          className={`${menuOpen ? 'block' : 'hidden'} md:block absolute md:static z-20 top-14 left-0 right-0 md:w-60 shrink-0 bg-white border-b md:border-b-0 md:border-r border-slate-200 shadow md:shadow-none`}
        >
          <ul className="py-3">
            <MenuLink href="/ops" current={isDashboard}>
              運用ダッシュボード
            </MenuLink>
            {OPS_OPERATION_PAGES.filter((page) =>
              operations.includes(page.id)
            ).map((page) => (
              <MenuLink
                key={page.id}
                href={page.href}
                current={pageOperation?.id === page.id}
              >
                {page.label}
              </MenuLink>
            ))}
            {roles.map((role) => (
              <MenuLink
                key={role.id}
                href={role.href}
                current={pageRole?.id === role.id}
                accent={role.accent}
              >
                {role.label}
              </MenuLink>
            ))}
          </ul>
          <div className="border-t border-slate-200 py-3">
            <a
              href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/member/`}
              target="_blank"
              rel="noopener"
              className="block px-5 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              組合員専用ページを開く ↗
            </a>
          </div>
        </nav>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6">
          {roles.length === 0 ? (
            <NoRoleNotice />
          ) : canSeePage ? (
            children
          ) : (
            <Notice>
              {pageRole
                ? `このページは${pageRole.label}の方だけが使えます。`
                : 'このページは、今のアカウントの役割では使えません。'}
              左のメニューから、ほかのページを開いてください。
            </Notice>
          )}
        </main>
      </div>
    </div>
  );
}

/** 上のバーのログイン中の人（「[区分] (部屋)名前」の形なら、名前を大きく、区分と部屋を小さく出す） */
function UserLabel({ name }: { name: string }) {
  const parsed = parseDisplayName(name);
  return (
    <span className="min-w-0 truncate text-sm text-slate-200">
      {parsed ? (
        <>
          <span className="hidden sm:inline text-slate-400">
            {parsed.group} {parsed.room}{' '}
          </span>
          <span className="font-bold text-white">{parsed.name}</span> さん
        </>
      ) : (
        <>
          <span className="font-bold text-white">{name}</span> さん
        </>
      )}
    </span>
  );
}

function MenuLink({
  href,
  current,
  accent,
  children,
}: {
  href: string;
  current: boolean;
  accent?: string;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={current ? 'page' : undefined}
        className={`flex items-center gap-3 px-5 py-2.5 ${
          current
            ? 'bg-slate-100 font-bold text-slate-900'
            : 'text-slate-700 hover:bg-slate-50'
        }`}
      >
        <span
          aria-hidden="true"
          className={`w-2.5 h-2.5 rounded-full ${accent ?? 'bg-slate-300'}`}
        />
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
