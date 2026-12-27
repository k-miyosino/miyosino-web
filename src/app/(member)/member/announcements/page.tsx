'use client';

import { MemberPageTitle, AnnouncementsContent } from '@/components/member';

export default function AnnouncementsPage() {
  return (
    <>
      <MemberPageTitle
        href="/member/announcements"
        description="組合員向けのお知らせを全て確認できます"
      />
      <AnnouncementsContent />
    </>
  );
}
