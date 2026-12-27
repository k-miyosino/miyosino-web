'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserCircleIcon } from '@heroicons/react/24/outline';
import UserLabel from '@/components/member/UserLabel';
import {
  AUTH_CHANGE_EVENT,
  getRefreshToken,
  getTokenUserName,
  hasValidToken,
  logout,
} from '@/shared/utils/auth';

function subscribe(onChange: () => void) {
  window.addEventListener(AUTH_CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(AUTH_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * この端末にログインが残っているか。トークンの期限が切れていても、更新用のトークンがあれば
 * 組合員専用ページはそのまま開けるので、ログアウトできるように「残っている」とみなす
 */
const isLoggedIn = () => hasValidToken() || getRefreshToken() !== null;

/**
 * 公開ページのヘッダーの右上の、人の印。ログインしているときだけ出し、
 * 押すと、名前・組合員専用ページへのリンク・ログアウトを出す
 */
export default function AccountMenu() {
  const pathname = usePathname();
  // ビルドした HTML（サーバー側）では、いつも「ログインしていない」にする
  const loggedIn = useSyncExternalStore(subscribe, isLoggedIn, () => false);
  // 欄を開いたときのパス。ページを移ったら閉じたことにする
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const open = openedAt === pathname;

  // 欄の外を押すか、Escape キーで閉じる
  useEffect(() => {
    if (!open) return;
    const handlePointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpenedAt(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenedAt(null);
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    // 終わると、ホームを開き直す
    await logout();
  };

  if (isLoggingOut) {
    return (
      <output className="text-sm text-gray-700 whitespace-nowrap">
        ログアウトしています...
      </output>
    );
  }
  if (!loggedIn) return null;

  const userName = open ? getTokenUserName() : null;

  return (
    <div ref={rootRef} className="relative -mr-2 lg:mr-0">
      <button
        type="button"
        onClick={() => setOpenedAt(open ? null : pathname)}
        aria-expanded={open}
        aria-controls="site-account"
        className="block p-1 rounded-lg text-blue-700 hover:bg-blue-50"
      >
        <span className="sr-only">アカウントとログアウト</span>
        <UserCircleIcon className="w-10 h-10" aria-hidden="true" />
      </button>
      {open && (
        <div
          id="site-account"
          className="absolute right-0 top-full mt-1 w-72 flex flex-col gap-3 rounded-xl border border-slate-300 bg-white shadow-lg p-4"
        >
          {userName ? (
            <UserLabel name={userName} className="text-lg text-gray-900" />
          ) : (
            <p className="text-lg text-gray-900">ログイン中</p>
          )}
          <Link
            href="/member"
            className="flex items-center justify-center min-h-12 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-lg font-bold"
          >
            組合員専用ページ
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-12 rounded-xl border border-slate-400 hover:bg-slate-100 text-gray-900 text-lg"
          >
            ログアウト
          </button>
        </div>
      )}
    </div>
  );
}
