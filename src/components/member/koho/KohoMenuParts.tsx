import { KohoKintoneApp, KohoMicrocms } from '@/types/koho';

/** kintone を新しいタブで開くボタン（「新しく書く」は塗り、「一覧」は枠だけ） */
function KintoneButtons({ app }: Readonly<{ app: KohoKintoneApp }>) {
  return (
    <div className="flex flex-wrap gap-3 mt-auto">
      <a
        href={app.addUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center min-h-12 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-lg font-bold"
      >
        新しく書く
      </a>
      <a
        href={app.listUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center min-h-12 px-5 rounded-xl border-2 border-blue-700 text-blue-800 hover:bg-blue-50 text-lg font-bold"
      >
        一覧を開く（直す・消す）
      </a>
    </div>
  );
}

/** kintone のアプリ 1 つのカード（名前・どこに出るか・注意・ボタン） */
export function KintoneAppCard({ app }: Readonly<{ app: KohoKintoneApp }>) {
  return (
    <div className="bg-white border-2 border-gray-300 rounded-2xl p-6 flex flex-col gap-3 min-h-36">
      <h3 className="text-xl font-bold text-gray-900">{app.name}</h3>
      <p className="text-base text-gray-600">{app.where}</p>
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

      <div className="bg-white border-2 border-gray-300 rounded-2xl p-6 flex flex-col gap-4">
        <h3 className="text-xl font-bold">写真・紹介の文章</h3>
        <ul className="flex flex-col gap-2 text-base sm:text-lg">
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
          className="self-start inline-flex items-center min-h-12 px-5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-lg font-bold"
        >
          microCMS を開く
        </a>
      </div>

      {kintoneApps.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {kintoneApps.map((app) => (
            <li key={app.key} className="flex flex-col">
              <KintoneAppCard app={app} />
            </li>
          ))}
        </ul>
      )}

      <div
        role="region"
        aria-labelledby="koho-page-text"
        className="bg-white border-2 border-gray-300 rounded-2xl p-6 flex flex-col gap-3"
      >
        <h3 id="koho-page-text" className="text-xl font-bold">
          ページの文章
        </h3>
        <p className="text-base sm:text-lg text-gray-700">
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
          className="self-start inline-flex items-center min-h-12 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-lg font-bold"
        >
          ページの文章を直してと頼む →
        </button>
      </div>
    </section>
  );
}
