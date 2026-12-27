import { Header, Footer } from '@/components';
import ChatWidgetGate from '@/components/member/ChatWidgetGate';

/**
 * 公開ページの外枠。組合員専用ページ（/member/）は別の外枠（(member)/member/layout.tsx）で、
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
