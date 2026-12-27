import OpsItHome from '@/components/ops/OpsItHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('システム管理');

// システム管理（以前のIT委員のページ）。仕事（ホームページの運用・kintone の管理・組合費収納管理アプリ）をタブで切り替える（OPS-PORTAL.md 2 章）。
// ホームページの運用の中身は ops Worker が管理者にだけ返す（OPS.md）
export default function OpsItPage() {
  return (
    <div className="max-w-7xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">システム管理</h1>
      <OpsItHome />
    </div>
  );
}
