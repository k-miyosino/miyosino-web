'use client';

import { ColorScheme } from '@/components/member/colorSchemes';
import { weekday } from '@/components/member/office/officeReservations';
import { KohoEvent } from '@/types/koho';
import { dayLabel, eventsOnDay, whenLabel } from './eventDraft';
import { weekdayColor } from './weekdays';

/** スマホの週の表示。7 日を横に並べると名前が読めないので、日ごとの一覧にする */
export default function EventWeekList({
  dates,
  today,
  selected,
  events,
  colorOf,
  onPickDay,
}: Readonly<{
  dates: string[];
  today: string;
  selected: string;
  events: KohoEvent[];
  colorOf: (category: string) => ColorScheme;
  onPickDay: (date: string) => void;
}>) {
  return (
    <ul className="bg-white border border-slate-300 rounded-2xl overflow-hidden divide-y divide-slate-200">
      {dates.map((date) => {
        const dayEvents = eventsOnDay(events, date);
        return (
          <li key={date}>
            <button
              type="button"
              aria-pressed={date === selected}
              aria-current={date === today ? 'date' : undefined}
              onClick={() => onPickDay(date)}
              className={`w-full min-h-14 p-3 flex flex-col gap-2 text-left hover:bg-ops-soft/50 ${
                date === selected ? 'ring-3 ring-inset ring-ops' : ''
              }`}
            >
              <span
                className={`text-base font-bold ${weekdayColor(weekday(date))}`}
              >
                {dayLabel(date)}
                {date === today && (
                  <span className="ml-2 rounded-full bg-ops text-white text-sm px-2 py-0.5">
                    今日
                  </span>
                )}
              </span>
              {dayEvents.map((event) => (
                <span
                  key={event.id}
                  className={`w-full rounded-md border-l-4 px-2 py-1 text-base ${colorOf(event.category).bg} ${colorOf(event.category).text} ${colorOf(event.category).borderStrong}`}
                >
                  <span className="block font-bold wrap-anywhere">
                    {event.title}
                  </span>
                  <span className="block text-sm">{whenLabel(event)}</span>
                </span>
              ))}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
