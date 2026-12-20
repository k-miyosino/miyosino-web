'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { MemberIdentityCard } from '@/components/member/MemberMenu';
import { getTokenUserName } from '@/shared/utils/auth';
import { OPS_ROLES, currentOpsRoles } from './opsRoles';

// 役割と名前は JWT から読む。サーバーで書き出すとき（localStorage がない）は何も持っていないとみなす
const subscribe = () => () => {};
const readRoleIds = () =>
  currentOpsRoles()
    .map((role) => role.id)
    .join(',');
const noRoles = () => '';

/**
 * 運用ダッシュボード（/ops/）。ログイン中の人と、持っている役割のページへのカードを並べる（OPS-PORTAL.md 3-3）。
 * 役割がない人には、外枠（OpsShell）が案内を出すので、ここには来ない
 */
export default function OpsPortalHome() {
  const roleIds = useSyncExternalStore(subscribe, readRoleIds, noRoles);
  const userName = useSyncExternalStore(
    subscribe,
    getTokenUserName,
    () => null
  );
  const roles = OPS_ROLES.filter((role) =>
    roleIds.split(',').includes(role.id)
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
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {roles.map((role) => (
          <li key={role.id}>
            <Link
              href={role.href}
              className="flex h-full flex-col bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300 transition overflow-hidden"
            >
              <span className={`${role.accent} h-2`} aria-hidden="true" />
              <span className="flex flex-1 flex-col p-5">
                <span className="text-sm text-gray-600">{role.label}</span>
                <span className="text-xl font-bold text-gray-900 mt-1">
                  {role.pageTitle}
                </span>
                <span className="text-gray-700 mt-3 flex-1">
                  {role.description}
                </span>
                <span className="mt-4 font-medium text-slate-800">開く →</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
