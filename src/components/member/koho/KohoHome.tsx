'use client';

import { useEffect, useState } from 'react';
import { isKohoMember } from '@/shared/utils/auth';
import {
  KohoForbiddenError,
  fetchKohoLinks,
  fetchKohoRequests,
} from '@/repositories/koho/kohoRepository';
import { KohoLinks } from '@/types/koho';
import { groupKintoneApps } from './kohoMenu';
import { KohoSiteContent } from './KohoMenuParts';
import KohoRequestSection from './KohoRequestSection';

type View = 'site' | 'request';

/**
 * ホームページの編集（/ops/koho/。以前の広報委員のページ。KOHO.md 4・5 章）。
 * だれでも見られるページの写真・紹介・文章を直す。お知らせなどは、別のメニュー「組合員への発信」（OPS-PORTAL.md 2-4）。
 * リンクの中身は koho Worker が広報委員にだけ返す
 */
export default function KohoHome() {
  const [links, setLinks] = useState<KohoLinks | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>('site');
  // 「頼む」のところに出す今月の件数（読めなければ出さない）
  const [requestStatus, setRequestStatus] = useState<string | null>(null);

  useEffect(() => {
    Promise.resolve()
      .then(() => {
        if (!isKohoMember()) throw new KohoForbiddenError();
        return fetchKohoLinks();
      })
      .then(setLinks)
      .catch((e: unknown) => {
        setError(
          e instanceof KohoForbiddenError
            ? 'このページは広報委員だけが使えます。広報委員のアカウントでログインしてください。'
            : '読み込みに失敗しました。時間をおいて、もう一度開いてください。'
        );
      });
  }, []);

  // 頼む画面から戻るたびに読み直す（古い数を出さない）
  useEffect(() => {
    if (!links || view !== 'site') return;
    let cancelled = false;
    fetchKohoRequests()
      .then((data) => {
        if (!cancelled)
          setRequestStatus(`今月 ${data.used} / ${data.limit} 件`);
      })
      .catch(() => {
        if (!cancelled) setRequestStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [links, view]);

  if (error) {
    return (
      <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
        {error}
      </p>
    );
  }
  if (!links) {
    return <p className="text-lg text-gray-600">読み込み中...</p>;
  }

  const open = (next: View) => {
    setView(next);
    window.scrollTo({ top: 0 });
  };

  if (view === 'request') {
    return (
      <div className="flex flex-col gap-6 text-gray-900">
        <button
          type="button"
          onClick={() => open('site')}
          className="self-start text-lg font-medium text-blue-700 hover:text-blue-900 min-h-11"
        >
          ← ホームページの編集に戻る
        </button>
        <KohoRequestSection />
      </div>
    );
  }
  return (
    <div className="text-gray-900">
      {links.microcms && (
        <KohoSiteContent
          microcms={links.microcms}
          kintoneApps={groupKintoneApps(links.kintone).site}
          requestStatus={requestStatus}
          onOpenRequest={() => open('request')}
        />
      )}
    </div>
  );
}
