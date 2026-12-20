'use client';

import { useState } from 'react';
import { KohoNotice } from '@/types/koho';

/** LINE の状態の表示 */
export function noticeStatusLabel(notice: KohoNotice): string {
  switch (notice.status) {
    case 'sent':
      return `LINE で送った（約 ${notice.recipients ?? '?'} 人${notice.imageCount ? `・画像 ${notice.imageCount} 枚` : ''}）`;
    case 'skipped':
      return 'LINE では送っていない';
    case 'pending':
      return 'LINE はまだ送っていない';
    case 'sending':
      return 'LINE に送れたか分からない';
    case 'failed':
      return 'LINE で送れなかった';
  }
}

/** 押すと LINE で送るボタンの文字（送れないなら null） */
export function sendButtonLabel(notice: KohoNotice): string | null {
  if (notice.status === 'skipped' || notice.status === 'pending')
    return 'LINE で知らせる';
  if (notice.status === 'failed' || notice.status === 'sending')
    return 'LINE で送り直す';
  return null;
}

const STATUS_STYLE: Record<KohoNotice['status'], string> = {
  sent: 'bg-green-100 text-green-900',
  skipped: 'bg-gray-100 text-gray-700',
  pending: 'bg-gray-100 text-gray-700',
  sending: 'bg-amber-100 text-amber-900',
  failed: 'bg-red-100 text-red-900',
};

/** D1 の日時（UTC）を日本時間で出す */
function jst(sqlTime: string): string {
  const at = new Date(`${sqlTime.replace(' ', 'T')}Z`);
  if (Number.isNaN(at.getTime())) return sqlTime;
  return at.toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * 広報ページから出したお知らせと、LINE で送ったかどうか。送っていないものは、ここから LINE で送れる。
 * lineEnabled が false なら、LINE の状態・エラー・送るボタンを出さない（LINE.md 11 章）
 */
export default function KohoNoticeList({
  notices,
  onSendLine,
  lineEnabled = true,
}: {
  notices: KohoNotice[];
  onSendLine: (id: number) => Promise<void>;
  lineEnabled?: boolean;
}) {
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [sendingId, setSendingId] = useState<number | null>(null);

  if (notices.length === 0) {
    return (
      <p className="text-base text-gray-600">
        ここから出したお知らせは、まだありません。
      </p>
    );
  }

  const send = async (id: number) => {
    setSendingId(id);
    try {
      await onSendLine(id);
    } finally {
      setSendingId(null);
      setConfirmId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xl font-bold">ここから出したお知らせ</h3>
      <ul className="flex flex-col gap-3">
        {notices.map((n) => {
          const label = lineEnabled ? sendButtonLabel(n) : null;
          return (
            <li
              key={n.id}
              className="bg-white border border-gray-300 rounded-2xl p-4 flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                {lineEnabled && (
                  <span
                    className={`inline-block rounded-md px-2 py-0.5 text-sm font-bold ${STATUS_STYLE[n.status]}`}
                  >
                    {noticeStatusLabel(n)}
                  </span>
                )}
                <span className="text-sm text-gray-600">
                  {jst(n.createdAt)}・{n.postedBy}
                  {lineEnabled &&
                    n.sentBy &&
                    n.sentBy !== n.postedBy &&
                    `（LINE: ${n.sentBy}）`}
                </span>
              </div>
              <p className="text-lg font-bold">
                {n.title}
                <span className="ml-2 text-base font-normal text-gray-600">
                  {n.importance}
                </span>
              </p>
              {lineEnabled && n.error && n.status !== 'sent' && (
                <p className="text-base text-red-800">{n.error}</p>
              )}
              {label &&
                (confirmId === n.id ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-base font-bold text-red-800">
                      友だち全員に送ります。取り消せません。
                    </span>
                    <button
                      type="button"
                      onClick={() => send(n.id)}
                      disabled={sendingId !== null}
                      className="min-h-12 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-lg font-bold disabled:opacity-50"
                    >
                      {sendingId === n.id ? '送っています...' : '送る'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      disabled={sendingId !== null}
                      className="min-h-12 px-5 rounded-xl border-2 border-gray-500 bg-white text-lg font-bold"
                    >
                      やめる
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(n.id)}
                    className="self-start min-h-12 px-5 rounded-xl border-2 border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-lg font-bold"
                  >
                    {label}
                  </button>
                ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
