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
import { MemberIdentityCard, MenuCard, MenuGroup } from '../MemberMenu';
import KohoAnnouncementSection from './KohoAnnouncementSection';
import KohoRequestSection from './KohoRequestSection';

type View = 'home' | 'announce' | 'request' | 'links';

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
 * 事務員専用ページと同じく、トップに「ログイン中」のカードとメニューを並べ、押すとその画面だけを出す。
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
        {view === 'announce' && <KohoAnnouncementSection />}
        {view === 'request' && <KohoRequestSection />}
        {view === 'links' && (
          <KohoLinkList links={links} onOpenRequest={() => open('request')} />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 text-gray-900">
      <MemberIdentityCard name={links.me.name} role="広報委員" />

      <MenuGroup title="組合員に知らせる・頼む">
        <MenuCard
          title="お知らせを出す"
          description={`組合員専用ページの「お知らせ」に出し、組合員の kintone に通知します。${LINE_NOTICE_ENABLED ? 'LINE でも知らせられます' : ''}`}
          status={noticeStatus}
          onClick={() => open('announce')}
        />
        <MenuCard
          title="ページの文章を直してと頼む"
          description="アクセスの説明や団地の紹介など、ページの文章の直しを言葉で頼みます。システム管理者が確かめてから公開します"
          status={requestStatus}
          onClick={() => open('request')}
        />
      </MenuGroup>

      <MenuGroup title="自分で直す">
        <MenuCard
          title="kintone・microCMS を開く"
          description="お知らせ・回覧板・行事などの kintone のアプリと、写真や紹介の文章の microCMS を開きます"
          onClick={() => open('links')}
        />
      </MenuGroup>
    </div>
  );
}

/**
 * kintone のアプリと microCMS へのリンク。
 * どちらでも直せないもの（各ページの文章など）は、「ページの文章を直してと頼む」へ案内する
 */
function KohoLinkList({
  links,
  onOpenRequest,
}: Readonly<{ links: KohoLinks; onOpenRequest: () => void }>) {
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4" aria-labelledby="koho-kintone">
        <div className="flex flex-col gap-1">
          <h2 id="koho-kintone" className="text-2xl font-bold">
            kintone で直すもの
          </h2>
          <p className="text-base text-gray-600">
            ボタンを押すと kintone の画面が新しいタブで開きます。kintone
            に保存すると、ホームページにも出ます。
          </p>
        </div>
        <ul className="grid gap-4 md:grid-cols-2">
          {links.kintone.map((app) => (
            <li
              key={app.key}
              className="bg-white border border-gray-300 rounded-2xl p-6 flex flex-col gap-3"
            >
              <h3 className="text-xl font-bold">{app.name}</h3>
              <p className="text-base text-gray-700">{app.where}</p>
              {app.note && (
                <p className="text-base text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
                  {app.note}
                </p>
              )}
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
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="koho-microcms">
        <div className="flex flex-col gap-1">
          <h2 id="koho-microcms" className="text-2xl font-bold">
            microCMS で直すもの
          </h2>
          <p className="text-base text-gray-600">
            写真や紹介の文章は microCMS で直します。microCMS
            のアカウントがない人は、システム管理者に頼んでください。
          </p>
        </div>
        <div className="bg-white border border-gray-300 rounded-2xl p-6 flex flex-col gap-4">
          <ul className="flex flex-col gap-2 text-base sm:text-lg">
            {links.microcms.items.map((item) => (
              <li key={item.name}>
                <span className="font-bold">{item.name}</span>
                <span className="text-gray-600"> … {item.where}</span>
              </li>
            ))}
          </ul>
          <a
            href={links.microcms.url}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start inline-flex items-center min-h-12 px-5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-lg font-bold"
          >
            microCMS を開く
          </a>
        </div>
      </section>

      <section
        className="bg-gray-50 border border-gray-300 rounded-2xl p-6 flex flex-col gap-3"
        aria-labelledby="koho-not-here"
      >
        <h2 id="koho-not-here" className="text-xl font-bold">
          ここにないもの
        </h2>
        <p className="text-base sm:text-lg text-gray-700">
          各ページの文章（アクセスの説明・団地の紹介など）や、「コミュニティ」のページのいちばん上の見出しと説明文は、kintone
          や microCMS では直せません。
        </p>
        <button
          type="button"
          onClick={onOpenRequest}
          className="self-start inline-flex items-center min-h-12 px-5 rounded-xl border-2 border-blue-700 text-blue-800 hover:bg-blue-50 text-lg font-bold"
        >
          ページの文章を直してと頼む →
        </button>
      </section>
    </div>
  );
}
