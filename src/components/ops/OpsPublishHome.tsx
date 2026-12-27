'use client';

import { useEffect, useState } from 'react';
import { MenuGroup } from '@/components/member/MemberMenu';
import { KintoneAppCard } from '@/components/member/koho/KohoMenuParts';
import { groupKintoneApps } from '@/components/member/koho/kohoMenu';
import { fetchKohoLinks } from '@/repositories/koho/kohoRepository';
import { KohoKintoneApp } from '@/types/koho';

/**
 * 組合員向けの発信（/ops/publish/）。会議情報・配布資料・イベントなどを kintone で登録・編集する。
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

  if (failed) {
    return (
      <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
        読み込みに失敗しました。時間をおいて、もう一度開いてください。
      </p>
    );
  }
  if (!apps) return <p className="text-lg text-gray-600">読み込み中...</p>;

  const grouped = groupKintoneApps(apps);
  return (
    <div className="flex flex-col gap-8 text-gray-900">
      <p className="text-base text-gray-600">
        ボタンを押すと kintone の画面が新しいタブで開きます。kintone
        に保存すると、組合員専用ページにも出ます。
      </p>
      <MenuGroup title="よく使うもの">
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
    </div>
  );
}
