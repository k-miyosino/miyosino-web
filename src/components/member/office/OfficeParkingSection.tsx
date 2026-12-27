'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  fetchOfficeParking,
  fetchOfficeUnits,
  officeLoadErrorMessage,
} from '@/repositories/office/officeRepository';
import { OfficeParkingList, OfficeUnit } from '@/types/office';
import BuildingPicker from './BuildingPicker';
import RoomButtons from './RoomButtons';
import {
  EMPTY_PARKING_QUERY,
  ParkingListState,
  ParkingQuery,
  filterParkings,
  formatPeriod,
  formatYen,
  groupUnitsByBuilding,
  personName,
  parkingQueryLabel,
  parkingStateLabel,
  searchParkings,
} from './officeUnits';

interface Props {
  /** 住戸の詳細を開く */
  onOpenUnit: (propertyName: string) => void;
  /** 一覧の出し方（終わった契約も出すか・絞り込みの条件） */
  list: ParkingListState;
  onListChange: (list: ParkingListState) => void;
}

/**
 * 駐車場の契約の一覧（事務員専用ページ。見るだけ）。
 * 既定は今日続いている契約だけ。「終わった契約も出す」で、終わったもの・無効のものも並べる。
 * 号棟（配置図）・部屋（ボタン）・契約者の氏名で絞り込める
 */
export default function OfficeParkingSection({
  onOpenUnit,
  list,
  onListChange,
}: Readonly<Props>) {
  const { filter, query } = list;
  const setQuery = (next: ParkingQuery) =>
    onListChange({ ...list, query: next });
  const [data, setData] = useState<OfficeParkingList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [units, setUnits] = useState<OfficeUnit[]>([]);

  useEffect(() => {
    Promise.all([fetchOfficeParking(), fetchOfficeUnits()])
      .then(([parking, office]) => {
        setData(parking);
        setUnits(office.units);
      })
      .catch((e: unknown) =>
        setError(
          officeLoadErrorMessage(
            e,
            '駐車場の契約を読み込めませんでした。時間をおいて、もう一度開いてください。'
          )
        )
      );
  }, []);

  const shown = useMemo(
    () => (data ? filterParkings(data.parkings, filter) : []),
    [data, filter]
  );
  const rows = useMemo(() => searchParkings(shown, query), [shown, query]);
  const groups = useMemo(() => groupUnitsByBuilding(units), [units]);
  // いま出している契約のある住戸だけを押せるようにする
  const contracted = useMemo(
    () => new Set(shown.map((p) => p.propertyName)),
    [shown]
  );
  const buildings = groups
    .filter((g) => g.units.some((u) => contracted.has(u.name)))
    .map((g) => g.building);
  const building = groups.find((g) => g.building === query.building);
  const selectedUnit = building?.units.find((u) => u.room === query.room);
  const condition = parkingQueryLabel(query);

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
            onClick={() => onListChange({ ...list, filter: value })}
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

      <fieldset className="bg-gray-50 border border-gray-300 rounded-2xl p-4 flex flex-col gap-4 min-w-0">
        <legend className="px-2 text-lg font-bold">絞り込む</legend>
        <div className="flex flex-wrap items-center gap-4 min-h-12">
          <p className="text-lg" aria-live="polite">
            {condition ? (
              <>
                <span className="font-bold">{condition}</span> の契約:{' '}
                {rows.length} 件（全部で {shown.length} 件）
              </>
            ) : (
              `すべての契約 ${shown.length} 件を出しています。`
            )}
          </p>
          {condition && (
            <button
              type="button"
              onClick={() => setQuery(EMPTY_PARKING_QUERY)}
              className="min-h-12 px-4 rounded-lg border-2 border-gray-300 bg-white text-lg font-bold hover:border-blue-700"
            >
              絞り込みをやめる
            </button>
          )}
        </div>
        <div className="grid gap-5 xl:grid-cols-2 items-start">
          <BuildingPicker
            buildings={buildings}
            selected={query.building || null}
            onSelect={(building) =>
              setQuery({
                ...query,
                building: building === query.building ? '' : building,
                room: '',
              })
            }
            unavailableNote="契約がない"
            showLabel
          />
          <div className="flex flex-col gap-5 min-w-0">
            <label className="flex flex-col gap-1 text-lg font-medium">
              契約者の氏名
              <input
                type="search"
                value={query.name}
                onChange={(e) => setQuery({ ...query, name: e.target.value })}
                placeholder="例: 田中"
                className="min-h-12 w-full max-w-sm px-3 rounded-lg border-2 border-gray-300 bg-white text-lg font-normal"
              />
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-lg font-medium">部屋番号</span>
              {building ? (
                <>
                  <RoomButtons
                    building={building.building}
                    units={building.units}
                    value={selectedUnit?.name ?? ''}
                    onChange={(unit) =>
                      setQuery({
                        ...query,
                        room: unit.room === query.room ? '' : unit.room,
                      })
                    }
                    selectable={(unit) => contracted.has(unit.name)}
                  />
                  <p className="text-base text-gray-600">
                    灰色の部屋には契約がありません。選んだ部屋をもう一度押すと、
                    {building.building}号棟のすべてに戻ります。
                  </p>
                </>
              ) : (
                <p className="text-base text-gray-600">
                  配置図の棟を押すと、部屋を選べます。
                </p>
              )}
            </div>
          </div>
        </div>
      </fieldset>

      {rows.length === 0 ? (
        <p className="text-lg text-gray-600">
          {condition ? '条件に合う契約はありません。' : '契約はありません。'}
        </p>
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
                    {personName(p.member, p.propertyName, p.fullName)}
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
