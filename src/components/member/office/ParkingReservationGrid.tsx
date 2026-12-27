'use client';

import { useEffect, useRef } from 'react';
import { ParkingReservation, ParkingSpace } from '@/types/office';
import {
  HOURS,
  closedReason,
  daySegments,
  formatSpan,
  isHourFree,
  periodLabel,
} from './officeReservations';

interface Props {
  /** 表示する日（YYYY-MM-DD） */
  date: string;
  spaces: ParkingSpace[];
  /** その日にかかる予約（取り消したものは帯にしない） */
  reservations: ParkingReservation[];
  /** 空いている時を押したとき */
  onPickFree: (space: ParkingSpace, hour: number) => void;
  /** 予約の帯を押したとき */
  onPickReservation: (reservation: ParkingReservation) => void;
}

/**
 * 横に時間、縦に駐車場。パソコンでは 24 時間が横に動かさず収まる幅にし、
 * 横に動かすことになるスマホでは、指で押しやすいよう 1 時間を広めにする
 */
const GRID_SIZE =
  '[--name:6.5rem] [--hour:2.25rem] lg:[--name:9.5rem] lg:[--hour:1.75rem]';
const GRID_COLUMNS = 'var(--name) repeat(24, minmax(var(--hour), 1fr))';

/** 横に動かす画面で、最初に左端に出す時 */
const FIRST_HOUR = 8;

/** 1 時間ごとの線。6 時間ごと（6・12・18 時）は濃く太くする */
function hourLine(hour: number): string {
  return hour > 0 && hour % 6 === 0
    ? 'border-l-2 border-l-gray-500'
    : 'border-l border-l-gray-300';
}

/**
 * 駐車場 × 時間の表（OFFICE.md 0-9-4）。予約は帯で出し、押すと変更・取り消し・受領の画面を開く。
 * 空いている時を押すと、その時から予約の入力を開く。予約できない日（使用停止・期間の外）は行を灰色にする。
 * 行が多くても時刻の見出しと横のスクロールバーが見えるよう、表の高さを画面の中に収め、表の中で縦にも動かす
 */
export default function ParkingReservationGrid({
  date,
  spaces,
  reservations,
  onPickFree,
  onPickReservation,
}: Readonly<Props>) {
  const scroller = useRef<HTMLElement>(null);
  const nameCell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    // 24 時間が収まる画面では動かない
    const hours = element.scrollWidth - (nameCell.current?.offsetWidth ?? 0);
    element.scrollLeft = (hours / HOURS.length) * FIRST_HOUR;
  }, []);
  if (spaces.length === 0) {
    return (
      <p className="text-lg text-gray-600">
        この区画には予約できる駐車場がありません。
      </p>
    );
  }
  return (
    <section
      ref={scroller}
      aria-label={`${date} の駐車場の予約`}
      className={`bg-white border border-gray-300 rounded-2xl overflow-auto max-h-[70dvh] lg:max-h-[80dvh] scroll-pl-(--name) scroll-pt-10 ${GRID_SIZE}`}
    >
      <div className="min-w-[calc(var(--name)+24*var(--hour))]">
        <div
          className="grid sticky top-0 z-20 bg-gray-100 text-sm text-gray-700 border-b-2 border-gray-400"
          style={{ gridTemplateColumns: GRID_COLUMNS }}
        >
          <div
            ref={nameCell}
            className="sticky left-0 z-10 bg-gray-100 px-2 py-2 font-medium flex justify-between"
          >
            <span>駐車場</span>
            <span>時</span>
          </div>
          {HOURS.map((hour) => (
            <div
              key={hour}
              className={`py-2 text-center ${hourLine(hour)} ${hour % 6 === 0 ? 'font-bold text-gray-900' : ''}`}
            >
              {hour}
            </div>
          ))}
        </div>
        {spaces.map((space) => (
          <SpaceRow
            key={space.code}
            date={date}
            space={space}
            reservations={reservations}
            onPickFree={onPickFree}
            onPickReservation={onPickReservation}
          />
        ))}
      </div>
    </section>
  );
}

function SpaceRow({
  date,
  space,
  reservations,
  onPickFree,
  onPickReservation,
}: Readonly<Omit<Props, 'spaces'> & { space: ParkingSpace }>) {
  const closed = closedReason(space, date);
  const segments = daySegments(reservations, space.code, date);
  return (
    <div
      className="group grid border-b border-gray-300 last:border-b-0 min-h-12"
      style={{ gridTemplateColumns: GRID_COLUMNS }}
    >
      <div
        className="sticky left-0 z-10 bg-white group-hover:bg-blue-50 px-2 py-1 flex flex-col justify-center leading-tight"
        style={{ gridColumn: 1, gridRow: 1 }}
      >
        <span className="text-base font-bold">{space.name}</span>
        <span className="text-sm text-gray-600">
          {space.usage}
          <span className="hidden lg:inline">
            ・{space.pricePerNight > 0 ? `1晩${space.pricePerNight}円` : '無料'}
          </span>
        </span>
        {periodLabel(space, date) && (
          <span className="text-sm text-gray-600">
            {periodLabel(space, date)}
          </span>
        )}
      </div>
      {closed ? (
        <div
          className="bg-gray-100 text-gray-600 text-base flex items-center px-4 border-l border-l-gray-300"
          style={{ gridColumn: '2 / -1', gridRow: 1 }}
        >
          <span className="sticky left-[calc(var(--name)+1rem)]">
            予約できません（{closed}）
          </span>
        </div>
      ) : (
        <>
          {HOURS.filter((hour) => isHourFree(segments, hour)).map((hour) => (
            <button
              key={hour}
              type="button"
              aria-label={`${space.name} ${hour}時から予約する`}
              title={`${space.name} ${hour}時から`}
              onClick={() => onPickFree(space, hour)}
              className={`hover:bg-blue-200 focus-visible:bg-blue-200 outline-none min-h-12 ${hourLine(hour)} ${
                hour >= 18 || hour < 9 ? 'bg-slate-100' : 'bg-white'
              }`}
              style={{ gridColumn: hour + 2, gridRow: 1 }}
            />
          ))}
          {segments.map((segment) => {
            const r = segment.reservation;
            const who = r.proxy ? r.guestName : r.reserverName || r.property;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onPickReservation(r)}
                aria-label={`予約 ${formatSpan(r.start, r.end)} ${who}。押すと変更・取り消し・受領`}
                title={`${formatSpan(r.start, r.end)} ${who}`}
                className={`m-0.5 rounded-lg px-1 text-left text-sm leading-tight overflow-clip border-2 ${
                  r.payment === '受領済み'
                    ? 'bg-green-100 border-green-600 text-green-950'
                    : 'bg-blue-100 border-blue-600 text-blue-950'
                } hover:brightness-95`}
                style={{
                  gridColumn: `${segment.startHour + 2} / ${segment.endHour + 2}`,
                  gridRow: 1,
                }}
              >
                {/* 帯の左が隠れても名前が読めるよう、見えているところに寄せる */}
                <span className="sticky left-[calc(var(--name)+0.5rem)] block w-fit max-w-full">
                  <span className="block font-bold truncate">
                    {segment.continuesFromBefore ? '← ' : ''}
                    {who || '（予約者なし）'}
                    {segment.continuesAfter ? ' →' : ''}
                  </span>
                  <span className="block truncate">
                    {r.payment === '受領済み'
                      ? '受領済み'
                      : `${r.amount} 円 未収`}
                  </span>
                </span>
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}
