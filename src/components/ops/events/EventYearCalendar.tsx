'use client';

import {
  addMonths,
  monthCalendarDays,
} from '@/components/member/office/officeReservations';
import { KohoEvent } from '@/types/koho';
import { datePart, eventsOnDay } from './eventDraft';

/** 年の表示。12 か月を並べ、予定のある日に色を付ける。月を押すと、その月を開く */
export default function EventYearCalendar({
  year,
  today,
  events,
  onPickMonth,
}: Readonly<{
  /** YYYY */
  year: string;
  today: string;
  events: KohoEvent[];
  /** YYYY-MM */
  onPickMonth: (month: string) => void;
}>) {
  const months = Array.from({ length: 12 }, (_, i) =>
    addMonths(`${year}-01`, i)
  );
  return (
    <section
      aria-label={`${year}年のカレンダー`}
      className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3"
    >
      {months.map((month) => (
        <MonthCard
          key={month}
          month={month}
          today={today}
          events={events.filter(
            (e) =>
              e.start.slice(0, 7) <= month &&
              month <= datePart(e.end ?? e.start).slice(0, 7)
          )}
          onPick={() => onPickMonth(month)}
        />
      ))}
    </section>
  );
}

function MonthCard({
  month,
  today,
  events,
  onPick,
}: Readonly<{
  month: string;
  today: string;
  events: KohoEvent[];
  onPick: () => void;
}>) {
  const name = `${Number(month.slice(5))}月`;
  const isThisMonth = today.startsWith(month);
  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={`${name} 予定 ${events.length} 件`}
      aria-current={isThisMonth ? 'date' : undefined}
      className={`rounded-2xl border bg-white p-2 sm:p-3 flex flex-col gap-2 text-left hover:border-ops hover:bg-ops-soft/30 ${
        isThisMonth ? 'border-ops ring-1 ring-ops' : 'border-slate-300'
      }`}
    >
      <span className="flex items-baseline justify-between gap-1">
        <span className="text-lg font-bold">{name}</span>
        <span className="text-sm text-gray-600">
          {events.length > 0 ? `${events.length} 件` : ''}
        </span>
      </span>
      <span className="grid grid-cols-7 text-center text-sm leading-6">
        {monthCalendarDays(month).map((date) => (
          <span key={date} className={dayClass(date, month, today, events)}>
            {date.startsWith(month) ? Number(date.slice(8)) : ''}
          </span>
        ))}
      </span>
    </button>
  );
}

function dayClass(
  date: string,
  month: string,
  today: string,
  events: KohoEvent[]
): string {
  if (!date.startsWith(month)) return '';
  if (date === today) return 'rounded bg-ops text-white font-bold';
  return eventsOnDay(events, date).length > 0
    ? 'rounded bg-ops-soft text-ops-strong font-bold'
    : 'text-gray-700';
}
