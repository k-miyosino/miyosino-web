'use client';

import { useEffect, useState } from 'react';
import {
  fetchOfficeUnits,
  fetchParkingReservations,
  fetchParkingSpaces,
  officeLoadErrorMessage,
} from '@/repositories/office/officeRepository';
import {
  OfficeUnit,
  ParkingReservation,
  ParkingSpace,
  ParkingSpaceList,
} from '@/types/office';
import ParkingReservationForm, {
  ReservationFormTarget,
} from './ParkingReservationForm';
import ParkingReservationGrid from './ParkingReservationGrid';
import ParkingSectionMap from './ParkingSectionMap';
import {
  addDays,
  atHour,
  daySegments,
  defaultEnd,
  formatSpan,
  spacesInSection,
  todayJst,
} from './officeReservations';

/**
 * 来客用・臨時駐車場の予約（OFFICE.md 0-9-4）。事務局員が窓口で予約を受けるときに使う（窓口の運用は変えない）。
 * 団地の地図で区画を押す → その区画の駐車場 × 時間の表 → 空きを押して予約、帯を押して変更・取り消し・受領。
 * 区画を選ばなければ、予約できる駐車場をまとめて出す
 */
export default function OfficeParkingReservationSection() {
  const [master, setMaster] = useState<ParkingSpaceList | null>(null);
  const [units, setUnits] = useState<OfficeUnit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(todayJst());
  const [section, setSection] = useState<string | null>(null);
  // 読んだ日の予約（表示する日と違えば読み込み中）。保存・取り消しのあとは reload を増やして読み直す
  const [loaded, setLoaded] = useState<{
    key: string;
    reservations: ParkingReservation[] | null;
    error: string | null;
  } | null>(null);
  const [reload, setReload] = useState(0);
  const [target, setTarget] = useState<ReservationFormTarget | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchParkingSpaces(), fetchOfficeUnits()])
      .then(([spaces, unitList]) => {
        setMaster(spaces);
        setDate(spaces.date);
        setUnits(unitList.units);
      })
      .catch((e: unknown) =>
        setError(
          officeLoadErrorMessage(
            e,
            '駐車場の一覧を読み込めませんでした。時間をおいて、もう一度開いてください。'
          )
        )
      );
  }, []);

  const loadKey = `${date}#${reload}`;
  useEffect(() => {
    if (!master) return;
    let cancelled = false;
    const key = `${date}#${reload}`;
    fetchParkingReservations(date, date)
      .then((data) => {
        if (!cancelled)
          setLoaded({ key, reservations: data.reservations, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setLoaded({
            key,
            reservations: null,
            error: officeLoadErrorMessage(
              e,
              '予約を読み込めませんでした。時間をおいて、もう一度開いてください。'
            ),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [master, date, reload]);
  const current = loaded?.key === loadKey ? loaded : null;
  const reservations = current?.reservations ?? null;
  const loadError = current?.error ?? null;

  if (error) {
    return (
      <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
        {error}
      </p>
    );
  }
  if (!master || !units) {
    return <p className="text-lg text-gray-600">読み込み中...</p>;
  }

  const spaces = spacesInSection(master.spaces, section);
  const sectionsWithSpaces = [...new Set(master.spaces.map((s) => s.section))];

  const pickFree = (space: ParkingSpace, hour: number) => {
    const segments = daySegments(reservations ?? [], space.code, date);
    setMessage(null);
    setTarget({
      mode: 'create',
      parking: space.code,
      start: atHour(date, hour),
      end: defaultEnd(date, hour, segments),
    });
  };

  const done = (text: string) => {
    setTarget(null);
    setMessage(text);
    setReload((n) => n + 1);
  };

  const cancelled = (reservations ?? []).filter(
    (r) => r.status !== '予約中' && spaces.some((s) => s.code === r.parking)
  );

  return (
    <section className="flex flex-col gap-5 text-gray-900">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">来客用・臨時駐車場の予約</h2>
        <p className="text-base text-gray-600">
          地図の区画を押すと、その区画の駐車場だけを出します。表の空いているところを押すと予約、予約の帯を押すと変更・取り消し・受領です。
        </p>
      </div>

      <div className="max-w-3xl">
        <ParkingSectionMap
          sections={master.sections}
          available={sectionsWithSpaces}
          selected={section}
          onSelect={(s) => setSection(s === section ? null : s)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={section === null}
          onClick={() => setSection(null)}
          className={`min-h-12 px-4 rounded-lg border-2 text-lg font-bold ${
            section === null
              ? 'bg-orange-600 border-orange-600 text-white'
              : 'bg-white border-gray-300 hover:border-orange-600'
          }`}
        >
          すべての区画
        </button>
        {section && <span className="text-lg">区画 {section} を表示中</span>}
      </div>

      <DayPicker date={date} today={master.date} onChange={setDate} />

      {message && (
        <output className="block bg-green-50 border border-green-300 text-green-900 rounded-lg p-4 text-lg">
          {message}
        </output>
      )}

      {target && (
        <ParkingReservationForm
          key={
            target.mode === 'edit'
              ? `edit-${target.reservation.id}`
              : `new-${target.parking}-${target.start}`
          }
          target={target}
          spaces={master.spaces}
          units={units}
          onDone={done}
          onClose={() => setTarget(null)}
        />
      )}

      {loadError && (
        <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-4 text-lg">
          {loadError}
        </p>
      )}
      {reservations === null && !loadError && (
        <p className="text-lg text-gray-600">予約を読み込み中...</p>
      )}
      {reservations && (
        <ParkingReservationGrid
          date={date}
          spaces={spaces}
          reservations={reservations}
          onPickFree={pickFree}
          onPickReservation={(r) => {
            setMessage(null);
            setTarget({ mode: 'edit', reservation: r });
          }}
        />
      )}

      {cancelled.length > 0 && (
        <details className="text-base">
          <summary className="cursor-pointer text-blue-700 font-medium min-h-11 flex items-center">
            この日の取り消した予約（{cancelled.length} 件）
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {cancelled.map((r) => (
              <li key={r.id} className="text-gray-700">
                予約番号 {r.id}・{r.parkingName}・{formatSpan(r.start, r.end)}・
                {r.proxy ? r.guestName : r.reserverName || r.property}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** 表示する日を選ぶ（前の日・次の日・今日・日付） */
function DayPicker({
  date,
  today,
  onChange,
}: Readonly<{
  date: string;
  today: string;
  onChange: (date: string) => void;
}>) {
  const buttonClass =
    'min-h-12 px-4 rounded-lg border-2 border-gray-300 bg-white text-lg font-medium hover:border-blue-700';
  return (
    <fieldset className="flex flex-wrap items-center gap-3 m-0 p-0 border-0 min-w-0">
      <legend className="sr-only">表示する日</legend>
      <button
        type="button"
        className={buttonClass}
        onClick={() => onChange(addDays(date, -1))}
      >
        ← 前の日
      </button>
      <input
        type="date"
        aria-label="表示する日"
        className="min-h-12 rounded-lg border-2 border-gray-300 px-3 text-lg"
        value={date}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
      <button
        type="button"
        className={buttonClass}
        onClick={() => onChange(addDays(date, 1))}
      >
        次の日 →
      </button>
      {date !== today && (
        <button
          type="button"
          className={buttonClass}
          onClick={() => onChange(today)}
        >
          今日
        </button>
      )}
    </fieldset>
  );
}
