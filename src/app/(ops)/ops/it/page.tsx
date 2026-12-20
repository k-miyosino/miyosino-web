import OpsDashboard from '@/components/member/ops/OpsDashboard';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('IT委員');

// IT委員のページ。今は「ホームページの運用」（以前の運用ダッシュボード /member/ops）だけ。
// kintone のユーザーの管理など、IT委員の仕事が増えたら、ここに節を足す（OPS-PORTAL.md 2 章）。
// ホームページの運用の中身は ops Worker が管理者にだけ返す（OPS.md）
export default function OpsItPage() {
  return (
    <div className="max-w-7xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">IT委員</h1>
      <section aria-labelledby="ops-it-site" className="space-y-4">
        <h2 id="ops-it-site" className="text-xl font-bold text-gray-900">
          ホームページの運用
        </h2>
        <OpsDashboard />
      </section>
    </div>
  );
}
