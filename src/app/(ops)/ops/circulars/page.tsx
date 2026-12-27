import OpsCircularsHome from '@/components/ops/register/OpsCircularsHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('回覧板・配布資料の登録');

// 回覧板・配布資料の登録（事務員・広報委員）。中身は koho Worker が、使える役割の人にだけ返す（OPS-PORTAL.md 2-6）
export default function OpsCircularsPage() {
  return (
    <div className="max-w-6xl">
      <OpsCircularsHome />
    </div>
  );
}
