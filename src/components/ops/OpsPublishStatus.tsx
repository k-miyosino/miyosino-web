'use client';

import Link from 'next/link';
import {
  DocumentDuplicateIcon,
  MegaphoneIcon,
  PlusIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import { fetchAnnouncements } from '@/repositories/kintone/announcementRepository';
import { fetchCirculars } from '@/repositories/kintone/circularRepository';
import { fetchMeetings } from '@/repositories/kintone/minuteRepository';
import { OperationId } from '@/shared/permissions/opsOperations';
import type { OpsIcon } from './opsMenu';
import {
  PublishRow,
  announcementRows,
  circularRows,
  meetingRows,
} from './publishStatus';
import { Loaded } from './useDashboardStatus';

export interface PublishSource {
  title: string;
  icon: OpsIcon;
  /** 登録に使う操作。使えない人には「登録する」を出さない */
  operation: OperationId;
  href: string;
  load: () => Promise<PublishRow[]>;
}

export const ANNOUNCEMENT_SOURCE: PublishSource = {
  title: 'お知らせ',
  icon: MegaphoneIcon,
  operation: 'announcements',
  href: '/ops/notice',
  load: () => fetchAnnouncements().then(announcementRows),
};
export const CIRCULAR_SOURCE: PublishSource = {
  title: '配布資料',
  icon: DocumentDuplicateIcon,
  operation: 'circulars',
  href: '/ops/publish',
  load: () => fetchCirculars().then(circularRows),
};
export const MEETING_SOURCE: PublishSource = {
  title: '会議情報',
  icon: UserGroupIcon,
  operation: 'minutes',
  href: '/ops/publish',
  load: () => fetchMeetings().then((items) => meetingRows(items, new Date())),
};

export interface PublishState extends Loaded<PublishRow[]> {
  source: PublishSource;
}

/**
 * 発信の状況: 組合員専用ページに出ているものを、種類ごとに新しい順に出す。
 * 組合員専用ページと同じ API を読むので、ここに出ていれば組合員にも見えている
 */
export default function OpsPublishStatus({
  states,
  can,
}: Readonly<{
  states: readonly PublishState[];
  can: (id: OperationId) => boolean;
}>) {
  return (
    <div data-ops-theme="publish" className="grid gap-4 xl:grid-cols-3">
      {states.map((state) => (
        <StatusCard
          key={state.source.title}
          state={state}
          canRegister={can(state.source.operation)}
        />
      ))}
    </div>
  );
}

function StatusCard({
  state: {
    source: { title, icon: Icon, href },
    data: rows,
    message,
  },
  canRegister,
}: Readonly<{ state: PublishState; canRegister: boolean }>) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 bg-white border border-slate-300 rounded-2xl p-4"
    >
      <div className="flex items-center gap-3 min-h-12">
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center justify-center w-10 h-10 rounded-xl bg-ops-soft text-ops"
        >
          <Icon className="w-6 h-6" />
        </span>
        <h3 className="flex-1 text-lg font-bold text-gray-900">{title}</h3>
        {canRegister && (
          <Link
            href={href}
            className="inline-flex items-center gap-1 min-h-12 px-3 rounded-xl border-2 border-ops text-ops-strong hover:bg-ops-soft text-base font-bold"
          >
            <PlusIcon className="w-5 h-5" aria-hidden="true" />
            登録する
          </Link>
        )}
      </div>
      {message && <p className="text-base text-gray-600">{message}</p>}
      {!message && !rows && (
        <p className="text-base text-gray-600">読み込み中...</p>
      )}
      {rows?.length === 0 && (
        <p className="text-base text-gray-600">まだありません</p>
      )}
      {rows && rows.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.id} className="py-2">
              <p className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                {row.date}
                {row.note && (
                  <span
                    className={`rounded px-2 py-0.5 ${row.pending ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}
                  >
                    {row.note}
                  </span>
                )}
              </p>
              <p className="text-base text-gray-900 break-words">{row.title}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
