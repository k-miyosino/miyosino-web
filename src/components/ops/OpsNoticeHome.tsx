'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import KohoAnnouncementView from '@/components/member/koho/KohoAnnouncementView';
import { groupKintoneApps } from '@/components/member/koho/kohoMenu';
import { fetchKohoLinks } from '@/repositories/koho/kohoRepository';
import { KohoKintoneApp } from '@/types/koho';

/**
 * 「お知らせを出す」（/ops/notice/。OPS-PORTAL.md 2-4）。「組合員への発信」から開く。事務員と広報委員が使う。
 * 使えない役割の人には、外枠（OpsShell）が案内を出すので、ここには来ない。API は koho Worker が同じ表で判定する
 */
export default function OpsNoticeHome() {
  const [app, setApp] = useState<KohoKintoneApp | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchKohoLinks()
      .then((links) => {
        if (!cancelled) setApp(groupKintoneApps(links.kintone).announcements);
      })
      .catch(() => {
        // kintone の一覧を開くボタンが出ないだけ（読めない理由は、お知らせの一覧の側で出す）
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col gap-6 text-gray-900">
      <Link
        href="/ops/publish"
        className="self-start inline-flex items-center text-lg font-medium text-blue-700 hover:text-blue-900 min-h-11"
      >
        ← 組合員への発信に戻る
      </Link>
      <KohoAnnouncementView app={app} />
    </div>
  );
}
