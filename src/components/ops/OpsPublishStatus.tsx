'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchAnnouncements } from '@/repositories/kintone/announcementRepository';
import { fetchCirculars } from '@/repositories/kintone/circularRepository';
import { fetchMeetings } from '@/repositories/kintone/minuteRepository';
import { OperationId } from '@/shared/permissions/opsOperations';
import {
  PublishRow,
  announcementRows,
  circularRows,
  meetingRows,
} from './publishStatus';

interface Source {
  title: string;
  /** 登録に使う操作。使えない人には「登録する」を出さない */
  operation: OperationId;
  href: string;
  load: () => Promise<PublishRow[]>;
}

const SOURCES: readonly Source[] = [
  {
    title: 'お知らせ',
    operation: 'announcements',
    href: '/ops/notice',
    load: () => fetchAnnouncements().then(announcementRows),
  },
  {
    title: '配布資料',
    operation: 'circulars',
    href: '/ops/publish',
    load: () => fetchCirculars().then(circularRows),
  },
  {
    title: '会議情報',
    operation: 'minutes',
    href: '/ops/publish',
    load: () => fetchMeetings().then((items) => meetingRows(items, new Date())),
  },
];

/**
 * 発信の状況: 組合員専用ページに出ているものを、種類ごとに新しい順に出す。
 * 組合員専用ページと同じ API を読むので、ここに出ていれば組合員にも見えている
 */
export default function OpsPublishStatus({
  can,
}: Readonly<{ can: (id: OperationId) => boolean }>) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {SOURCES.map((source) => (
        <StatusCard
          key={source.title}
          source={source}
          canRegister={can(source.operation)}
        />
      ))}
    </div>
  );
}

function StatusCard({
  source: { title, href, load },
  canRegister,
}: Readonly<{ source: Source; canRegister: boolean }>) {
  const [rows, setRows] = useState<PublishRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((next) => {
        if (!cancelled) setRows(next);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 bg-white border border-slate-200 rounded-2xl p-5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold text-gray-900">{title}</h3>
        {canRegister && (
          <Link href={href} className="text-sm text-blue-700 underline">
            登録する
          </Link>
        )}
      </div>
      {failed && (
        <p className="text-base text-gray-600">読み込めませんでした</p>
      )}
      {!failed && !rows && (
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
