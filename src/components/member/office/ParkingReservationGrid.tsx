'use client';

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

/** 横に時間、縦に駐車場。1 列目（駐車場の名前）は横に動かしても残す */
const GRID_COLUMNS = '9rem repeat(24, minmax(2.75rem, 1fr))';

/**
 * 駐車場 × 時間の表（OFFICE.md 0-9-4）。予約は帯で出し、押すと変更・取り消し・受領の画面を開く。
 * 空いている時を押すと、その時から予約の入力を開く。予約できない日（使用停止・期間の外）は行を灰色にする。
 * 窓口のタブレットでも押せるよう、升目は 44px 以上にする
 */
export default function ParkingReservationGrid({
  date,
  spaces,
  reservations,
  onPickFree,
  onPickReservation,
}: Readonly<Props>) {
  if (spaces.length === 0) {
    return (
      <p className="text-lg text-gray-600">
        この区画には予約できる駐車場がありません。
      </p>
    );
  }
  return (
    <div className="bg-white border border-gray-300 rounded-2xl overflow-x-auto">
      <section aria-label={`${date} の駐車場の予約`} className="min-w-max">
        <div
          className="grid bg-gray-100 text-sm text-gray-700 border-b border-gray-300"
          style={{ gridTemplateColumns: GRID_COLUMNS }}
        >
          <div className="sticky left-0 bg-gray-100 px-3 py-2 font-medium">
            駐車場
          </div>
          {HOURS.map((hour) => (
            <div
              key={hour}
              className={`py-2 text-center ${hour === 9 || hour === 18 ? 'font-bold text-gray-900' : ''}`}
            >
              {hour}時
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
      </section>
    </div>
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
      className="grid border-b border-gray-200 last:border-b-0 min-h-14"
      style={{ gridTemplateColumns: GRID_COLUMNS }}
    >
      <div
        className="sticky left-0 z-10 bg-white px-3 py-2 flex flex-col justify-center border-r border-gray-200"
        style={{ gridColumn: 1, gridRow: 1 }}
      >
        <span className="text-base font-bold">{space.name}</span>
        <span className="text-xs text-gray-600">
          {space.usage}・
          {space.pricePerNight > 0 ? `1晩${space.pricePerNight}円` : '無料'}
        </span>
        {periodLabel(space, date) && (
          <span className="text-xs text-gray-600">
            {periodLabel(space, date)}
          </span>
        )}
      </div>
      {closed ? (
        <div
          className="bg-gray-100 text-gray-500 text-base flex items-center px-4"
          style={{ gridColumn: '2 / -1', gridRow: 1 }}
        >
          予約できません（{closed}）
        </div>
      ) : (
        <>
          {HOURS.filter((hour) => isHourFree(segments, hour)).map((hour) => (
            <button
              key={hour}
              type="button"
              aria-label={`${space.name} ${hour}時から予約する`}
              onClick={() => onPickFree(space, hour)}
              className={`border-r border-gray-100 hover:bg-blue-50 focus-visible:bg-blue-100 outline-none min-h-14 ${
                hour >= 18 || hour < 9 ? 'bg-slate-50' : 'bg-white'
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
                className={`m-1 rounded-lg px-2 text-left text-sm leading-tight overflow-hidden border-2 ${
                  r.payment === '受領済み'
                    ? 'bg-green-100 border-green-600 text-green-950'
                    : 'bg-blue-100 border-blue-600 text-blue-950'
                } hover:brightness-95`}
                style={{
                  gridColumn: `${segment.startHour + 2} / ${segment.endHour + 2}`,
                  gridRow: 1,
                }}
              >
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
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}
