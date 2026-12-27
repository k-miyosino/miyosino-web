import OpsPublishHome from '@/components/ops/OpsPublishHome';
import OpsPageTitle from '@/components/ops/OpsPageTitle';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('組合員への発信');

// お知らせと、会議情報・配布資料・イベントなどを kintone で登録する（事務員・広報委員。OPS-PORTAL.md 2-4）
export default function OpsPublishPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <OpsPageTitle href="/ops/publish" />
      <OpsPublishHome />
    </div>
  );
}
