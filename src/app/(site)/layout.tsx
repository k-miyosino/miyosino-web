import { Header, Footer } from '@/components';
import ChatWidgetGate from '@/components/member/ChatWidgetGate';

/**
 * ホームページ（公開ページと組合員専用ページ）の外枠。
 * 組合運用ページ（/ops/）は別の外枠（(ops)/ops/layout.tsx）なので、ここのヘッダー・フッター・チャット欄は出さない
 */
export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <Header />
      <main className="min-h-screen">{children}</main>
      <Footer />
      {/* ログインしているときだけ、どのページでも右下にチャットを出す */}
      <ChatWidgetGate />
    </>
  );
}
