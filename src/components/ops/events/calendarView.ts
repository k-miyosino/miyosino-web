import {
  addDays,
  addMonths,
  weekday,
} from '@/components/member/office/officeReservations';
import { KohoEvent } from '@/types/koho';
import { datePart, eventSpan, eventsOnDay, timePart } from './eventDraft';

/** 予定のカレンダーの表示（年・月・週・日）の計算。画面の部品を持たない */

export type CalendarView = 'year' | 'month' | 'week' | 'day';

export const VIEW_LABELS: Record<CalendarView, string> = {
  year: '年',
  month: '月',
  week: '週',
  day: '日',
};

/** 前・次へ動いた先の日。年・月は、その月の 1 日にする */
export function moveBy(view: CalendarView, date: string, step: number): string {
  if (view === 'week') return addDays(date, 7 * step);
  if (view === 'day') return addDays(date, step);
  const months = view === 'year' ? 12 * step : step;
  return `${addMonths(date.slice(0, 7), months)}-01`;
}

/** その日を含む週（日曜から土曜） */
export function weekDays(date: string): string[] {
  const sunday = addDays(date, -weekday(date));
  return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
}

/** 時間の表に置く予定。分は 0:00 から数える */
export interface TimedEvent {
  event: KohoEvent;
  from: number;
  to: number;
  /** 同じ時間に重なるものを横に並べるときの、列と列の数 */
  lane: number;
  lanes: number;
}

const DAY_MINUTES = 24 * 60;
/** 短い予定も名前が読めるように、少なくともこの長さで置く */
const MIN_MINUTES = 30;

function minutes(local: string): number {
  const [h, m] = timePart(local).split(':').map(Number);
  return h * 60 + m;
}

/**
 * その日の予定を、時刻のあるもの（時間の表に置く）と、ないもの（表の上に並べる）に分ける。
 * 0:00 は「時刻なし」なので、前の日から続くものも表の上に出す
 */
export function layoutDay(
  events: readonly KohoEvent[],
  date: string
): { untimed: KohoEvent[]; timed: TimedEvent[] } {
  const untimed: KohoEvent[] = [];
  const timed: TimedEvent[] = [];
  for (const event of eventsOnDay(events, date)) {
    const [start, end] = eventSpan(event);
    if (datePart(start) !== date || timePart(start) === '00:00') {
      untimed.push(event);
      continue;
    }
    const from = Math.min(minutes(start), DAY_MINUTES - MIN_MINUTES);
    const to = datePart(end) === date ? minutes(end) : DAY_MINUTES;
    timed.push({
      event,
      from,
      to: Math.max(to, from + MIN_MINUTES),
      lane: 0,
      lanes: 1,
    });
  }
  assignLanes(timed);
  return { untimed, timed };
}

/** 重なりのひとつながりごとに列を割り当てる（timed は始まりの早い順） */
function assignLanes(timed: TimedEvent[]) {
  let group: TimedEvent[] = [];
  let laneEnds: number[] = [];
  const close = () => {
    for (const item of group) item.lanes = laneEnds.length;
    group = [];
    laneEnds = [];
  };
  for (const item of timed) {
    if (laneEnds.every((end) => end <= item.from)) close();
    const free = laneEnds.findIndex((end) => end <= item.from);
    item.lane = free < 0 ? laneEnds.length : free;
    laneEnds[item.lane] = item.to;
    group.push(item);
  }
  close();
}

/** 時間の表に出す範囲（時）。ふだんは 8 時から 21 時で、その外に予定があれば広げる */
export function hourRange(timed: readonly TimedEvent[]): [number, number] {
  return [
    Math.min(8, ...timed.map((item) => Math.floor(item.from / 60))),
    Math.max(21, ...timed.map((item) => Math.ceil(item.to / 60))),
  ];
}
