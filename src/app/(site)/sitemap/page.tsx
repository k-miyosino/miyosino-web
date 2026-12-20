import Link from 'next/link';
import { pageMetadata } from '@/shared/metadata';

export const metadata = pageMetadata({
  path: '/sitemap/',
  title: 'サイトマップ | かわつる三芳野団地',
  description:
    'かわつる三芳野団地のサイトマップです。各ページへのリンクを一覧でご案内しています。',
});

type SitemapItem = {
  title: string;
  href: string;
  description?: string;
};

type SitemapSection = {
  title: string;
  items: SitemapItem[];
};

/** [ページ名, パス, 説明] を 1 行ずつ並べる（同じ形のオブジェクトを長く並べると、重複のコードと判定されるため） */
type SitemapRow = readonly [title: string, href: string, description: string];

const toItems = (rows: readonly SitemapRow[]): SitemapItem[] =>
  rows.map(([title, href, description]) => ({ title, href, description }));

const toMemberItems = (rows: readonly SitemapRow[]): SitemapItem[] =>
  rows.map(([title, path, description]) => ({
    title,
    href: `/member/${path}`,
    description: `${description}（要ログイン）`,
  }));

const sitemapData: SitemapSection[] = [
  {
    title: 'メインメニュー',
    items: toItems([
      ['ホーム', '/', 'トップページへ戻ります'],
      ['団地の特長', '/features', 'かわつる三芳野団地の魅力をご紹介します'],
      ['コミュニティ', '/community', '団地内のコミュニティ活動について'],
      ['共有施設・サービス', '/facilities', '集会所や公園などの施設案内'],
      ['周辺施設', '/surrounding', '団地周辺のスーパーや病院などの施設情報'],
      ['アクセス', '/access', '団地への交通アクセス'],
    ]),
  },
  {
    title: '組合員専用ページ',
    // パスは /member/ の下、説明の終わりには「（要ログイン）」を付ける
    items: toMemberItems([
      ['お知らせ', 'announcements', '組合員向けのお知らせ一覧'],
      ['グリーンウェルネス', 'green-wellness', '管理規約のダウンロード'],
      ['回覧板・配布資料', 'circulars', '回覧板や配布資料を閲覧'],
      ['会議情報・議事録', 'minutes', '総会や班長会などの会議情報・議事録'],
      ['各種申請', 'applications', '各種申請書のダウンロード'],
      ['イベント予定', 'events', '団地内のイベントスケジュール'],
      ['団地運営', 'management', '管理組合の活動や組織について'],
    ]),
  },
  {
    title: 'その他',
    items: toItems([
      ['お問い合わせ', '/contact', 'ご質問・ご相談はこちらから'],
      ['プライバシーポリシー', '/privacy', '個人情報の取り扱いについて'],
      ['サイトマップ', '/sitemap', 'このページです'],
    ]),
  },
];

export default function SitemapPage() {
  const isMemberSection = (title: string) => title === '組合員専用ページ';

  return (
    <div className="bg-white py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl font-serif">
            サイトマップ
          </h1>
          <p className="mt-4 text-lg leading-8 text-gray-600">
            かわつる三芳野団地ホームページの各ページをご案内します。
          </p>
        </div>

        <div className="mt-16 space-y-12">
          {sitemapData.map((section) => (
            <div
              key={section.title}
              className="bg-gray-50 rounded-2xl p-8 shadow-sm ring-1 ring-gray-900/5"
            >
              <div className="flex items-center mb-6">
                <h2 className="text-2xl font-bold leading-7 text-gray-900 border-b-2 border-green-700 pb-2 flex-1">
                  {section.title}
                </h2>
                {isMemberSection(section.title) && (
                  <span className="ml-4 px-3 py-1 text-xs font-semibold bg-green-100 text-green-900 rounded-full">
                    要ログイン
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {section.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group block bg-white rounded-lg p-4 hover:shadow-md transition-all border border-gray-200 hover:border-green-300"
                  >
                    <div className="flex items-start">
                      <div className="flex-shrink-0 mt-1">
                        <svg
                          className="w-5 h-5 text-green-700 group-hover:text-green-800"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 5l7 7-7 7"
                          />
                        </svg>
                      </div>
                      <div className="ml-3 flex-1">
                        <span className="text-base font-semibold text-gray-900 group-hover:text-green-800 transition-colors block">
                          {item.title}
                        </span>
                        {item.description && (
                          <p className="mt-1 text-sm text-gray-600 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
