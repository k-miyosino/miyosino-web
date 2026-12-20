import OpsDashboard from '@/components/member/ops/OpsDashboard';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('ホームページの運用');

// IT委員のページ「ホームページの運用」（以前の運用ダッシュボード /member/ops）。中身は ops Worker が管理者にだけ返す（OPS.md）
export default function OpsItPage() {
  return (
    <div className="max-w-7xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">ホームページの運用</h1>
      <OpsDashboard />
    </div>
  );
}
