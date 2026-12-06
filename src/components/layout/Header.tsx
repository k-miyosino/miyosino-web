'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';

const navigationItems = [
  { href: '/', label: 'ホーム' },
  { href: '/features', label: '特徴' },
  { href: '/community', label: 'コミュニティ' },
  { href: '/facilities', label: '共有施設・サービス' },
  { href: '/surrounding', label: '周辺施設' },
  { href: '/access', label: 'アクセス' },
];

// 幅ごとの出し方（ロゴ「かわつる三芳野団地」は折り返さない）
// - 1280px 以上（xl）: ロゴ・メニュー6つ・ボタン2つを1行に並べる
// - 768〜1279px（md）: ロゴ・ボタン2つ・メニューボタン。メニュー6つはメニューボタンの中
// - 767px 以下: ロゴ・メニューボタン。メニュー6つとボタン2つはメニューボタンの中
// メニュー6つとボタン2つを1行に並べると約1,100px 要るので、ノートPCの幅（1024px 前後）では入りきらない

// 青は「組合員向け」の目印（組合員専用ボタン・チャットボット）。公開ページのほかの所には使わない
const memberButtonClass =
  'bg-blue-700 text-white border-2 border-blue-700 rounded-lg font-medium hover:bg-blue-800 transition-colors duration-200 whitespace-nowrap flex items-center';
const contactButtonClass =
  'bg-green-700 text-white border-2 border-green-700 rounded-lg font-medium hover:bg-green-800 transition-colors duration-200 whitespace-nowrap flex items-center';

function LockIcon({ className }: Readonly<{ className: string }>) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
      />
    </svg>
  );
}

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const closeMenu = () => setIsMenuOpen(false);

  return (
    <header className="bg-white shadow-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center gap-6 h-14 lg:h-16">
          {/* ロゴ */}
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0"
            onClick={closeMenu}
          >
            <div className="w-7 h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center overflow-hidden">
              <Image
                src={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/icon-miyosino.png`}
                alt=""
                width={32}
                height={32}
                className="w-full h-full object-contain"
                unoptimized
              />
            </div>
            <span className="text-lg lg:text-xl font-bold text-gray-900 tracking-wide whitespace-nowrap">
              かわつる三芳野団地
            </span>
          </Link>

          {/* メニュー（広い画面だけ） */}
          <nav aria-label="メインメニュー" className="hidden xl:flex gap-1">
            {navigationItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-gray-700 hover:text-green-700 px-3 py-2 text-sm font-medium transition-colors duration-200 whitespace-nowrap"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {/* 組合員専用ボタンとお問い合わせボタン（タブレット以上） */}
            <div className="hidden md:flex items-center gap-2">
              <Link
                href="/member"
                className={`${memberButtonClass} px-3 py-1.5 text-sm`}
              >
                <LockIcon className="w-3.5 h-3.5 mr-1" />
                組合員専用
              </Link>
              <Link
                href="/contact"
                className={`${contactButtonClass} px-3 py-1.5 text-sm`}
              >
                お問い合わせ
              </Link>
            </div>

            {/* メニューボタン（広い画面以外） */}
            <button
              type="button"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="xl:hidden p-1 text-gray-700 hover:text-green-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-700 rounded"
              aria-label={isMenuOpen ? 'メニューを閉じる' : 'メニューを開く'}
              aria-expanded={isMenuOpen}
              aria-controls="site-menu"
            >
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d={
                    isMenuOpen
                      ? 'M6 18L18 6M6 6l12 12'
                      : 'M4 6h16M4 12h16M4 18h16'
                  }
                />
              </svg>
            </button>
          </div>
        </div>

        {/* 開いたメニュー（広い画面以外） */}
        {isMenuOpen && (
          <div id="site-menu" className="xl:hidden">
            <nav
              aria-label="メインメニュー"
              className="px-2 pt-2 pb-3 space-y-1 sm:px-3 bg-white border-t"
            >
              {navigationItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="text-gray-700 hover:text-green-700 block px-3 py-2 text-base font-medium"
                  onClick={closeMenu}
                >
                  {item.label}
                </Link>
              ))}
              {/* タブレット以上ではヘッダーに出ているので、スマホだけ */}
              <div className="md:hidden space-y-2 pt-2">
                <Link
                  href="/member"
                  className={`${memberButtonClass} justify-center px-3 py-2 text-base mx-3`}
                  onClick={closeMenu}
                >
                  <LockIcon className="w-4 h-4 mr-2" />
                  組合員専用
                </Link>
                <Link
                  href="/contact"
                  className={`${contactButtonClass} justify-center px-3 py-2 text-base mx-3`}
                  onClick={closeMenu}
                >
                  お問い合わせ
                </Link>
              </div>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}
