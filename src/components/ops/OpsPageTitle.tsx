'use client';

import { Squares2X2Icon } from '@heroicons/react/24/outline';
import { findMenuForPath } from './opsMenu';

/** ページのいちばん上の名前とアイコン。名前・アイコンは左のメニューと同じものを使う（メニューにないパスはダッシュボード） */
export default function OpsPageTitle({ href }: Readonly<{ href: string }>) {
  const item = findMenuForPath(href);
  const Icon = item?.icon ?? Squares2X2Icon;
  return (
    <h1 className="flex items-center gap-3 text-2xl font-bold text-gray-900">
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center w-12 h-12 rounded-xl bg-ops text-white"
      >
        <Icon className="w-7 h-7" />
      </span>
      {item?.label ?? 'ダッシュボード'}
    </h1>
  );
}
