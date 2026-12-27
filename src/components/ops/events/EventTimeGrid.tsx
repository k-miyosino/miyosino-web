'use client';

import { ColorScheme } from '@/components/member/colorSchemes';
import { weekday } from '@/components/member/office/officeReservations';
import { KohoEvent } from '@/types/koho';
import { TimedEvent, hourRange, layoutDay } from './calendarView';
import { dayLabel, whenLabel } from './eventDraft';
import { WEEKDAYS, weekdayColor } from './weekdays';

/** 1 時間の高さ（px） */
const HOUR_HEIGHT = 48;

interface Props {
  /** 並べる日（日の表示は 1 日、週の表示は 7 日） */
  dates: string[];
  today: string;
  selected: string;
  events: KohoEvent[];
  colorOf: (category: string) => ColorScheme;
  /** 日の見出し・予定を押したとき */
  onPickDay: (date: string) => void;
  /** 空いている時間を押したとき（HH:mm） */
  onAddAt: (date: string, time: string) => void;
}

/** 縦が時間の表。空いている時間を押すと、その時刻から登録できる */
export default function EventTimeGrid(props: Readonly<Props>) {
  const { dates, today, selected, events, colorOf, onPickDay } = props;
  const days = dates.map((date) => ({ date, ...layoutDay(events, date) }));
  const [first, last] = hourRange(days.flatMap((day) => day.timed));
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  const columns = {
    gridTemplateColumns: `3.25rem repeat(${dates.length}, minmax(0, 1fr))`,
  };
  return (
    <div className="bg-white border border-slate-300 rounded-2xl overflow-hidden">
      <div
        className="grid bg-slate-100 border-b border-slate-300"
        style={columns}
      >
        <span />
        {dates.map((date) => (
          <DayHeading
            key={date}
            date={date}
            isToday={date === today}
            isSelected={date === selected}
            onPick={() => onPickDay(date)}
          />
        ))}
      </div>
      {days.some((day) => day.untimed.length > 0) && (
        <div className="grid border-b border-slate-300" style={columns}>
          <span className="p-1 text-sm text-gray-600 text-right">終日</span>
          {days.map(({ date, untimed }) => (
            <div
              key={date}
              className="min-w-0 border-l border-slate-200 p-1 flex flex-col gap-1"
            >
              {untimed.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  className={`min-h-8 truncate rounded px-1.5 text-sm font-bold text-left ${colorOf(event.category).bg} ${colorOf(event.category).text}`}
                  onClick={() => onPickDay(date)}
                >
                  {event.title}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="grid" style={columns}>
        <div>
          {hours.map((hour) => (
            <div
              key={hour}
              className="px-1 text-sm text-gray-600 text-right"
              style={{ height: HOUR_HEIGHT }}
            >
              {hour}:00
            </div>
          ))}
        </div>
        {days.map(({ date, timed }) => (
          <DayColumn
            key={date}
            {...props}
            date={date}
            timed={timed}
            hours={hours}
          />
        ))}
      </div>
    </div>
  );
}

function DayHeading({
  date,
  isToday,
  isSelected,
  onPick,
}: Readonly<{
  date: string;
  isToday: boolean;
  isSelected: boolean;
  onPick: () => void;
}>) {
  const day = weekday(date);
  return (
    <button
      type="button"
      aria-label={dayLabel(date)}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      onClick={onPick}
      className={`min-h-12 border-l border-slate-200 flex items-center justify-center text-base font-bold hover:bg-ops-soft ${weekdayColor(day)} ${
        isSelected ? 'ring-3 ring-inset ring-ops' : ''
      }`}
    >
      <span
        className={
          isToday
            ? 'flex items-center justify-center w-8 h-8 rounded-full bg-ops text-white'
            : ''
        }
      >
        {Number(date.slice(8))}
      </span>
      （{WEEKDAYS[day]}）
    </button>
  );
}

function DayColumn({
  date,
  timed,
  hours,
  colorOf,
  onPickDay,
  onAddAt,
}: Readonly<Props & { date: string; timed: TimedEvent[]; hours: number[] }>) {
  const top = (minutes: number) =>
    ((minutes - hours[0] * 60) / 60) * HOUR_HEIGHT;
  return (
    <div className="relative min-w-0 border-l border-slate-200">
      {hours.map((hour) => (
        // キーボードでは「この日に予定を登録する」を使えるので、1 時間ずつは止まらない
        <button
          key={hour}
          type="button"
          tabIndex={-1}
          aria-label={`${dayLabel(date)} ${hour}時から登録する`}
          className="block w-full border-b border-slate-200 hover:bg-ops-soft/60"
          style={{ height: HOUR_HEIGHT }}
          onClick={() => onAddAt(date, `${String(hour).padStart(2, '0')}:00`)}
        />
      ))}
      {timed.map(({ event, from, to, lane, lanes }) => {
        const color = colorOf(event.category);
        return (
          <button
            key={event.id}
            type="button"
            aria-label={`${event.title} ${whenLabel(event)}`}
            className={`absolute overflow-hidden rounded-md border-l-4 px-1 text-left text-sm leading-tight flex flex-col justify-start ${color.bg} ${color.text} ${color.borderStrong}`}
            style={{
              top: top(from) + 1,
              height: ((to - from) / 60) * HOUR_HEIGHT - 2,
              left: `calc(${(lane / lanes) * 100}% + 1px)`,
              width: `calc(${100 / lanes}% - 2px)`,
            }}
            onClick={() => onPickDay(date)}
          >
            <span className="font-bold wrap-anywhere">{event.title}</span>
            <span>{whenLabel(event)}</span>
          </button>
        );
      })}
    </div>
  );
}
