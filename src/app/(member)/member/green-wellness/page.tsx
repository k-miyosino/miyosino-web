'use client';

import { MemberPageTitle, GreenWellnessContent } from '@/components/member';

export default function GreenWellnessPage() {
  return (
    <>
      <MemberPageTitle
        href="/member/green-wellness"
        description="管理規約などの資料をダウンロードできます"
      />
      <GreenWellnessContent />
    </>
  );
}
