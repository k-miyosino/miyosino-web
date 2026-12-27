/** ホームに出すものの選び方: 日付の扱い（日本時間）、新着、重要なお知らせ、会議・イベント・予約の並び */

import { describe, expect, it } from 'vitest';
import type { Announcement } from '@/components/member/data';
import type { Circular } from '@/types/circulars';
import type { Event } from '@/types/events';
import type { Meeting } from '@/types/minutes';
import type { MemberParkingReservation } from '@/types/office';
import {
  circularRows,
  eventLabels,
  formatDay,
  importantAnnouncements,
  isNew,
  meetingRows,
  nextEvents,
  publishedAnnouncements,
  upcomingReservations,
} from './homeView';

// 日本時間の 2026-12-27 8:00（UTC ではまだ 26 日）
const NOW = new Date('2026-12-26T23:00:00Z');

function announcement(
  id: string,
  date: string,
  patch: Partial<Announcement> = {}
): Announcement {
  return {
    id,
    title: `お知らせ${id}`,
    description: '',
    importance: 2,
    date: new Date(date),
    publish: '公開',
    ...patch,
  };
}
const ids = (items: readonly { id: string }[]) => items.map((i) => i.id);

describe('日付', () => {
  it('新着は、日本時間で今日を入れて 7 日以内。未来は付けない', () => {
    expect(isNew('2026-12-27', NOW)).toBe(true);
    expect(isNew('2026-12-21', NOW)).toBe(true);
    expect(isNew('2026-12-20', NOW)).toBe(false);
    expect(isNew('2026-12-28', NOW)).toBe(false);
  });

  it('今年でなければ年を付ける', () => {
    expect(formatDay('2026-12-25', NOW)).toBe('12月25日');
    expect(formatDay('2025-12-25', NOW)).toBe('2025年12月25日');
  });
});

describe('お知らせ', () => {
  it('準備中と未来の日付は出さず、新しい順に並べる', () => {
    const items = [
      announcement('1', '2026-12-01'),
      announcement('2', '2026-12-27'),
      announcement('3', '2026-12-28'),
      announcement('4', '2026-12-10', { publish: '準備中' }),
    ];
    expect(ids(publishedAnnouncements(items, NOW))).toEqual(['2', '1']);
  });

  it('重要なお知らせは、重要度が「重要」で 30 日以内のものだけ', () => {
    const items = [
      announcement('1', '2026-12-20', { importance: 1 }),
      announcement('2', '2026-11-01', { importance: 1 }),
      announcement('3', '2026-12-25'),
    ];
    expect(ids(importantAnnouncements(items, NOW))).toEqual(['1']);
  });
});

describe('資料・会議・イベント・予約', () => {
  it('配布日が未来の資料は出さない', () => {
    const circular = (id: string, distributionDate: string) =>
      ({ id, title: id, distributionDate, category: '広報' }) as Circular;
    const rows = circularRows(
      [
        circular('1', '2026-12-01'),
        circular('2', '2027-01-05'),
        circular('3', '2026-12-22'),
      ],
      NOW,
      2
    );
    expect(ids(rows)).toEqual(['3', '1']);
    expect(rows.map((r) => r.isNew)).toEqual([true, false]);
  });

  it('会議は開いたものだけを出し、議事録・録音・資料があるかを付ける', () => {
    const file = { fileKey: 'k', name: 'a' };
    const meeting = (
      id: string,
      StartDateTime: string,
      patch: Partial<Meeting> = {}
    ) =>
      ({
        id,
        title: id,
        StartDateTime,
        category: '理事会',
        ...patch,
      }) as Meeting;
    const rows = meetingRows(
      [
        meeting('1', '2026-12-05T10:00:00Z', { audios: [file] }),
        meeting('2', '2026-12-19T10:00:00Z', { minutes: file }),
        meeting('3', '2027-01-09T10:00:00Z'),
        meeting('4', '2026-11-05T10:00:00Z', { materials: [file] }),
        meeting('5', '2026-10-05T10:00:00Z'),
      ],
      NOW,
      10
    );
    expect(ids(rows)).toEqual(['2', '1', '4', '5']);
    expect(rows.map((r) => r.note)).toEqual([
      '議事録あり',
      '録音あり',
      '資料あり',
      '理事会',
    ]);
  });

  it('イベントは近い順。0:00 は時刻なしとして場所だけ出す', () => {
    const event = (id: string, startDateTime: string) =>
      ({ id, title: id, startDateTime, venue: '集会所' }) as Event;
    const items = [
      event('1', '2027-01-17T00:30:00Z'),
      event('2', '2027-01-09T15:00:00Z'),
    ];
    expect(ids(nextEvents(items, 1))).toEqual(['2']);
    expect(eventLabels(items[0])).toEqual({
      day: '1/17',
      weekday: '日',
      detail: '9:30・集会所',
    });
    expect(eventLabels(items[1])).toEqual({
      day: '1/10',
      weekday: '日',
      detail: '集会所',
    });
  });

  it('予約は、取り消しと終わったものを除いて近い順', () => {
    const reservation = (id: string, start: string, status = '予約中') =>
      ({ id, start, status }) as MemberParkingReservation;
    const items = [
      reservation('1', '2027-01-05T09:00'),
      reservation('2', '2027-01-03T09:00'),
      reservation('3', '2027-01-04T09:00', '取り消し'),
      reservation('4', '2026-12-01T09:00'),
    ];
    expect(ids(upcomingReservations(items, (r) => r.id === '4'))).toEqual([
      '2',
      '1',
    ]);
  });
});
