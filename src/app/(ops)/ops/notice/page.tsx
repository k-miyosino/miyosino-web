import OpsNoticeHome from '@/components/ops/OpsNoticeHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('お知らせを出す');

// お知らせを出す（事務員・広報委員）。中身は koho Worker が、使える役割の人にだけ返す（OPS-PORTAL.md 2-4）
export default function OpsNoticePage() {
  return (
    <div className="max-w-6xl">
      <h1 className="sr-only">お知らせを出す</h1>
      <OpsNoticeHome />
    </div>
  );
}
