'use client';

import { ParkingReservation, ParkingSpace } from '@/types/office';
import {
  DaySummary,
  addMonths,
  daySummary,
  monthCalendarDays,
  weekday,
} from './officeReservations';

interface Props {
  /** 表示する月（YYYY-MM） */
  month: string;
  /** 今日（YYYY-MM-DD） */
  today: string;
  /** 日の表で選んでいる日（YYYY-MM-DD） */
  selected: string;
  /** 表示している区画の駐車場 */
  spaces: ParkingSpace[];
  /** カレンダーに並ぶ日にかかる予約。読み込み中は null */
  reservations: ParkingReservation[] | null;
  onChangeMonth: (month: string) => void;
  /** 日を押したとき（その日の時間の表へ） */
  onPickDay: (date: string) => void;
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

function monthLabel(month: string): string {
  const [year, m] = month.split('-');
  return `${year}年${Number(m)}月`;
}

/** 年のプルダウンに並べる年（今日の年の前の年〜2 年後。表示中の年がその外でも入れる） */
export function selectableYears(month: string, today: string): number[] {
  const current = Number(today.slice(0, 4));
  const shown = Number(month.slice(0, 4));
  const first = Math.min(current - 1, shown);
  const last = Math.max(current + 2, shown);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

/** 年と月を、それぞれプルダウンで選ぶ（前の月・次の月だけでなく、離れた月へもすぐ動ける） */
function MonthSelect({
  month,
  today,
  onChange,
}: Readonly<{
  month: string;
  today: string;
  onChange: (month: string) => void;
}>) {
  const [year, m] = month.split('-');
  const selectClass =
    'min-h-12 rounded-lg border-2 border-gray-300 bg-white pl-3 pr-8 text-xl font-bold hover:border-blue-700';
  return (
    <fieldset className="flex items-center gap-1 m-0 p-0 border-0 min-w-0">
      <legend className="sr-only">表示する年と月</legend>
      <select
        aria-label="年"
        className={selectClass}
        value={Number(year)}
        onChange={(e) => onChange(`${e.target.value}-${m}`)}
      >
        {selectableYears(month, today).map((y) => (
          <option key={y} value={y}>
            {y}年
          </option>
        ))}
      </select>
      <select
        aria-label="月"
        className={selectClass}
        value={Number(m)}
        onChange={(e) => onChange(`${year}-${e.target.value.padStart(2, '0')}`)}
      >
        {MONTHS.map((n) => (
          <option key={n} value={n}>
            {n}月
          </option>
        ))}
      </select>
    </fieldset>
  );
}

function weekdayColor(day: number): string {
  if (day === 0) return 'text-red-700';
  if (day === 6) return 'text-blue-700';
  return 'text-gray-900';
}

/**
 * 月のカレンダー（OFFICE.md 0-9-4）。日ごとに予約の数と空きの台数を出し、押すとその日の時間の表を開く。
 * 窓口で「○日は空いていますか」と聞かれたときに、月を見渡して日を選ぶための入口。
 * 窓口のタブレットでも押せるよう、日の升目は大きくする
 */
export default function ParkingMonthCalendar({
  month,
  today,
  selected,
  spaces,
  reservations,
  onChangeMonth,
  onPickDay,
}: Readonly<Props>) {
  const days = monthCalendarDays(month);
  const buttonClass =
    'min-h-12 px-4 rounded-lg border-2 border-gray-300 bg-white text-lg font-medium hover:border-blue-700';
  return (
    <section
      aria-label={`${monthLabel(month)}のカレンダー`}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={buttonClass}
          onClick={() => onChangeMonth(addMonths(month, -1))}
        >
          ← 前の月
        </button>
        <MonthSelect month={month} today={today} onChange={onChangeMonth} />
        <button
          type="button"
          className={buttonClass}
          onClick={() => onChangeMonth(addMonths(month, 1))}
        >
          次の月 →
        </button>
        {month !== today.slice(0, 7) && (
          <button
            type="button"
            className={buttonClass}
            onClick={() => onChangeMonth(today.slice(0, 7))}
          >
            今月
          </button>
        )}
      </div>
      <p className="text-base text-gray-600">
        日を押すと、その日の時間の表を出します。「空き」は、その日に予約が 1
        件もない駐車場の数です。
      </p>

      <div className="bg-white border border-gray-300 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-7 bg-gray-100 border-b border-gray-300 text-base font-medium">
          {WEEKDAYS.map((label, i) => (
            <div key={label} className={`py-2 text-center ${weekdayColor(i)}`}>
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((date) => (
            <DayCell
              key={date}
              date={date}
              inMonth={date.startsWith(month)}
              isToday={date === today}
              isSelected={date === selected}
              spaces={spaces}
              reservations={reservations}
              onPick={() => onPickDay(date)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

/** 日の升目の読み上げのことば */
function dayDetail(summary: DaySummary | null): string {
  if (!summary) return '読み込み中';
  if (summary.open === 0) return '予約できません';
  return `予約 ${summary.reservations} 件、空き ${summary.free} 台`;
}

/** 日の升目の背景（予約できない日は灰色、前後の月の日は薄く） */
function dayBackground(closed: boolean, inMonth: boolean): string {
  if (closed) return 'bg-gray-100 hover:bg-gray-200';
  if (!inMonth) return 'bg-slate-50 hover:bg-blue-50';
  return 'bg-white hover:bg-blue-50';
}

/** 日の升目の数（予約の数と空きの台数。予約できない日はそう出す） */
function DayCounts({ summary }: Readonly<{ summary: DaySummary }>) {
  if (summary.open === 0) {
    return <span className="text-sm text-gray-500">予約できません</span>;
  }
  return (
    <>
      {summary.reservations > 0 && (
        <span className="text-sm font-bold text-blue-900 bg-blue-100 rounded px-1">
          予約 {summary.reservations}
        </span>
      )}
      <span
        className={`text-sm ${summary.free === 0 ? 'font-bold text-red-700' : 'text-gray-700'}`}
      >
        空き {summary.free}台
      </span>
    </>
  );
}

function DayCell({
  date,
  inMonth,
  isToday,
  isSelected,
  spaces,
  reservations,
  onPick,
}: Readonly<{
  date: string;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  spaces: ParkingSpace[];
  reservations: ParkingReservation[] | null;
  onPick: () => void;
}>) {
  const summary = reservations ? daySummary(spaces, reservations, date) : null;
  const closed = summary !== null && summary.open === 0;
  const [, m, d] = date.split('-').map(Number);
  const numberClass = isToday
    ? 'bg-blue-700 text-white rounded-full w-8 h-8 flex items-center justify-center'
    : weekdayColor(weekday(date));

  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={`${m}月${d}日 ${dayDetail(summary)}`}
      aria-current={isToday ? 'date' : undefined}
      className={`min-h-24 border-b border-r border-gray-200 p-2 flex flex-col items-start gap-1 text-left outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:z-10 ${dayBackground(closed, inMonth)} ${
        isSelected ? 'ring-4 ring-inset ring-orange-500' : ''
      }`}
    >
      <span
        className={`text-lg font-bold leading-none ${numberClass} ${inMonth ? '' : 'opacity-60'}`}
      >
        {d === 1 ? `${m}/${d}` : d}
      </span>
      {summary && <DayCounts summary={summary} />}
    </button>
  );
}
