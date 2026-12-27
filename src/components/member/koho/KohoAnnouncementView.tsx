import { KohoKintoneApp } from '@/types/koho';
import KohoAnnouncementSection from './KohoAnnouncementSection';

/**
 * 「お知らせを出す」の画面 1 つ分（広報委員のページと、組合運用ページの /ops/notice/ で同じものを使う）。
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
        <div className="bg-gray-50 border border-gray-300 rounded-2xl p-6 flex flex-col gap-3">
          <h2 className="text-xl font-bold">出したお知らせを直す・消す</h2>
          <p className="text-base text-gray-700">
            kintone のお知らせの一覧を開きます。{app.note}
          </p>
          <a
            href={app.listUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start inline-flex items-center min-h-12 px-5 rounded-xl border-2 border-blue-700 text-blue-800 hover:bg-blue-50 text-lg font-bold"
          >
            kintone のお知らせの一覧を開く
          </a>
        </div>
      )}
    </>
  );
}
