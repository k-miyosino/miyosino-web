import OpsEventsHome from '@/components/ops/events/OpsEventsHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('予定のカレンダー');

// 予定の登録・編集・削除（事務員・広報委員）。中身は koho Worker が、使える役割の人にだけ返す（OPS-PORTAL.md 2-5）
export default function OpsEventsPage() {
  return (
    <div className="max-w-6xl">
      <OpsEventsHome />
    </div>
  );
}
