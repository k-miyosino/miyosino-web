'use client';

import { ReactNode } from 'react';
import { ChartBarIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline';
import { GroupTitle } from '@/components/member/MemberMenu';
import { OperationId } from '@/shared/permissions/opsOperations';
import { importAttention, publishAttention } from './attention';
import OpsAnalytics from './OpsAnalytics';
import OpsAttention from './OpsAttention';
import OpsPageTitle from './OpsPageTitle';
import OpsPublishStatus, {
  ANNOUNCEMENT_SOURCE,
  CIRCULAR_SOURCE,
  MEETING_SOURCE,
  PublishState,
} from './OpsPublishStatus';
import type { OpsIcon } from './opsMenu';
import { useImportLog, usePublishRows } from './useDashboardStatus';
import { useCan } from './useOperations';

/**
 * ダッシュボード（/ops/）。メニューは左にあるので、ここには今の状況だけを出す（OPS-PORTAL.md 3-3）:
 * 確かめてほしいこと・発信の状況・アクセス解析。それぞれ、見られる役割の人にだけ出す。
 * 役割がない人には、外枠（OpsShell）が案内を出すので、ここには来ない
 */
export default function OpsPortalHome() {
  const can = useCan();

  return (
    <div className="max-w-6xl space-y-8">
      <OpsPageTitle href="/ops" />
      {can('publishStatus') && (
        <Status can={can} showImport={can('importLog')} />
      )}
      {can('analytics') && (
        <Section title="アクセス解析" icon={ChartBarIcon}>
          <OpsAnalytics />
        </Section>
      )}
    </div>
  );
}

/**
 * 確かめてほしいことは、発信の状況と自動登録の記録の両方から集めるので、ここでまとめて読む。
 * 自動登録の結果そのものは「組合員への発信」に出す（OpsPublishHome）
 */
function Status({
  can,
  showImport,
}: Readonly<{ can: (id: OperationId) => boolean; showImport: boolean }>) {
  const announcements = usePublishRows(ANNOUNCEMENT_SOURCE.load);
  const circulars = usePublishRows(CIRCULAR_SOURCE.load);
  const meetings = usePublishRows(MEETING_SOURCE.load);
  const importLog = useImportLog(showImport);
  const states: PublishState[] = [
    { source: ANNOUNCEMENT_SOURCE, ...announcements },
    { source: CIRCULAR_SOURCE, ...circulars },
    { source: MEETING_SOURCE, ...meetings },
  ];
  const items = [
    ...(importLog.data
      ? importAttention(
          importLog.data,
          new Date(),
          can('circulars') ? '/ops/publish' : null
        )
      : []),
    ...states.flatMap(({ source, data }) =>
      publishAttention(
        source.title,
        data ?? [],
        can(source.operation) ? source.href : null
      )
    ),
  ];
  const complete =
    states.every((state) => state.data) &&
    (!showImport || importLog.data !== null);

  return (
    <>
      <OpsAttention items={items} complete={complete} />
      <Section
        title="発信の状況"
        icon={PaperAirplaneIcon}
        description="組合員専用ページに出ているものの、新しい順です"
      >
        <OpsPublishStatus states={states} can={can} />
      </Section>
    </>
  );
}

function Section({
  title,
  icon,
  description,
  children,
}: Readonly<{
  title: string;
  icon: OpsIcon;
  description?: string;
  children: ReactNode;
}>) {
  return (
    <section className="space-y-3">
      <div>
        <GroupTitle icon={icon}>{title}</GroupTitle>
        {description && (
          <p className="text-base text-gray-600 mt-1">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}
