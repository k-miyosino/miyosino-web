'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MenuGroup } from '@/components/member/MemberMenu';
import { KintoneAppCard } from '@/components/member/koho/KohoMenuParts';
import { groupKintoneApps } from '@/components/member/koho/kohoMenu';
import { fetchKohoLinks } from '@/repositories/koho/kohoRepository';
import { KohoKintoneApp } from '@/types/koho';

/**
 * 組合員への発信（/ops/publish/）。お知らせを出す画面（/ops/notice/）への入口と、会議情報・配布資料・イベントなどの kintone へのリンク。
 * リンクは koho Worker が、使える役割の人にだけ返す
 */
export default function OpsPublishHome() {
  const [apps, setApps] = useState<KohoKintoneApp[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchKohoLinks()
      .then((links) => {
        if (!cancelled) setApps(links.kintone);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col gap-8 text-gray-900">
      <Link
        href="/ops/notice"
        className="block bg-white border-2 border-blue-700 hover:bg-blue-50 rounded-2xl p-6 transition-colors"
      >
        <span className="block text-2xl font-bold text-blue-800">
          お知らせを出す →
        </span>
        <span className="block mt-2 text-base text-gray-600">
          断水や行事の案内などを組合員に知らせます。出したお知らせを直す・消すのもここからです。
        </span>
      </Link>
      {failed && (
        <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
          資料・予定の読み込みに失敗しました。時間をおいて、もう一度開いてください。
        </p>
      )}
      {!failed && !apps && (
        <p className="text-lg text-gray-600">読み込み中...</p>
      )}
      {apps && <KintoneMenu apps={apps} />}
    </div>
  );
}

function KintoneMenu({ apps }: Readonly<{ apps: KohoKintoneApp[] }>) {
  const grouped = groupKintoneApps(apps);
  return (
    <>
      <MenuGroup title="資料・予定">
        {grouped.frequent.map((app) => (
          <KintoneAppCard key={app.key} app={app} />
        ))}
      </MenuGroup>
      {grouped.memberDocs.length > 0 && (
        <MenuGroup title="あまり変えないもの">
          {grouped.memberDocs.map((app) => (
            <KintoneAppCard key={app.key} app={app} />
          ))}
        </MenuGroup>
      )}
      <p className="text-base text-gray-600">
        資料・予定と、あまり変えないものは、kintone
        の画面が新しいタブで開きます。kintone
        に保存すると、組合員専用ページにも出ます。
      </p>
    </>
  );
}
