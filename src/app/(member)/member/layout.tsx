import { Metadata } from 'next';
import MemberShell from '@/components/member/MemberShell';

export const metadata: Metadata = {
  title: '組合員専用ページ | かわつる三芳野団地',
  description:
    'かわつる三芳野団地の組合員専用ページです。組合員向けの情報やサービスをご利用いただけます。',
};

/**
 * 組合員専用ページ（/member/）の外枠。公開ページのヘッダー・フッターは出さず、組合員用のバーとメニューを出す。
 * 組合運用ページへ移した古い URL（/member/office など）は、転送だけなので (site) に残している
 */
export default function MemberLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <MemberShell>{children}</MemberShell>;
}
