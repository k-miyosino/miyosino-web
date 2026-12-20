'use client';

import { useEffect, useState } from 'react';
import {
  fetchOfficeUnitDetail,
  officeLoadErrorMessage,
} from '@/repositories/office/officeRepository';
import { OfficeUnitDetail } from '@/types/office';
import OfficeRecordForm, { RecordMode } from './OfficeRecordForm';
import { canEditOwnership, canEditParking } from './officeRecords';
import {
  MISSING_MEMBER_NOTE,
  formatPeriod,
  formatYen,
  memberLabel,
  personName,
  parkingStateLabel,
} from './officeUnits';

interface Props {
  /** 物件名（'01-101'） */
  propertyName: string;
}

/**
 * 住戸の詳細（事務員専用ページ）。
 * いまの組合員と月額、所有の記録、その住戸の組合員の駐車場の契約を 1 画面に出す。
 * 駐車場の契約の登録・終了・修正と、所有の期間の修正は、ここのボタンから行う（OFFICE.md 0-7）
 */
export default function OfficeUnitDetailView({
  propertyName,
}: Readonly<Props>) {
  const [data, setData] = useState<OfficeUnitDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 登録・更新の入力を開いているとき、その内容
  const [mode, setMode] = useState<RecordMode | null>(null);
  // 台帳に反映したら増やして、詳細を読み直す
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    // 住戸を変えるときは、呼ぶ側が key を変えて作り直す（前の住戸の表示を残さない）
    let cancelled = false;
    fetchOfficeUnitDetail(propertyName)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setError(
            officeLoadErrorMessage(
              e,
              '住戸の情報を読み込めませんでした。時間をおいて、もう一度開いてください。'
            )
          );
      });
    return () => {
      cancelled = true;
    };
  }, [propertyName, reloadKey]);

  const open = (next: RecordMode) => {
    setMode(next);
    window.scrollTo({ top: 0 });
  };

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

  if (mode) {
    return (
      <OfficeRecordForm
        mode={mode}
        detail={data}
        onClose={(changed) => {
          setMode(null);
          if (changed) {
            setData(null);
            setReloadKey((k) => k + 1);
          }
        }}
      />
    );
  }

  const { unit, ownerships, parkings } = data;
  const owners = ownerships.filter((o) => o.current);
  const owner = owners.length === 1 ? owners[0] : null;
  // 月額は、いまの所有の記録にあればそれを、なければ M_物件の月額を出す
  const managementFee = owner?.managementFee ?? unit.managementFee;
  const repairReserveFee = owner?.repairReserveFee ?? unit.repairReserveFee;
  const currentParkings = parkings?.filter((p) => p.current) ?? [];
  const parkingTotal = currentParkings.reduce(
    (sum, p) => sum + (p.fee ?? 0),
    0
  );

  return (
    <section className="flex flex-col gap-6 text-gray-900">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">
          {unit.building}号棟 {unit.room}号室
          <span className="ml-3 text-lg font-normal text-gray-600">
            （{unit.name}）
          </span>
        </h2>
        <p className="text-base text-gray-600">
          {data.date}{' '}
          の時点の台帳です。駐車場の契約と所有の期間は、表の右のボタンから登録・修正できます。
        </p>
      </div>

      {owners.length > 1 && (
        <p className="bg-red-50 border border-red-300 text-red-900 rounded-lg p-4 text-base">
          今日の時点で所有中の記録が {owners.length}{' '}
          件あります。管理者に台帳の確認を頼んでください。
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="bg-white border-2 border-gray-300 rounded-2xl p-6 flex flex-col gap-2">
          <h3 className="text-base font-medium text-gray-600">いまの組合員</h3>
          {owner ? (
            <>
              <p className="text-2xl font-bold">
                {owner.member
                  ? `${personName(owner.member, unit.name, owner.fullName)} 様`
                  : '（名前が台帳にありません）'}
              </p>
              {owner.memberMissing && (
                <p className="text-base text-red-800">{MISSING_MEMBER_NOTE}</p>
              )}
              <p className="text-base text-gray-700">
                ログイン名 {owner.userCode || '（なし）'}
              </p>
              <p className="text-base text-gray-700">
                所有の開始日 {owner.startDate ?? '（なし）'}
              </p>
            </>
          ) : (
            <p className="text-xl text-gray-500">
              {owners.length === 0
                ? '所有中の組合員はいません'
                : '（確認が必要です）'}
            </p>
          )}
        </div>
        <div className="bg-white border-2 border-gray-300 rounded-2xl p-6 flex flex-col gap-2">
          <h3 className="text-base font-medium text-gray-600">毎月の金額</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-lg">
            <dt className="text-gray-700">管理費</dt>
            <dd className="font-bold text-right">{formatYen(managementFee)}</dd>
            <dt className="text-gray-700">修繕積立費</dt>
            <dd className="font-bold text-right">
              {formatYen(repairReserveFee)}
            </dd>
            {parkings !== null && (
              <>
                <dt className="text-gray-700">
                  駐車場（{currentParkings.length} 台）
                </dt>
                <dd className="font-bold text-right">
                  {formatYen(currentParkings.length > 0 ? parkingTotal : 0)}
                </dd>
              </>
            )}
          </dl>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-bold">駐車場の契約</h3>
          {parkings !== null && owner && (
            <button
              type="button"
              onClick={() => open({ type: '駐車場の登録' })}
              className={ACTION_BUTTON}
            >
              ＋ 新しい契約を登録する
            </button>
          )}
        </div>
        {parkings === null ? (
          <p className="text-base text-gray-600">
            駐車場の契約は、まだこの画面で読めるように設定されていません。
          </p>
        ) : parkings.length === 0 ? (
          <p className="text-base text-gray-600">
            この住戸の組合員の駐車場の契約はありません。
          </p>
        ) : (
          <div className="bg-white border border-gray-300 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-lg">
              <caption className="sr-only">{unit.name} の駐車場の契約</caption>
              <thead className="bg-gray-100 text-base text-gray-700 whitespace-nowrap">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    契約者
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    期間
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    月額
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    いま
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">操作</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {parkings.map((p) => (
                  <tr
                    key={p.id}
                    className={`border-t border-gray-200 ${p.current ? '' : 'text-gray-500'}`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      {personName(p.member, unit.name, p.fullName)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatPeriod(p.startDate, p.endDate)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      {formatYen(p.fee)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        active={p.current}
                        label={parkingStateLabel(p, data.date)}
                      />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {canEditParking(p, data.date) && (
                        <span className="flex gap-2">
                          {!p.endDate && (
                            <button
                              type="button"
                              onClick={() =>
                                open({ type: '駐車場の終了', parking: p })
                              }
                              className={ACTION_BUTTON}
                            >
                              終える
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              open({ type: '駐車場の変更', parking: p })
                            }
                            className={ACTION_BUTTON}
                          >
                            直す
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-xl font-bold">所有の記録</h3>
        {ownerships.length === 0 ? (
          <p className="text-base text-gray-600">所有の記録はありません。</p>
        ) : (
          <div className="bg-white border border-gray-300 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-lg">
              <caption className="sr-only">{unit.name} の所有の記録</caption>
              <thead className="bg-gray-100 text-base text-gray-700 whitespace-nowrap">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    組合員
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    期間
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    管理費・修繕積立費
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    状況
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">操作</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ownerships.map((o) => (
                  <tr
                    key={o.id}
                    className={`border-t border-gray-200 ${o.current ? '' : 'text-gray-500'}`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      {memberLabel(o.member, o.fullName) ||
                        '（名前が台帳にありません）'}
                      <span className="block text-sm text-gray-500">
                        ログイン名 {o.userCode || '（なし）'}
                      </span>
                      {o.memberMissing && (
                        <span className="block text-sm text-red-800">
                          ※ 「組合員」が空です
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatPeriod(o.startDate, o.endDate)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      {formatYen(o.managementFee)}
                      <span className="block">
                        {formatYen(o.repairReserveFee)}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        active={o.current}
                        label={o.status || (o.current ? '所有中' : '—')}
                      />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {canEditOwnership(o, data.date) && (
                        <button
                          type="button"
                          onClick={() =>
                            open({ type: '所有期間の変更', ownership: o })
                          }
                          className={ACTION_BUTTON}
                        >
                          期間を直す
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}

const ACTION_BUTTON =
  'text-base font-bold min-h-11 px-4 rounded-lg border-2 border-blue-700 text-blue-800 bg-white hover:bg-blue-50';

function StatusBadge({
  active,
  label,
}: Readonly<{ active: boolean; label: string }>) {
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-base font-medium ${
        active ? 'bg-blue-100 text-blue-900' : 'bg-gray-100 text-gray-600'
      }`}
    >
      {label}
    </span>
  );
}
