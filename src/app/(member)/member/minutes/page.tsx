'use client';

import { MemberPageTitle, MinutesContent } from '@/components/member';

export default function MinutesPage() {
  return (
    <>
      <MemberPageTitle
        href="/member/minutes"
        description="総会や班長会などの会議情報の参照、議事録、録音ファイルのダウンロードができます"
      />
      <MinutesContent />
    </>
  );
}
