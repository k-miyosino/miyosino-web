import OfficeHome from '@/components/member/office/OfficeHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('事務員');

// 事務員のページ（以前の事務員専用ページ /member/office）。中身は office Worker が事務員にだけ返す（OFFICE.md）
export default function OpsOfficePage() {
  return (
    <div className="max-w-6xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">事務員</h1>
      <OfficeHome />
    </div>
  );
}
