import { Announcement } from '@/components/member/data';
import { Circular } from '@/types/circulars';
import { Meeting } from '@/types/minutes';

/** ダッシュボードの「発信の状況」の 1 行 */
export interface PublishRow {
  id: string;
  /** 'YYYY/M/D'（日本時間） */
  date: string;
  title: string;
  /** 補足（重要度・カテゴリ・まだないものなど） */
  note: string;
  /** まだ済んでいないことがある（目立たせる） */
  pending: boolean;
}

const LIMIT = 5;
const IMPORTANCE = { 1: '必須', 2: '推奨', 3: '任意' } as const;

function jstDate(value: Date | string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' });
}

const time = (value: Date | string) => new Date(value).getTime() || 0;

export function announcementRows(items: readonly Announcement[]): PublishRow[] {
  return [...items]
    .sort((a, b) => time(b.date) - time(a.date))
    .slice(0, LIMIT)
    .map((a) => ({
      id: a.id,
      date: jstDate(a.date),
      title: a.title,
      note: IMPORTANCE[a.importance] ?? '',
      pending: false,
    }));
}

export function circularRows(items: readonly Circular[]): PublishRow[] {
  return [...items]
    .sort((a, b) => time(b.distributionDate) - time(a.distributionDate))
    .slice(0, LIMIT)
    .map((c) => ({
      id: c.id,
      date: jstDate(c.distributionDate),
      title: c.title,
      note: c.file ? c.category : 'ファイルがありません',
      pending: !c.file,
    }));
}

/** 開いた会議だけを新しい順に。議事録がまだなら分かるようにする（録音が先、議事録はあとから足す運用） */
export function meetingRows(
  items: readonly Meeting[],
  now: Date
): PublishRow[] {
  return items
    .filter((m) => time(m.StartDateTime) <= now.getTime())
    .sort((a, b) => time(b.StartDateTime) - time(a.StartDateTime))
    .slice(0, LIMIT)
    .map((m) => {
      const hasAudio = Boolean(m.audio) || (m.audios?.length ?? 0) > 0;
      return {
        id: m.id,
        date: jstDate(m.StartDateTime),
        title: m.title,
        note: m.minutes
          ? '議事録あり'
          : `議事録はまだ${hasAudio ? '（録音あり）' : ''}`,
        pending: !m.minutes,
      };
    });
}
