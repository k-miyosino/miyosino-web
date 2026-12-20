import OpsShell from '@/components/ops/OpsShell';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata();

// 組合運用ページ（/ops/）の外枠。ホームページのヘッダー・フッター・チャット欄は出さない（OPS-PORTAL.md 3-1）
export default function OpsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <OpsShell>{children}</OpsShell>;
}
