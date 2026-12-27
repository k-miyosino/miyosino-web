import type { Announcement } from '@/components/member/data';
import type { Circular } from '@/types/circulars';
import type { Event } from '@/types/events';
import type { Meeting } from '@/types/minutes';
import type { MemberParkingReservation } from '@/types/office';

/** 組合員専用ページのホームに出すものを選ぶ計算（画面と通信には頼らない） */

const DAY_MS = 24 * 60 * 60 * 1000;
/** 「新着」の札を付ける日数 */
const NEW_DAYS = 7;
/** 重要なお知らせを、いちばん上に出しておく日数 */
const IMPORTANT_DAYS = 30;

const JST: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Tokyo' };

const time = (value: Date | string) => new Date(value).getTime() || 0;

/** 日本時間の日付の通し番号（日数の差を、時刻に左右されずに数えるため） */
function dayNumber(value: Date | string): number {
  return Math.floor((time(value) + 9 * 60 * 60 * 1000) / DAY_MS);
}

/** 今日から数えて何日前か（未来なら負） */
function daysAgo(value: Date | string, now: Date): number {
  return dayNumber(now) - dayNumber(value);
}

/** 載ってから 7 日以内か */
export function isNew(value: Date | string, now: Date): boolean {
  const days = daysAgo(value, now);
  return days >= 0 && days < NEW_DAYS;
}

/** '12月25日'（今年でなければ年も付ける） */
export function formatDay(value: Date | string, now: Date): string {
  const date = new Date(value);
  const year = (d: Date) =>
    d.toLocaleDateString('ja-JP', { ...JST, year: 'numeric' });
  return date.toLocaleDateString('ja-JP', {
    ...JST,
    ...(year(date) === year(now) ? {} : { year: 'numeric' }),
    month: 'long',
    day: 'numeric',
  });
}

/** 出してよいお知らせ（公開で、日付が今日まで）を新しい順に */
export function publishedAnnouncements(
  items: readonly Announcement[],
  now: Date
): Announcement[] {
  return items
    .filter((a) => !a.publish || a.publish === '公開')
    .filter((a) => daysAgo(a.date, now) >= 0)
    .sort((a, b) => time(b.date) - time(a.date));
}

/** いちばん上に目立たせる、重要度が「重要」のお知らせ */
export function importantAnnouncements(
  items: readonly Announcement[],
  now: Date
): Announcement[] {
  return publishedAnnouncements(items, now).filter(
    (a) => a.importance === 1 && daysAgo(a.date, now) < IMPORTANT_DAYS
  );
}

/** 一覧の 1 行 */
export interface HomeRow {
  id: string;
  date: string;
  title: string;
  note: string;
  isNew: boolean;
}

export function circularRows(
  items: readonly Circular[],
  now: Date,
  limit: number
): HomeRow[] {
  return items
    .filter((c) => daysAgo(c.distributionDate, now) >= 0)
    .sort((a, b) => time(b.distributionDate) - time(a.distributionDate))
    .slice(0, limit)
    .map((c) => ({
      id: c.id,
      date: formatDay(c.distributionDate, now),
      title: c.title,
      note: c.category,
      isNew: isNew(c.distributionDate, now),
    }));
}

function meetingNote(m: Meeting): string {
  if (m.minutes) return '議事録あり';
  if (m.audio || m.audios?.length) return '録音あり';
  if (m.materials?.length) return '資料あり';
  return m.category;
}

/** 開いた会議だけを新しい順に */
export function meetingRows(
  items: readonly Meeting[],
  now: Date,
  limit: number
): HomeRow[] {
  return items
    .filter((m) => time(m.StartDateTime) <= now.getTime())
    .sort((a, b) => time(b.StartDateTime) - time(a.StartDateTime))
    .slice(0, limit)
    .map((m) => ({
      id: m.id,
      date: formatDay(m.StartDateTime, now),
      title: m.title,
      note: meetingNote(m),
      isNew: isNew(m.StartDateTime, now),
    }));
}

/** これからのイベントを、近い順に */
export function nextEvents(items: readonly Event[], limit: number): Event[] {
  return [...items]
    .sort((a, b) => time(a.startDateTime) - time(b.startDateTime))
    .slice(0, limit);
}

/** イベントの日付の札と、時刻・場所。0:00 は「時刻なし」（イベントのページの出し方に合わせる） */
export function eventLabels(event: Event): {
  day: string;
  weekday: string;
  detail: string;
} {
  const start = new Date(event.startDateTime);
  const clock = start.toLocaleTimeString('ja-JP', {
    ...JST,
    hour: 'numeric',
    minute: '2-digit',
  });
  return {
    day: start.toLocaleDateString('ja-JP', {
      ...JST,
      month: 'numeric',
      day: 'numeric',
    }),
    weekday: start.toLocaleDateString('ja-JP', { ...JST, weekday: 'short' }),
    detail: [clock === '0:00' ? '' : clock, event.venue]
      .filter(Boolean)
      .join('・'),
  };
}

/** 取り消していない、これからの（使っている途中も含む）予約を、近い順に */
export function upcomingReservations(
  items: readonly MemberParkingReservation[],
  isFinished: (r: MemberParkingReservation) => boolean
): MemberParkingReservation[] {
  return items
    .filter((r) => r.status === '予約中' && !isFinished(r))
    .sort((a, b) => a.start.localeCompare(b.start));
}
