'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArchiveBoxIcon,
  ArrowDownTrayIcon,
  CalendarDaysIcon,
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

/** 画面から登録できるもの（kohoMenu.ts の key） */
const REGISTER_PAGES: Partial<Record<string, string>> = {
  circulars: '/ops/circulars',
  minutes: '/ops/minutes',
};

/**
 * 組合員への発信（/ops/publish/）。お知らせ・予定・資料に分ける。
 * お知らせと予定は専用の画面（/ops/notice/・/ops/events/）で登録・直す・消す。
 * 資料は専用の画面（/ops/circulars/・/ops/minutes/）で登録し、直す・消すのは kintone でする。
 * 資料の中に、NAS からの自動登録の結果を出す（見られる役割の人にだけ）。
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

      <section className="flex flex-col gap-3">
        <GroupTitle icon={CalendarDaysIcon}>予定</GroupTitle>
        <Link
          href="/ops/events"
          className="flex items-center gap-4 rounded-2xl border border-slate-300 bg-white hover:border-ops hover:bg-ops-soft/50 p-4 sm:p-5 transition-colors"
        >
          <IconTile icon={CalendarDaysIcon} />
          <span className="flex-1 min-w-0">
            <span className="block text-lg font-bold">予定のカレンダー</span>
            <span className="block text-base leading-snug text-gray-600 mt-0.5">
              行事や会議の予定を、登録・直す・消す
            </span>
          </span>
          <ChevronRightIcon
            className="w-6 h-6 shrink-0 text-slate-400"
            aria-hidden="true"
          />
        </Link>
      </section>

      <section className="flex flex-col gap-4">
        <GroupTitle icon={FolderOpenIcon}>資料</GroupTitle>
        {failed && (
          <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
            資料の読み込みに失敗しました。時間をおいて、もう一度開いてください。
          </p>
        )}
        {!failed && !apps && (
          <p className="text-lg text-gray-600">読み込み中...</p>
        )}
        {apps && (
          <div className="grid gap-4 lg:grid-cols-2">
            {groupKintoneApps(apps).frequent.map((app) => (
              <KintoneAppCard
                key={app.key}
                app={app}
                registerHref={REGISTER_PAGES[app.key]}
              />
            ))}
          </div>
        )}
        {can('importLog') && <ImportSection />}
      </section>
      {apps && <OtherDocs apps={apps} />}
    </div>
  );
}

/** 自動登録の結果。kintone へのリンクが読めなくても出す */
function ImportSection() {
  const importLog = useImportLog(true);
  return (
    <div className="flex flex-col gap-3 mt-2">
      <div>
        <h3 className="flex items-center gap-2 text-lg font-bold text-gray-800">
          <ArrowDownTrayIcon
            className="w-6 h-6 shrink-0 text-ops"
            aria-hidden="true"
          />
          自動登録の結果
        </h3>
        <p className="text-base text-gray-600 mt-1">
          NAS のフォルダに置いた配布資料・会議情報を、kintone に登録した結果です
        </p>
      </div>
      <OpsImportStatus {...importLog} />
    </div>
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
        「kintone
        を開く」を押すと、新しいタブで一覧が開きます。登録したものを直す・消すときに使います。「新しく登録する」がないものは、一覧の右上の「＋」から足します。
      </p>
    </>
  );
}
