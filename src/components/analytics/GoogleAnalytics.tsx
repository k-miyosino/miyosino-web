'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { pageGroup } from './pageGroup';

const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

/** ページを移ってから記録するまでの間（ミリ秒）。タイトルが新しいページのものに変わるのを待つ */
const PAGE_VIEW_DELAY = 300;

/**
 * サイトの中でページを移ったとき（パスが変わったとき）に、GA4 へ page_view を送る。
 * 最初に開いたページは、下の gtag('config') が送る
 */
function PageViewTracker({ pathname }: Readonly<{ pathname: string }>) {
  const lastPath = useRef(pathname);

  useEffect(() => {
    if (lastPath.current === pathname) return;
    const timer = window.setTimeout(() => {
      lastPath.current = pathname;
      const gtag = (window as unknown as { gtag?: (...a: unknown[]) => void })
        .gtag;
      gtag?.('event', 'page_view', {
        // 送らないと、最初に開いたページの URL のまま記録される。
        // ? より後ろ（認証トークンが入ることがある）は送らない
        page_location: window.location.origin + window.location.pathname,
        page_title: document.title,
        content_group: pageGroup(pathname),
      });
    }, PAGE_VIEW_DELAY);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}

/**
 * Loads gtag.js and configures GA4.
 */
export function GoogleAnalytics() {
  const pathname = usePathname();
  if (!measurementId) {
    return null;
  }

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
      />
      <Script id="ga-config" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          // ログイン直後のURLに含まれる認証トークンを計測対象から除外する
          var pageLocation = new URL(window.location.href);
          pageLocation.searchParams.delete('token');
          pageLocation.searchParams.delete('refresh_token');
          pageLocation.hash = '';
          gtag('config', '${measurementId}', {
            page_location: pageLocation.toString(),
            content_group: '${pageGroup(pathname)}',
          });
        `}
      </Script>
      <PageViewTracker pathname={pathname} />
    </>
  );
}
