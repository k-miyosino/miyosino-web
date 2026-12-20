import OpsPortalHome from '@/components/ops/OpsPortalHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('運用ダッシュボード');

// 運用ダッシュボード（組合運用ページの入口）。持っている役割のページへのカードを並べる
export default function OpsPortalPage() {
  return <OpsPortalHome />;
}
