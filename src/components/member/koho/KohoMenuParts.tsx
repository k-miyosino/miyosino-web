import {
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentListIcon,
  ClockIcon,
  DocumentDuplicateIcon,
  DocumentTextIcon,
  HeartIcon,
  ListBulletIcon,
  MapPinIcon,
  PhotoIcon,
  PlusIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import { IconTile } from '@/components/member/MemberMenu';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/components/ops/opsButtons';
import type { OpsIcon } from '@/components/ops/opsMenu';
import { KohoKintoneApp, KohoMicrocms } from '@/types/koho';

const CARD =
  'bg-white border border-slate-300 rounded-2xl p-4 sm:p-5 flex flex-col gap-4';

/** アプリごとのアイコン（kohoMenu.ts の key）。知らないアプリは書類のアイコンにする */
const APP_ICONS: Record<string, OpsIcon> = {
  events: CalendarDaysIcon,
  circulars: DocumentDuplicateIcon,
  minutes: UserGroupIcon,
  greenwellness: HeartIcon,
  applications: ClipboardDocumentListIcon,
  history: ClockIcon,
  places: MapPinIcon,
};

/** kintone を新しいタブで開くボタン（「新しく書く」は塗り、「直す・消す」は枠だけ）。スマホでも横に並べる */
function KintoneButtons({ app }: Readonly<{ app: KohoKintoneApp }>) {
  return (
    <div className="grid grid-cols-2 gap-3 mt-auto">
      <a
        href={app.addUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`${PRIMARY_BUTTON} px-2!`}
      >
        <PlusIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
        新しく書く
      </a>
      <a
        href={app.listUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`${SECONDARY_BUTTON} px-2!`}
      >
        <ListBulletIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
        直す・消す
      </a>
    </div>
  );
}

/** kintone のアプリ 1 つのカード（名前・どこに出るか・注意・ボタン） */
export function KintoneAppCard({ app }: Readonly<{ app: KohoKintoneApp }>) {
  return (
    <div className={`${CARD} h-full`}>
      <div className="flex items-center gap-4">
        <IconTile icon={APP_ICONS[app.key] ?? DocumentTextIcon} />
        <div className="min-w-0">
          <h3 className="text-lg leading-snug font-bold text-gray-900">
            {app.name}
          </h3>
          <p className="text-base leading-snug text-gray-600 mt-0.5">
            {app.where}
          </p>
        </div>
      </div>
      {app.note && (
        <p className="text-base text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
          {app.note}
        </p>
      )}
      <KintoneButtons app={app} />
    </div>
  );
}

/**
 * ホームページの中身を直す画面。どの道具で直すか（microCMS・kintone・頼む）ではなく、
 * 直したいもの（ページの場所）を選び、ボタンの文字で道具を分ける
 */
export function KohoSiteContent({
  microcms,
  kintoneApps,
  requestStatus,
  onOpenRequest,
}: Readonly<{
  microcms: KohoMicrocms;
  kintoneApps: KohoKintoneApp[];
  /** 今月頼んだ件数。分からなければ null */
  requestStatus: string | null;
  onOpenRequest: () => void;
}>) {
  return (
    <section className="flex flex-col gap-6" aria-label="ホームページの編集">
      <p className="text-base text-gray-600">
        だれでも見られるページの写真・紹介・文章です。直したいものを選んでください。
      </p>

      <div className={CARD}>
        <div className="flex items-center gap-4">
          <IconTile icon={PhotoIcon} />
          <h3 className="text-lg font-bold">写真・紹介の文章</h3>
        </div>
        <ul className="flex flex-col gap-2 text-base">
          {microcms.items.map((item) => (
            <li key={item.name}>
              <span className="font-bold">{item.name}</span>
              <span className="text-gray-600"> … {item.where}</span>
            </li>
          ))}
        </ul>
        <p className="text-base text-gray-600">
          microCMS で直します。microCMS
          のアカウントがない人は、システム管理者に頼んでください。
        </p>
        <a
          href={microcms.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`self-start ${PRIMARY_BUTTON}`}
        >
          microCMS を開く
        </a>
      </div>

      {kintoneApps.length > 0 && (
        <ul className="grid gap-4 lg:grid-cols-2">
          {kintoneApps.map((app) => (
            <li key={app.key} className="flex flex-col">
              <KintoneAppCard app={app} />
            </li>
          ))}
        </ul>
      )}

      <div role="region" aria-labelledby="koho-page-text" className={CARD}>
        <div className="flex items-center gap-4">
          <IconTile icon={ChatBubbleLeftRightIcon} />
          <h3 id="koho-page-text" className="text-lg font-bold">
            ページの文章
          </h3>
        </div>
        <p className="text-base text-gray-700">
          各ページの文章（アクセスの説明・団地の紹介など）や、「コミュニティ」のページのいちばん上の見出しと説明文は、kintone
          や microCMS
          では直せません。直してほしいことを言葉で頼むと、システム管理者が確かめてから公開します。
        </p>
        {requestStatus && (
          <p className="self-start text-base font-bold text-gray-800 bg-gray-100 rounded-lg px-3 py-1">
            {requestStatus}
          </p>
        )}
        <button
          type="button"
          onClick={onOpenRequest}
          className={`self-start ${PRIMARY_BUTTON}`}
        >
          ページの文章を直してと頼む →
        </button>
      </div>
    </section>
  );
}
