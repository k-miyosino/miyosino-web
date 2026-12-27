'use client';

import {
  ManagementOverviewSection,
  OrganizationStructureSection,
  OrganizationCompositionSection,
  TableOfContents,
} from '@/components/management';
import { MemberPageTitle } from '@/components/member';

export default function ManagementPage() {
  return (
    <>
      <MemberPageTitle
        href="/member/management"
        description="かわつる三芳野団地における団地運営についてご紹介します"
      />

      <TableOfContents />

      <ManagementOverviewSection />
      <OrganizationStructureSection />
      <OrganizationCompositionSection />
    </>
  );
}
