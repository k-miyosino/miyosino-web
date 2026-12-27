'use client';

import { ReactNode } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { selectableYears } from '@/components/member/office/ParkingMonthCalendar';
import { CalendarView, VIEW_LABELS, moveBy } from './calendarView';
import { datePart } from './eventDraft';

const NAV_BUTTON =
  'inline-flex items-center justify-center min-h-12 min-w-12 rounded-xl border-2 border-slate-300 bg-white text-gray-900 hover:border-ops';
const SELECT =
  'min-h-12 min-w-0 rounded-xl border-2 border-slate-300 bg-white pl-1 sm:pl-2 text-base sm:text-lg font-bold hover:border-ops';
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const VIEWS = Object.keys(VIEW_LABELS) as CalendarView[];

/** 年・月・週・日の切り替えと、前・次・今日。date はいま見ている日（年・月の表示では、その中の 1 日） */
export default function EventCalendarNav({
  view,
  date,
  today,
  onChangeView,
  onChangeDate,
}: Readonly<{
  view: CalendarView;
  date: string;
  today: string;
  onChangeView: (view: CalendarView) => void;
  onChangeDate: (date: string) => void;
}>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1 sm:gap-2 min-w-0">
        <button
          type="button"
          aria-label={`前の${VIEW_LABELS[view]}`}
          className={NAV_BUTTON}
          onClick={() => onChangeDate(moveBy(view, date, -1))}
        >
          <ChevronLeftIcon className="w-6 h-6" aria-hidden="true" />
        </button>
        {view === 'year' || view === 'month' ? (
          <YearMonth
            date={date}
            today={today}
            withMonth={view === 'month'}
            onChange={onChangeDate}
          />
        ) : (
          <input
            type="date"
            aria-label="表示する日"
            className={`${SELECT} pr-1`}
            value={date}
            onChange={(e) => {
              // 消して入れ直している途中（空）は動かさない
              if (e.target.value) onChangeDate(datePart(e.target.value));
            }}
          />
        )}
        <button
          type="button"
          aria-label={`次の${VIEW_LABELS[view]}`}
          className={NAV_BUTTON}
          onClick={() => onChangeDate(moveBy(view, date, 1))}
        >
          <ChevronRightIcon className="w-6 h-6" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`${NAV_BUTTON} px-2 sm:px-4 text-base font-bold`}
          onClick={() => onChangeDate(today)}
        >
          今日
        </button>
      </div>
      <div
        role="group"
        aria-label="カレンダーの表示"
        className="grid grid-cols-4 w-full sm:w-auto rounded-xl border-2 border-ops bg-white overflow-hidden"
      >
        {VIEWS.map((value) => (
          <ViewButton
            key={value}
            active={value === view}
            onClick={() => onChangeView(value)}
          >
            {VIEW_LABELS[value]}
          </ViewButton>
        ))}
      </div>
    </div>
  );
}

function ViewButton({
  active,
  onClick,
  children,
}: Readonly<{ active: boolean; onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-11 sm:min-w-14 text-lg font-bold outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-slate-400 ${
        active ? 'bg-ops text-white' : 'text-ops-strong hover:bg-ops-soft'
      }`}
    >
      {children}
    </button>
  );
}

function YearMonth({
  date,
  today,
  withMonth,
  onChange,
}: Readonly<{
  date: string;
  today: string;
  withMonth: boolean;
  onChange: (date: string) => void;
}>) {
  const [year, month] = date.split('-');
  return (
    <>
      <select
        aria-label="年"
        className={SELECT}
        value={Number(year)}
        onChange={(e) => onChange(`${e.target.value}-${month}-01`)}
      >
        {selectableYears(date, today).map((y) => (
          <option key={y} value={y}>
            {y}年
          </option>
        ))}
      </select>
      {withMonth && (
        <select
          aria-label="月"
          className={SELECT}
          value={Number(month)}
          onChange={(e) =>
            onChange(`${year}-${e.target.value.padStart(2, '0')}-01`)
          }
        >
          {MONTHS.map((n) => (
            <option key={n} value={n}>
              {n}月
            </option>
          ))}
        </select>
      )}
    </>
  );
}
