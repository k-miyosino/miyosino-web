'use client';

import { useEffect, useState } from 'react';
import { fetchMyParkingReservations } from '@/repositories/office/officeRepository';
import { MemberParkingReservation } from '@/types/office';
import { formatSpan } from './office/officeReservations';

/** 予約が終わったか（終了が今より前）。時刻は日本時間の 'YYYY-MM-DDTHH:00' */
export function isFinished(
  reservation: MemberParkingReservation,
  now: Date = new Date()
): boolean {
  const nowJst = new Date(now.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
  return reservation.end <= nowJst;
}

/** 今年でない予約には年を付ける（'2025年 '。今年なら空） */
export function yearPrefix(start: string, now: Date = new Date()): string {
  const year = start.slice(0, 4);
  const thisYear = new Date(now.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 4);
  return year === thisYear ? '' : `${year}年 `;
}

/** 予約の状態の札（取り消し・無料・受領済み・未収） */
function StatusBadge({
  reservation,
}: Readonly<{ reservation: MemberParkingReservation }>) {
  if (reservation.status !== '予約中') {
    return (
      <span className="px-2 py-0.5 rounded bg-gray-200 text-gray-700 text-sm">
        取り消し
      </span>
    );
  }
  if (reservation.amount === 0) {
    return (
      <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-sm">
        無料
      </span>
    );
  }
  if (reservation.payment === '受領済み') {
    return (
      <span className="px-2 py-0.5 rounded bg-green-100 text-green-800 text-sm">
        お支払い済み{reservation.paidOn ? `（${reservation.paidOn}）` : ''}
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded bg-yellow-100 text-yellow-900 text-sm">
      未払い
    </span>
  );
}

function ReservationItem({
  reservation,
}: Readonly<{ reservation: MemberParkingReservation }>) {
  const cancelled = reservation.status !== '予約中';
  return (
    <li
      className={`border border-gray-200 rounded-lg p-3 flex flex-col gap-1 ${
        cancelled ? 'bg-gray-50 text-gray-500' : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={`font-bold ${cancelled ? 'line-through' : ''}`}>
          {yearPrefix(reservation.start)}
          {formatSpan(reservation.start, reservation.end)}
        </span>
        <StatusBadge reservation={reservation} />
      </div>
      <div className="text-sm text-gray-700">
        {reservation.parkingName}
        {reservation.usage ? `（${reservation.usage}）` : ''}・料金{' '}
        {reservation.amount.toLocaleString('ja-JP')} 円
      </div>
    </li>
  );
}

/**
 * 組合員が見る、自分の来客用・臨時駐車場の予約（OFFICE.md 0-9-4-1）。
 * 予約・変更・取り消しは今までどおり事務所の窓口で受ける。ここは見るだけ。
 * 来客の氏名・車のナンバーは出さない（Worker も返さない）
 */
export default function MyParkingReservations() {
  const [reservations, setReservations] = useState<
    MemberParkingReservation[] | null
  >(null);
  const [error, setError] = useState(false);
  // 予約のアプリをまだ設定していない（Worker が available: false を返した）なら、欄ごと出さない
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    fetchMyParkingReservations()
      .then((list) => {
        if (list === null) setUnavailable(true);
        else setReservations(list);
      })
      .catch(() => setError(true));
  }, []);

  if (unavailable) return null;

  const upcoming = (reservations ?? []).filter((r) => !isFinished(r));
  const finished = (reservations ?? []).filter((r) => isFinished(r));

  return (
    <section className="bg-white rounded-lg shadow-md p-6">
      <h2 className="text-xl font-bold text-gray-900 mb-2">
        来客用・臨時駐車場の予約
      </h2>
      <p className="text-sm text-gray-600 mb-4">
        ログイン中のアカウント（住戸）が予約者になっている予約です。予約・変更・取り消しは、管理組合事務所の窓口で受け付けています。
      </p>
      {error && (
        <p className="bg-gray-50 rounded-lg p-4 text-sm text-gray-600">
          予約を読み込めませんでした。時間をおいて、もう一度開いてください。
        </p>
      )}
      {!error && reservations === null && (
        <p className="text-sm text-gray-500">読み込み中...</p>
      )}
      {reservations && reservations.length === 0 && (
        <p className="bg-gray-50 rounded-lg p-4 text-sm text-gray-600">
          この 1 年の予約はありません。
        </p>
      )}
      {upcoming.length > 0 && (
        <ul className="space-y-2" aria-label="これからの予約">
          {upcoming.map((r) => (
            <ReservationItem key={r.id} reservation={r} />
          ))}
        </ul>
      )}
      {reservations && reservations.length > 0 && upcoming.length === 0 && (
        <p className="text-sm text-gray-600">これからの予約はありません。</p>
      )}
      {finished.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-blue-700 text-sm min-h-11 flex items-center">
            終わった予約（{finished.length} 件。この 1 年）
          </summary>
          <ul className="space-y-2 mt-2">
            {finished.map((r) => (
              <ReservationItem key={r.id} reservation={r} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
