import KohoHome from '@/components/member/koho/KohoHome';
import OpsPageTitle from '@/components/ops/OpsPageTitle';
import { opsPortalMetadata } from '@/shared/metadata';

export const metadata = opsPortalMetadata('ホームページの編集');

// ホームページの編集（広報委員が使う。以前の広報ページ /member/koho）。中身は koho Worker が広報委員にだけ返す（KOHO.md）
export default function OpsKohoPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <OpsPageTitle href="/ops/koho" />
      <KohoHome />
    </div>
  );
}
