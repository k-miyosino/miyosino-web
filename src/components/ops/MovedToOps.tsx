'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

/**
 * 組合運用ページへ移したページの、古い URL（/member/office など）に置く転送のページ（OPS-PORTAL.md 4 章）。
 * 静的エクスポートなのでサーバーの転送は使えない。画面に出たらすぐ新しい URL に移る。
 * ログイン後の戻り（URL の # にトークンが付く）も、# をそのまま付けて渡し、移った先で受け取る
 */
export default function MovedToOps({
  to,
  name,
}: Readonly<{ to: string; name: string }>) {
  const router = useRouter();

  useEffect(() => {
    router.replace(`${to}${window.location.hash}`);
  }, [router, to]);

  return (
    <div className="min-h-[50vh] flex items-center justify-center px-4">
      <p className="text-gray-700">
        {name}は組合運用ページに移りました。
        <Link href={to} className="text-blue-700 underline ml-1">
          開かないときはこちら
        </Link>
      </p>
    </div>
  );
}
