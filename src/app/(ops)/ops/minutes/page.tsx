import OpsMinutesHome from '@/components/ops/register/OpsMinutesHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('会議情報の登録');

// 会議情報の登録（事務員・広報委員）。中身は koho Worker が、使える役割の人にだけ返す（OPS-PORTAL.md 2-6）
export default function OpsMinutesPage() {
  return (
    <div className="max-w-6xl">
      <OpsMinutesHome />
    </div>
  );
}
