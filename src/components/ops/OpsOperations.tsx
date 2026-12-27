'use client';

import { useEffect, useState } from 'react';
import { KintoneAppCard } from '@/components/member/koho/KohoMenuParts';
import { groupKintoneApps } from '@/components/member/koho/kohoMenu';
import { MenuGroup, MenuLinkCard } from '@/components/member/MemberMenu';
import { fetchKohoLinks } from '@/repositories/koho/kohoRepository';
import {
  OPERATION_ROLES,
  OperationId,
} from '@/shared/permissions/opsOperations';
import { KohoKintoneApp } from '@/types/koho';
import { OPS_OPERATION_PAGES } from './opsRoles';

/** 使える操作のうち、kintone のアプリを開くものか（アプリの key と操作の名前は同じ） */
function isAllowedApp(
  app: KohoKintoneApp,
  operations: readonly OperationId[]
): boolean {
  return (
    app.key in OPERATION_ROLES && operations.includes(app.key as OperationId)
  );
}

/**
 * 運用ダッシュボードの「できること」（OPS-PORTAL.md 2-4）。使える操作だけをカードで並べる。
 * kintone のリンクは koho Worker が、使える役割の人にだけ返す
 */
export default function OpsOperations({
  operations,
}: Readonly<{ operations: readonly OperationId[] }>) {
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

  const grouped = groupKintoneApps(
    (apps ?? []).filter((app) => isAllowedApp(app, operations))
  );
  const pages = OPS_OPERATION_PAGES.filter((page) =>
    operations.includes(page.id)
  );

  return (
    <div className="flex flex-col gap-6">
      <MenuGroup title="組合員に知らせる">
        {pages.map((page) => (
          <MenuLinkCard
            key={page.id}
            title={page.label}
            description={page.description}
            href={page.href}
          />
        ))}
        {grouped.frequent.map((app) => (
          <KintoneAppCard key={app.key} app={app} />
        ))}
      </MenuGroup>
      {grouped.memberDocs.length > 0 && (
        <MenuGroup title="組合員専用ページの資料（あまり変えないもの）">
          {grouped.memberDocs.map((app) => (
            <KintoneAppCard key={app.key} app={app} />
          ))}
        </MenuGroup>
      )}
      {failed && (
        <p className="text-base text-gray-700 bg-white border border-gray-300 rounded-lg px-4 py-3">
          会議情報・配布資料などを kintone
          で開くボタンを読み込めませんでした。時間をおいて、もう一度開いてください。
        </p>
      )}
    </div>
  );
}
