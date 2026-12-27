'use client';

import { MemberPageTitle, ApplicationsContent } from '@/components/member';

export default function ApplicationsPage() {
  return (
    <>
      <MemberPageTitle
        href="/member/applications"
        description="各種申請書をダウンロードできます。提出は管理組合事務所の窓口で受け付けています"
      />
      <ApplicationsContent />
    </>
  );
}
