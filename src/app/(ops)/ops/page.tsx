import OpsPortalHome from '@/components/ops/OpsPortalHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('ダッシュボード');

// ダッシュボード（組合運用ページの入口）。発信の状況・自動登録の結果・アクセス解析を出す
export default function OpsPortalPage() {
  return <OpsPortalHome />;
}
