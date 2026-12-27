import { KohoKintoneApp } from '@/types/koho';
import KohoAnnouncementSection from './KohoAnnouncementSection';

/**
 * 「お知らせを出す」の画面 1 つ分（/ops/notice/）。
 * app はお知らせの kintone のアプリ。読めていなければ、一覧を開くボタンを出さない
 */
export default function KohoAnnouncementView({
  app,
}: Readonly<{ app: KohoKintoneApp | null }>) {
  return (
    <>
      <KohoAnnouncementSection />
      {app && (
        // 出したお知らせを直す・消すときだけ kintone を開く。新しく出すのはこの画面から（承認を通すため）
        <div className="bg-white border border-slate-300 rounded-2xl p-6 flex flex-col gap-3">
          <h2 className="text-xl font-bold">出したお知らせを直す・消す</h2>
          <p className="text-base text-gray-700">
            kintone のお知らせの一覧を開きます。{app.note}
          </p>
          <a
            href={app.listUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start inline-flex items-center min-h-12 px-5 py-2 rounded-xl border-2 border-ops text-ops-strong hover:bg-ops-soft text-lg font-bold"
          >
            kintone のお知らせの一覧を開く
          </a>
        </div>
      )}
    </>
  );
}
