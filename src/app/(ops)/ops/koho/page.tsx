import KohoHome from '@/components/member/koho/KohoHome';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('広報委員');

// 広報委員のページ（以前の広報ページ /member/koho）。中身は koho Worker が広報委員にだけ返す（KOHO.md）
export default function OpsKohoPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">広報委員</h1>
      <KohoHome />
    </div>
  );
}
