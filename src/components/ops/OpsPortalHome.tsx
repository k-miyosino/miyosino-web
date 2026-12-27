'use client';

import { ReactNode, useSyncExternalStore } from 'react';
import { MemberIdentityCard } from '@/components/member/MemberMenu';
import { OperationId } from '@/shared/permissions/opsOperations';
import { getTokenUserName } from '@/shared/utils/auth';
import OpsAnalytics from './OpsAnalytics';
import OpsImportStatus from './OpsImportStatus';
import OpsPublishStatus from './OpsPublishStatus';
import { currentOperations, currentRoleLabels } from './opsMenu';

// 役割と名前は JWT から読む。サーバーで書き出すとき（localStorage がない）は何も持っていないとみなす
const subscribe = () => () => {};
const readOperations = () => currentOperations().join(',');
const readRoles = () => currentRoleLabels().join('・');
const nothing = () => '';

/**
 * ダッシュボード（/ops/）。メニューは左にあるので、ここには今の状況だけを出す（OPS-PORTAL.md 3-3）:
 * 発信の状況・自動登録の結果・アクセス解析。それぞれ、見られる役割の人にだけ出す。
 * 役割がない人には、外枠（OpsShell）が案内を出すので、ここには来ない
 */
export default function OpsPortalHome() {
  const operationIds = useSyncExternalStore(subscribe, readOperations, nothing);
  const role = useSyncExternalStore(subscribe, readRoles, nothing);
  const userName = useSyncExternalStore(
    subscribe,
    getTokenUserName,
    () => null
  );
  const can = (id: OperationId) => operationIds.split(',').includes(id);

  return (
    <div className="max-w-6xl space-y-8">
      <h1 className="text-2xl font-bold text-gray-900">ダッシュボード</h1>
      {userName && <MemberIdentityCard name={userName} role={role} />}
      {can('publishStatus') && (
        <Section
          title="発信の状況"
          description="組合員専用ページに出ているものの、新しい順です"
        >
          <OpsPublishStatus can={can} />
        </Section>
      )}
      {can('importLog') && (
        <Section
          title="自動登録の結果"
          description="NAS のフォルダに置いた配布資料・会議情報を、kintone に登録した結果です"
        >
          <OpsImportStatus />
        </Section>
      )}
      {can('analytics') && (
        <Section title="アクセス解析">
          <OpsAnalytics />
        </Section>
      )}
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: Readonly<{ title: string; description?: string; children: ReactNode }>) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-xl font-bold text-gray-800">{title}</h2>
        {description && (
          <p className="text-base text-gray-600">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}
