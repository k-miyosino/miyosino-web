'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  OfficeInputError,
  cancelParkingReservation,
  createParkingReservation,
  updateParkingReservation,
} from '@/repositories/office/officeRepository';
import {
  OfficeUnit,
  ParkingReservation,
  ParkingReservationInput,
  ParkingSpace,
} from '@/types/office';
import {
  HOURS,
  countNights,
  estimateFee,
  formatSpan,
  reservationToInput,
} from './officeReservations';
import { groupUnitsByBuilding, ownerName } from './officeUnits';

/** 外部の人の予約で予約者にする事務局長のログイン名を、この端末に覚えておくキー（次の代理予約で打たずに済むように） */
const PROXY_RESERVER_KEY = 'office.parking.proxyReserver';

export type ReservationFormTarget =
  | { mode: 'create'; parking: string; start: string; end: string }
  | { mode: 'edit'; reservation: ParkingReservation };

interface Props {
  target: ReservationFormTarget;
  spaces: ParkingSpace[];
  /** 住戸と所有中の組合員（予約者を住戸から選ぶ） */
  units: OfficeUnit[];
  /** 保存・取り消しが済んだとき（表に出すことば） */
  onDone: (message: string) => void;
  onClose: () => void;
}

function readProxyReserver(): string {
  try {
    return window.localStorage.getItem(PROXY_RESERVER_KEY) ?? '';
  } catch {
    return '';
  }
}

function rememberProxyReserver(login: string) {
  try {
    window.localStorage.setItem(PROXY_RESERVER_KEY, login);
  } catch {
    // 覚えられなくても予約はできる
  }
}

function initialInput(target: ReservationFormTarget): ParkingReservationInput {
  if (target.mode === 'edit') return reservationToInput(target.reservation);
  return {
    parking: target.parking,
    start: target.start,
    end: target.end,
    property: '',
    reserver: '',
    proxy: false,
    guestName: '',
    carNumber: '',
    payment: '未収',
    paidOn: '',
    note: '',
  };
}

const inputClass =
  'min-h-12 rounded-lg border-2 border-gray-300 px-3 text-lg bg-white focus:border-blue-700 outline-none';
const labelClass = 'flex flex-col gap-1 text-base font-medium text-gray-800';

/**
 * 予約の入力・変更・取り消し・受領（OFFICE.md 0-9-4）。
 * 予約者は住戸を選ぶと、所有中の組合員の kintone ユーザーが入る。外部の人の予約では、事務局長のユーザーを予約者にし、
 * 来客の氏名にその人の氏名を入れる（外部の人には kintone のユーザーがないため）
 */
export default function ParkingReservationForm({
  target,
  spaces,
  units,
  onDone,
  onClose,
}: Readonly<Props>) {
  const editing = target.mode === 'edit';
  const [input, setInput] = useState<ParkingReservationInput>(() =>
    initialInput(target)
  );
  // 料金を手で直したか（直していなければ、時間や駐車場を変えると見込みに合わせる。変更ではいまの料金のまま）
  const [amountEdited, setAmountEdited] = useState(editing);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  // 表の下の方を押しても入力が見えるよう、開いたら入力の画面まで動かす
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    sectionRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'start',
    });
  }, []);

  const space = spaces.find((s) => s.code === input.parking);
  const estimate = space
    ? estimateFee(input.start, input.end, space.pricePerNight)
    : 0;
  const amount = amountEdited ? (input.amount ?? 0) : estimate;

  const update = (patch: Partial<ParkingReservationInput>) =>
    setInput((current) => ({ ...current, ...patch }));

  const save = async () => {
    setSaving(true);
    setErrors([]);
    const body: ParkingReservationInput = { ...input, amount };
    try {
      if (input.proxy) rememberProxyReserver(input.reserver);
      if (target.mode === 'edit') {
        await updateParkingReservation(target.reservation.id, body);
        onDone(`予約を変えました（${formatSpan(input.start, input.end)}）`);
      } else {
        const result = await createParkingReservation(body);
        onDone(
          `予約しました（予約番号 ${result.id}・${formatSpan(input.start, input.end)}・${result.amount} 円）`
        );
      }
    } catch (e) {
      setErrors(
        e instanceof OfficeInputError
          ? e.messages
          : ['保存できませんでした。時間をおいて、もう一度押してください。']
      );
    } finally {
      setSaving(false);
    }
  };

  const cancelReservation = async () => {
    if (target.mode !== 'edit') return;
    setSaving(true);
    setErrors([]);
    try {
      await cancelParkingReservation(target.reservation.id);
      onDone(`予約を取り消しました（予約番号 ${target.reservation.id}）`);
    } catch (e) {
      setErrors(
        e instanceof OfficeInputError
          ? e.messages
          : ['取り消せませんでした。時間をおいて、もう一度押してください。']
      );
    } finally {
      setSaving(false);
    }
  };

  let saveLabel = editing ? '変更を保存する' : '予約する';
  if (saving) saveLabel = '保存しています...';

  return (
    <section
      ref={sectionRef}
      aria-label={editing ? '予約を変える' : '予約する'}
      className="flex flex-col gap-5 bg-white border-2 border-blue-700 rounded-2xl p-5 text-gray-900"
    >
      <h3 className="text-2xl font-bold">
        {editing ? `予約番号 ${target.reservation.id} を変える` : '予約する'}
      </h3>

      <label className={labelClass}>
        <span>駐車場</span>
        <select
          className={inputClass}
          value={input.parking}
          onChange={(e) => update({ parking: e.target.value })}
        >
          {spaces.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}（{s.usage}）
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-wrap gap-4">
        <TimeField
          label="開始"
          value={input.start}
          onChange={(start) => update({ start })}
        />
        <TimeField
          label="終了"
          value={input.end}
          onChange={(end) => update({ end })}
        />
      </div>

      <ReserverFields input={input} units={units} update={update} />

      <div className="flex flex-wrap gap-4">
        <label className={`${labelClass} flex-1 min-w-48`}>
          {input.proxy ? '外部の人の氏名（必須）' : '来客の氏名'}
          <input
            className={inputClass}
            value={input.guestName}
            maxLength={50}
            onChange={(e) => update({ guestName: e.target.value })}
          />
        </label>
        <label className={`${labelClass} flex-1 min-w-48`}>
          <span>車のナンバー</span>
          <input
            className={inputClass}
            value={input.carNumber}
            maxLength={30}
            placeholder="所沢 500 あ 12-34"
            onChange={(e) => update({ carNumber: e.target.value })}
          />
        </label>
      </div>

      <div className="flex flex-col gap-1">
        <label className={labelClass}>
          <span>料金（円）</span>
          <input
            className={`${inputClass} w-40`}
            type="number"
            min={0}
            step={1}
            value={amount}
            onChange={(e) => {
              setAmountEdited(true);
              update({
                amount: Math.max(0, Math.floor(Number(e.target.value) || 0)),
              });
            }}
          />
        </label>
        <p className="text-sm text-gray-600">
          見込み: {estimate} 円（{countNights(input.start, input.end)} 晩 ×{' '}
          {space?.pricePerNight ?? 0} 円。午後 6 時〜翌午前 9 時に 1
          時間でもかかれば 1 晩）
          {amount !== estimate && (
            <button
              type="button"
              className="ml-2 text-blue-700 underline min-h-11"
              onClick={() => {
                setAmountEdited(false);
                update({ amount: undefined });
              }}
            >
              見込みに戻す
            </button>
          )}
        </p>
      </div>

      <PaymentFields input={input} update={update} />

      <label className={labelClass}>
        <span>備考</span>
        <textarea
          className={`${inputClass} min-h-20 py-2`}
          value={input.note}
          maxLength={500}
          onChange={(e) => update({ note: e.target.value })}
        />
      </label>

      {errors.length > 0 && (
        <ul
          role="alert"
          className="bg-red-50 border border-red-300 text-red-900 rounded-lg p-4 text-base list-disc pl-8"
        >
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="min-h-12 px-6 rounded-lg bg-blue-700 text-white text-lg font-bold hover:bg-blue-800 disabled:bg-gray-400"
        >
          {saveLabel}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onClose}
          className="min-h-12 px-6 rounded-lg border-2 border-gray-300 bg-white text-lg font-medium hover:border-gray-500"
        >
          閉じる
        </button>
        {editing && (
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              confirmCancel ? cancelReservation() : setConfirmCancel(true)
            }
            className="min-h-12 px-6 rounded-lg border-2 border-red-600 bg-white text-red-700 text-lg font-medium hover:bg-red-50 sm:ml-auto"
          >
            {confirmCancel ? 'もう一度押すと取り消します' : '予約を取り消す'}
          </button>
        )}
      </div>
    </section>
  );
}

/** 日付と時（正時）を選ぶ */
function TimeField({
  label,
  value,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  onChange: (value: string) => void;
}>) {
  const date = value.slice(0, 10);
  const hour = Number(value.slice(11, 13));
  const toValue = (d: string, h: number) =>
    `${d}T${String(h).padStart(2, '0')}:00`;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-base font-medium text-gray-800">{label}</legend>
      <div className="flex gap-2">
        <input
          type="date"
          aria-label={`${label}の日付`}
          className={inputClass}
          value={date}
          onChange={(e) =>
            e.target.value && onChange(toValue(e.target.value, hour))
          }
        />
        <select
          aria-label={`${label}の時刻`}
          className={inputClass}
          value={hour}
          onChange={(e) => onChange(toValue(date, Number(e.target.value)))}
        >
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {h}時
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}

/** 予約者: 組合員は住戸から、外部の人は事務局長のログイン名 */
function ReserverFields({
  input,
  units,
  update,
}: Readonly<{
  input: ParkingReservationInput;
  units: OfficeUnit[];
  update: (patch: Partial<ParkingReservationInput>) => void;
}>) {
  const groups = useMemo(() => groupUnitsByBuilding(units), [units]);
  const selectedUnit = units.find((u) => u.name === input.property);
  const [building, setBuilding] = useState(selectedUnit?.building ?? '');
  const rooms = groups.find((g) => g.building === building)?.units ?? [];

  const pickUnit = (name: string) => {
    const unit = units.find((u) => u.name === name);
    update({
      property: name,
      reserver: unit?.owner && !unit.ownerConflict ? unit.owner.userCode : '',
    });
  };

  return (
    <fieldset className="flex flex-col gap-3 border border-gray-200 rounded-xl p-4">
      <legend className="px-1 text-base font-medium text-gray-800">
        予約者
      </legend>
      <div className="flex flex-wrap gap-4 text-lg">
        <label className="flex items-center gap-2 min-h-11">
          <input
            type="radio"
            className="w-5 h-5"
            checked={!input.proxy}
            onChange={() =>
              update({
                proxy: false,
                reserver: selectedUnit?.owner?.userCode ?? '',
              })
            }
          />
          <span>組合員（住戸から選ぶ）</span>
        </label>
        <label className="flex items-center gap-2 min-h-11">
          <input
            type="radio"
            className="w-5 h-5"
            checked={input.proxy}
            onChange={() =>
              update({
                proxy: true,
                property: '',
                reserver: readProxyReserver(),
              })
            }
          />
          <span>外部の人（事務局長が代理）</span>
        </label>
      </div>

      {input.proxy ? (
        <label className={labelClass}>
          <span>事務局長の kintone ログイン名</span>
          <input
            className={inputClass}
            value={input.reserver}
            autoComplete="off"
            onChange={(e) => update({ reserver: e.target.value.trim() })}
          />
          <span className="text-sm text-gray-600 font-normal">
            外部の人には kintone
            のユーザーがないので、事務局長を予約者にします。この端末で一度入れると、次からは入っています
          </span>
        </label>
      ) : (
        <div className="flex flex-wrap items-end gap-4">
          <label className={labelClass}>
            <span>号棟</span>
            <select
              className={inputClass}
              value={building}
              onChange={(e) => {
                setBuilding(e.target.value);
                update({ property: '', reserver: '' });
              }}
            >
              <option value="">選ぶ</option>
              {groups.map((g) => (
                <option key={g.building} value={g.building}>
                  {g.building}号棟
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            <span>部屋</span>
            <select
              className={inputClass}
              value={input.property}
              disabled={!building}
              onChange={(e) => pickUnit(e.target.value)}
            >
              <option value="">選ぶ</option>
              {rooms.map((u) => (
                <option key={u.id} value={u.name}>
                  {u.room}号室
                </option>
              ))}
            </select>
          </label>
          <ReserverNote unit={selectedUnit} reserver={input.reserver} />
        </div>
      )}
    </fieldset>
  );
}

/** 選んだ住戸の組合員（予約者になる人）か、予約者にできない理由 */
function ReserverNote({
  unit,
  reserver,
}: Readonly<{ unit: OfficeUnit | undefined; reserver: string }>) {
  if (!unit) return null;
  if (unit.ownerConflict) {
    return (
      <p className="text-base text-red-800 min-h-12 flex items-center">
        所有の記録が重なっているので、予約者を決められません。管理者に台帳の確認を頼んでください
      </p>
    );
  }
  if (!unit.owner) {
    return (
      <p className="text-base text-red-800 min-h-12 flex items-center">
        所有中の組合員がいません
      </p>
    );
  }
  return (
    <p className="text-lg min-h-12 flex items-center">
      予約者: <span className="font-bold ml-1">{ownerName(unit)}</span>
      {reserver !== unit.owner.userCode && (
        <span className="ml-2 text-sm text-gray-600">
          （記録している予約者は {reserver}）
        </span>
      )}
    </p>
  );
}

/** 受け取りと受領日 */
function PaymentFields({
  input,
  update,
}: Readonly<{
  input: ParkingReservationInput;
  update: (patch: Partial<ParkingReservationInput>) => void;
}>) {
  return (
    <fieldset className="flex flex-wrap items-end gap-4">
      <legend className="text-base font-medium text-gray-800">受け取り</legend>
      {(['未収', '受領済み'] as const).map((payment) => (
        <label
          key={payment}
          className="flex items-center gap-2 text-lg min-h-12"
        >
          <input
            type="radio"
            className="w-5 h-5"
            checked={input.payment === payment}
            onChange={() =>
              update({
                payment,
                paidOn: payment === '未収' ? '' : input.paidOn,
              })
            }
          />
          {payment}
        </label>
      ))}
      {input.payment === '受領済み' && (
        <label className={labelClass}>
          <span>受領日（空なら今日）</span>
          <input
            type="date"
            className={inputClass}
            value={input.paidOn}
            onChange={(e) => update({ paidOn: e.target.value })}
          />
        </label>
      )}
    </fieldset>
  );
}
