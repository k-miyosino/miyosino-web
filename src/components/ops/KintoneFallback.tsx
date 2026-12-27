'use client';

import { ReactNode, useEffect, useState } from 'react';
import { KintoneAppCard } from '@/components/member/koho/KohoMenuParts';
import { fetchKohoLinks } from '@/repositories/koho/kohoRepository';
import { KohoKintoneApp } from '@/types/koho';

/** API トークンがまだないとき。今までどおり kintone で登録できるように、kintone を開くカードを出す */
export default function KintoneFallback({
  appKey,
  children,
}: Readonly<{
  /** kintone のアプリ（workers/api/_koho-catalog.ts の key） */
  appKey: string;
  /** 何の準備ができていないか（「…の準備がまだできていません」） */
  children: ReactNode;
}>) {
  const [app, setApp] = useState<KohoKintoneApp | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchKohoLinks()
      .then((links) => {
        if (cancelled) return;
        setApp(links.kintone.find(({ key }) => key === appKey) ?? null);
      })
      .catch(() => {
        // kintone を開くカードが出ないだけ
      });
    return () => {
      cancelled = true;
    };
  }, [appKey]);
  return (
    <>
      <p className="bg-gray-100 rounded-2xl p-5 text-base text-gray-700">
        {children}
        （システム管理者の設定が要ります）。それまでは、kintone
        で登録してください。
      </p>
      {app && (
        <div className="max-w-xl">
          <KintoneAppCard app={app} />
        </div>
      )}
    </>
  );
}
