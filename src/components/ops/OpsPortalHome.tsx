'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { MemberIdentityCard } from '@/components/member/MemberMenu';
import { getTokenUserName } from '@/shared/utils/auth';
import OpsOperations from './OpsOperations';
import { OPS_ROLES, currentOperations, currentOpsRoles } from './opsRoles';
import {
  OPERATION_ROLES,
  OperationId,
} from '@/shared/permissions/opsOperations';

// 役割と名前は JWT から読む。サーバーで書き出すとき（localStorage がない）は何も持っていないとみなす
const subscribe = () => () => {};
const readRoleIds = () =>
  currentOpsRoles()
    .map((role) => role.id)
    .join(',');
const readOperationIds = () => currentOperations().join(',');
const nothing = () => '';
const ALL_OPERATIONS = Object.keys(OPERATION_ROLES) as OperationId[];

/**
 * 運用ダッシュボード（/ops/）。ログイン中の人と、使える操作、持っている役割のページへのカードを並べる
 * （OPS-PORTAL.md 2-4・3-3）。操作をこの画面に移し終えるまで、残りは役割のページから使う。
 * 役割がない人には、外枠（OpsShell）が案内を出すので、ここには来ない
 */
export default function OpsPortalHome() {
  const roleIds = useSyncExternalStore(subscribe, readRoleIds, nothing);
  const operationIds = useSyncExternalStore(
    subscribe,
    readOperationIds,
    nothing
  );
  const userName = useSyncExternalStore(
    subscribe,
    getTokenUserName,
    () => null
  );
  const roles = OPS_ROLES.filter((role) =>
    roleIds.split(',').includes(role.id)
  );

  const operations = ALL_OPERATIONS.filter((id) =>
    operationIds.split(',').includes(id)
  );

  return (
    <div className="max-w-5xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">運用ダッシュボード</h1>
      {userName && (
        <MemberIdentityCard
          name={userName}
          role={roles.map((role) => role.label).join('・')}
        />
      )}
      {operations.length > 0 && <OpsOperations operations={operations} />}
      <h2 className="text-xl font-bold text-gray-700">役割ごとのページ</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {roles.map((role) => (
          <li key={role.id}>
            <Link
              href={role.href}
              className="flex h-full flex-col bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300 transition overflow-hidden"
            >
              {/* 見出しは役割の名前だけ。役割ごとの色で塗って見分けやすくする */}
              <span
                className={`${role.accent} px-5 py-4 text-xl font-bold text-white`}
              >
                {role.label}
              </span>
              <span className="flex flex-1 flex-col p-5">
                <span className="text-gray-700 flex-1">{role.description}</span>
                <span className="mt-4 font-medium text-slate-800">開く →</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
