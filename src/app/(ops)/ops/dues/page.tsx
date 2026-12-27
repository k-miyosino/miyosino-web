import OpsDuesHome from '@/components/ops/dues/OpsDuesHome';
import OpsPageTitle from '@/components/ops/OpsPageTitle';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('引落の状況');

// 管理費・修繕積立費・駐車場代の請求と入金、未入金の住戸を見る（事務員だけ。OPS-PORTAL.md 2-2）
export default function OpsDuesPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <OpsPageTitle href="/ops/dues" />
      <OpsDuesHome />
    </div>
  );
}
