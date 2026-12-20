'use client';

import { useEffect, useState } from 'react';
import { isKohoMember } from '@/shared/utils/auth';
import {
  KohoForbiddenError,
  fetchAnnouncementNotices,
  fetchKohoLinks,
  fetchKohoRequests,
} from '@/repositories/koho/kohoRepository';
import { KohoLinks, KohoNotice } from '@/types/koho';
import { LINE_NOTICE_ENABLED } from '@/shared/constants/features';
import { MenuCard, MenuGroup } from '../MemberMenu';
import { groupKintoneApps } from './kohoMenu';
import {
  KintoneAppCard,
  KohoMemberDocs,
  KohoSiteContent,
} from './KohoMenuParts';
import KohoAnnouncementSection from './KohoAnnouncementSection';
import KohoRequestSection from './KohoRequestSection';

type View = 'home' | 'announce' | 'request' | 'site' | 'docs';

/** お知らせのカードに出す状態（LINE で送れていないものがあれば、その数。LINE を隠しているときは出さない） */
export function announceStatus(
  notices: KohoNotice[] | null,
  lineEnabled: boolean = LINE_NOTICE_ENABLED
): string | null {
  if (!notices || !lineEnabled) return null;
  const unsent = notices.filter(
    (n) => n.status === 'failed' || n.status === 'sending'
  ).length;
  return unsent > 0 ? `LINE で送れていないものが ${unsent} 件` : null;
}

/**
 * 広報ページ（KOHO.md 4・5 章、LINE.md）。
 * 事務員のページと同じく、トップにメニューを並べ、押すとその画面だけを出す。
 * メニューは道具（kintone・microCMS）ではなく、何を直すかで分ける（KOHO.md 4 章）:
 * 組合員に知らせる（よく使う。kintone のボタンをトップに直接出す）・ホームページの中身・組合員専用ページの資料。
 * ログイン中の人は、組合運用ページの上のバーに出すので、ここには出さない。
 * リンクの中身は koho Worker が広報委員にだけ返す
 */
export default function KohoHome() {
  const [links, setLinks] = useState<KohoLinks | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>('home');
  // メニューのカードに出す状態（読めなければ null のまま。トップの表示だけに使う）
  const [requestStatus, setRequestStatus] = useState<string | null>(null);
  const [noticeStatus, setNoticeStatus] = useState<string | null>(null);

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

  // トップを出すたびに読み直す（依頼やお知らせを出して戻ったときに、古い数を出さない）
  useEffect(() => {
    if (!links || view !== 'home') return;
    let cancelled = false;
    fetchKohoRequests()
      .then((data) => {
        if (!cancelled)
          setRequestStatus(`今月 ${data.used} / ${data.limit} 件`);
      })
      .catch(() => {
        if (!cancelled) setRequestStatus(null);
      });
    fetchAnnouncementNotices()
      .then((notices) => {
        if (!cancelled) setNoticeStatus(announceStatus(notices));
      })
      .catch(() => {
        if (!cancelled) setNoticeStatus(null);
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
  const apps = groupKintoneApps(links.kintone);

  if (view !== 'home') {
    return (
      <div className="flex flex-col gap-6 text-gray-900">
        <button
          type="button"
          onClick={() => open('home')}
          className="self-start text-lg font-medium text-blue-700 hover:text-blue-900 min-h-11"
        >
          ← メニューに戻る
        </button>
        {view === 'announce' && (
          <>
            <KohoAnnouncementSection />
            {apps.announcements && (
              // 出したお知らせを直す・消すときだけ kintone を開く。新しく出すのはこの画面から（承認を通すため）
              <div className="bg-gray-50 border border-gray-300 rounded-2xl p-6 flex flex-col gap-3">
                <h2 className="text-xl font-bold">
                  出したお知らせを直す・消す
                </h2>
                <p className="text-base text-gray-700">
                  kintone のお知らせの一覧を開きます。{apps.announcements.note}
                </p>
                <a
                  href={apps.announcements.listUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="self-start inline-flex items-center min-h-12 px-5 rounded-xl border-2 border-blue-700 text-blue-800 hover:bg-blue-50 text-lg font-bold"
                >
                  kintone のお知らせの一覧を開く
                </a>
              </div>
            )}
          </>
        )}
        {view === 'request' && <KohoRequestSection />}
        {view === 'site' && (
          <KohoSiteContent
            microcms={links.microcms}
            kintoneApps={apps.site}
            onOpenRequest={() => open('request')}
          />
        )}
        {view === 'docs' && <KohoMemberDocs apps={apps.memberDocs} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 text-gray-900">
      <MenuGroup title="組合員に知らせる（よく使う）">
        <MenuCard
          title="お知らせを出す"
          description={`組合員専用ページの「お知らせ」に出し、組合員の kintone に通知します。${LINE_NOTICE_ENABLED ? 'LINE でも知らせられます' : ''}`}
          status={noticeStatus}
          onClick={() => open('announce')}
        />
        {apps.frequent.map((app) => (
          <KintoneAppCard key={app.key} app={app} />
        ))}
      </MenuGroup>

      <MenuGroup title="ときどき直すもの">
        <MenuCard
          title="ホームページの中身を直す"
          description="トップや季節の写真、コミュニティ・共有施設の紹介、団地の歴史、周辺施設、各ページの文章"
          status={requestStatus}
          onClick={() => open('site')}
        />
        {apps.memberDocs.length > 0 && (
          <MenuCard
            title="組合員専用ページの資料"
            description={`${apps.memberDocs.map((app) => app.name).join('・')}（あまり変えないもの）`}
            onClick={() => open('docs')}
          />
        )}
      </MenuGroup>
    </div>
  );
}
