'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { ColorScheme } from '@/components/member/colorSchemes';
import {
  addMonths,
  monthCalendarDays,
  weekday,
} from '@/components/member/office/officeReservations';
import { selectableYears } from '@/components/member/office/ParkingMonthCalendar';
import { KohoEvent } from '@/types/koho';
import { eventsOnDay } from './eventDraft';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
/** パソコンの升目に名前を出す数・スマホの升目に印を出す数 */
const MAX_NAMES = 3;

function weekdayColor(day: number): string {
  if (day === 0) return 'text-red-700';
  if (day === 6) return 'text-blue-700';
  return 'text-gray-900';
}

const NAV_BUTTON =
  'inline-flex items-center justify-center min-h-12 min-w-12 rounded-xl border-2 border-slate-300 bg-white text-gray-900 hover:border-ops';
const SELECT =
  'min-h-12 rounded-xl border-2 border-slate-300 bg-white pl-1 sm:pl-2 text-base sm:text-lg font-bold hover:border-ops';

/** 予定の月のカレンダー。日を押すと、その日の予定を下（パソコンでは横）に出す */
export default function EventMonthCalendar({
  month,
  today,
  selected,
  events,
  colorOf,
  onChangeMonth,
  onPickDay,
}: Readonly<{
  /** YYYY-MM */
  month: string;
  today: string;
  selected: string;
  events: KohoEvent[];
  colorOf: (category: string) => ColorScheme;
  onChangeMonth: (month: string) => void;
  onPickDay: (date: string) => void;
}>) {
  const [year, m] = month.split('-');
  return (
    <section
      aria-label={`${year}年${Number(m)}月のカレンダー`}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center gap-1 sm:gap-2">
        <button
          type="button"
          aria-label="前の月"
          className={NAV_BUTTON}
          onClick={() => onChangeMonth(addMonths(month, -1))}
        >
          <ChevronLeftIcon className="w-6 h-6" aria-hidden="true" />
        </button>
        <select
          aria-label="年"
          className={SELECT}
          value={Number(year)}
          onChange={(e) => onChangeMonth(`${e.target.value}-${m}`)}
        >
          {selectableYears(month, today).map((y) => (
            <option key={y} value={y}>
              {y}年
            </option>
          ))}
        </select>
        <select
          aria-label="月"
          className={SELECT}
          value={Number(m)}
          onChange={(e) =>
            onChangeMonth(`${year}-${e.target.value.padStart(2, '0')}`)
          }
        >
          {MONTHS.map((n) => (
            <option key={n} value={n}>
              {n}月
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="次の月"
          className={NAV_BUTTON}
          onClick={() => onChangeMonth(addMonths(month, 1))}
        >
          <ChevronRightIcon className="w-6 h-6" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`${NAV_BUTTON} px-2 sm:px-4 text-base font-bold`}
          onClick={() => onPickDay(today)}
        >
          今日
        </button>
      </div>

      <div className="bg-white border border-slate-300 rounded-2xl overflow-hidden">
        <div
          className="grid grid-cols-7 bg-slate-100 border-b border-slate-300 text-base font-bold"
          aria-hidden="true"
        >
          {WEEKDAYS.map((label, i) => (
            <div key={label} className={`py-2 text-center ${weekdayColor(i)}`}>
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {monthCalendarDays(month).map((date) => (
            <DayCell
              key={date}
              date={date}
              inMonth={date.startsWith(month)}
              isToday={date === today}
              isSelected={date === selected}
              events={eventsOnDay(events, date)}
              colorOf={colorOf}
              onPick={() => onPickDay(date)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function DayCell({
  date,
  inMonth,
  isToday,
  isSelected,
  events,
  colorOf,
  onPick,
}: Readonly<{
  date: string;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  events: KohoEvent[];
  colorOf: (category: string) => ColorScheme;
  onPick: () => void;
}>) {
  const [, m, d] = date.split('-').map(Number);
  const names = events.map((event) => event.title).join('、');
  const shown = events.slice(0, MAX_NAMES);
  const more = events.length - shown.length;
  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={`${m}月${d}日 ${names || '予定なし'}`}
      aria-current={isToday ? 'date' : undefined}
      aria-pressed={isSelected}
      className={`min-w-0 min-h-16 lg:min-h-28 border-b border-r border-slate-200 p-1 lg:p-1.5 flex flex-col items-center lg:items-stretch gap-1 text-left outline-none hover:bg-ops-soft/50 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ops ${
        inMonth ? 'bg-white' : 'bg-slate-50'
      } ${isSelected ? 'ring-3 ring-inset ring-ops' : ''}`}
    >
      <span
        className={`flex items-center justify-center w-8 h-8 shrink-0 text-base font-bold ${
          isToday
            ? 'bg-ops text-white rounded-full'
            : `${weekdayColor(weekday(date))} ${inMonth ? '' : 'opacity-60'}`
        }`}
      >
        {d}
      </span>
      {/* スマホは升目が狭いので、色の印だけ。名前は下の一覧に出る */}
      <span className="flex gap-1 lg:hidden">
        {shown.map((event) => (
          <span
            key={event.id}
            className={`w-2 h-2 rounded-full border-4 ${colorOf(event.category).borderStrong}`}
          />
        ))}
      </span>
      <span className="hidden lg:flex flex-col gap-1 min-w-0">
        {shown.map((event) => (
          <span
            key={event.id}
            className={`truncate rounded px-1.5 text-sm ${colorOf(event.category).bg} ${colorOf(event.category).text}`}
          >
            {event.title}
          </span>
        ))}
        {more > 0 && (
          <span className="px-1.5 text-sm text-gray-600">ほか {more} 件</span>
        )}
      </span>
    </button>
  );
}
