'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArchiveBoxIcon,
  ArrowDownTrayIcon,
  ChevronRightIcon,
  FolderOpenIcon,
  MegaphoneIcon,
} from '@heroicons/react/24/outline';
import {
  GroupTitle,
  IconTile,
  MenuGroup,
} from '@/components/member/MemberMenu';
import { KintoneAppCard } from '@/components/member/koho/KohoMenuParts';
import { groupKintoneApps } from '@/components/member/koho/kohoMenu';
import { fetchKohoLinks } from '@/repositories/koho/kohoRepository';
import { KohoKintoneApp } from '@/types/koho';
import OpsImportStatus from './OpsImportStatus';
import { useImportLog } from './useDashboardStatus';
import { useCan } from './useOperations';

/**
 * 組合員への発信（/ops/publish/）。お知らせを出す画面（/ops/notice/）への入口と、会議情報・配布資料・イベントなどの kintone へのリンク。
 * 資料・予定の下に、NAS からの自動登録の結果を出す（見られる役割の人にだけ）。
 * リンクは koho Worker が、使える役割の人にだけ返す
 */
export default function OpsPublishHome() {
  const [apps, setApps] = useState<KohoKintoneApp[] | null>(null);
  const [failed, setFailed] = useState(false);
  const can = useCan();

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
        className="flex items-center gap-4 rounded-2xl bg-ops hover:bg-ops-strong text-white p-4 sm:p-5 transition-colors"
      >
        <IconTile icon={MegaphoneIcon} />
        <span className="flex-1 min-w-0">
          <span className="block text-xl font-bold">お知らせを出す</span>
          <span className="block text-base leading-snug mt-0.5">
            断水や行事の案内など。直す・消すのもここから
          </span>
        </span>
        <ChevronRightIcon className="w-7 h-7 shrink-0" aria-hidden="true" />
      </Link>
      {failed && (
        <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
          資料・予定の読み込みに失敗しました。時間をおいて、もう一度開いてください。
        </p>
      )}
      {!failed && !apps && (
        <p className="text-lg text-gray-600">読み込み中...</p>
      )}
      {apps && (
        <MenuGroup title="資料・予定" icon={FolderOpenIcon} layout="cards">
          {groupKintoneApps(apps).frequent.map((app) => (
            <KintoneAppCard key={app.key} app={app} />
          ))}
        </MenuGroup>
      )}
      {can('importLog') && <ImportSection />}
      {apps && <OtherDocs apps={apps} />}
    </div>
  );
}

/** 自動登録の結果。kintone へのリンクが読めなくても出す */
function ImportSection() {
  const importLog = useImportLog(true);
  return (
    <section className="flex flex-col gap-3">
      <div>
        <GroupTitle icon={ArrowDownTrayIcon}>自動登録の結果</GroupTitle>
        <p className="text-base text-gray-600 mt-1">
          NAS のフォルダに置いた配布資料・会議情報を、kintone に登録した結果です
        </p>
      </div>
      <OpsImportStatus {...importLog} />
    </section>
  );
}

function OtherDocs({ apps }: Readonly<{ apps: KohoKintoneApp[] }>) {
  const grouped = groupKintoneApps(apps);
  return (
    <>
      {grouped.memberDocs.length > 0 && (
        <MenuGroup
          title="あまり変えないもの"
          icon={ArchiveBoxIcon}
          layout="cards"
        >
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
