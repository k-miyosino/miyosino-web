'use client';

import { useEffect, useMemo, useState } from 'react';
import { fetchOfficeParking } from '@/repositories/office/officeRepository';
import { OfficeParkingList } from '@/types/office';
import {
  ParkingFilter,
  filterParkings,
  formatPeriod,
  formatYen,
  memberName,
  parkingStateLabel,
} from './officeUnits';

interface Props {
  /** 住戸の詳細を開く */
  onOpenUnit: (propertyName: string) => void;
}

/**
 * 駐車場の契約の一覧（事務員専用ページ。見るだけ）。
 * 既定は今日続いている契約だけ。「終わった契約も出す」で、終わったもの・無効のものも並べる
 */
export default function OfficeParkingSection({ onOpenUnit }: Readonly<Props>) {
  const [data, setData] = useState<OfficeParkingList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ParkingFilter>('current');

  useEffect(() => {
    fetchOfficeParking()
      .then(setData)
      .catch(() =>
        setError(
          '駐車場の契約を読み込めませんでした。時間をおいて、もう一度開いてください。'
        )
      );
  }, []);

  const rows = useMemo(
    () => (data ? filterParkings(data.parkings, filter) : []),
    [data, filter]
  );

  if (error) {
    return (
      <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
        {error}
      </p>
    );
  }
  if (!data) {
    return <p className="text-lg text-gray-600">読み込み中...</p>;
  }
  if (!data.available) {
    return (
      <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
        駐車場の契約は、まだこの画面で読めるように設定されていません。管理者に頼んでください。
      </p>
    );
  }

  const currentCount = data.parkings.filter((p) => p.current).length;
  const currentTotal = data.parkings
    .filter((p) => p.current)
    .reduce((sum, p) => sum + (p.fee ?? 0), 0);

  return (
    <section className="flex flex-col gap-5 text-gray-900">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">駐車場の契約</h2>
        <p className="text-base text-gray-600">
          {data.date} の時点で契約中は {currentCount} 件、月額の合計は{' '}
          {formatYen(currentTotal)}{' '}
          です。住戸を押すと、その住戸の詳しい情報を開きます。
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="出す契約">
        {(
          [
            ['current', 'いま契約中のものだけ'],
            ['all', '終わった契約も出す'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`min-h-12 px-4 rounded-lg border-2 text-lg font-bold transition-colors ${
              filter === value
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'bg-white border-gray-300 text-gray-900 hover:border-blue-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-lg text-gray-600">契約はありません。</p>
      ) : (
        <div className="bg-white border border-gray-300 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-lg">
            <caption className="sr-only">駐車場の契約</caption>
            <thead className="bg-gray-100 text-base text-gray-700 whitespace-nowrap">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  住戸
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  契約者
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  期間
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  月額
                </th>
                {filter === 'all' && (
                  <th scope="col" className="px-4 py-3 font-medium">
                    いま
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr
                  key={p.id}
                  className={`border-t border-gray-200 ${p.current ? '' : 'text-gray-500'}`}
                >
                  <td className="px-4 py-3 whitespace-nowrap">
                    {p.propertyName ? (
                      <button
                        type="button"
                        onClick={() => onOpenUnit(p.propertyName)}
                        className="font-bold text-blue-700 hover:text-blue-900 underline min-h-11"
                      >
                        {p.propertyName}
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {memberName(p.member, p.propertyName)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatPeriod(p.startDate, p.endDate)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    {formatYen(p.fee)}
                  </td>
                  {filter === 'all' && (
                    <td className="px-4 py-3 whitespace-nowrap">
                      {parkingStateLabel(p, data.date)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
