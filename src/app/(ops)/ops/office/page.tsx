import OfficeHome from '@/components/member/office/OfficeHome';
import OpsPageTitle from '@/components/ops/OpsPageTitle';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('台帳の管理');

// 台帳の管理（事務員が使う。以前の事務員専用ページ /member/office）。中身は office Worker が事務員にだけ返す（OFFICE.md）
export default function OpsOfficePage() {
  return (
    <div className="max-w-6xl space-y-6">
      <OpsPageTitle href="/ops/office" />
      <OfficeHome />
    </div>
  );
}
