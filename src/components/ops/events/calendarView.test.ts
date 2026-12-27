/**
 * 年・月・週・日の表示の計算（calendarView.ts）
 */

import { describe, expect, it } from 'vitest';
import { KohoEvent } from '@/types/koho';
import { hourRange, layoutDay, moveBy, weekDays } from './calendarView';

const event = (id: string, start: string, end: string | null): KohoEvent => ({
  id,
  revision: '1',
  title: id,
  start,
  end,
  venue: '',
  category: '',
  owners: [],
  description: '',
});

describe('動く先', () => {
  it('年・月は 1 日へ、週・日は同じ数だけ動く。年をまたげる', () => {
    expect(moveBy('year', '2027-03-31', -1)).toBe('2026-03-01');
    expect(moveBy('month', '2026-12-31', 1)).toBe('2027-01-01');
    expect(moveBy('week', '2026-12-27', 1)).toBe('2027-01-03');
    expect(moveBy('day', '2027-01-01', -1)).toBe('2026-12-31');
  });

  it('週は日曜から土曜まで', () => {
    const days = weekDays('2027-01-01');
    expect([days[0], days[6]]).toEqual(['2026-12-27', '2027-01-02']);
  });
});

describe('時間の表', () => {
  const day = '2027-01-10';

  it('重なるものは横に並べ、重ならないものは幅いっぱいに戻す', () => {
    const { timed } = layoutDay(
      [
        event('a', `${day}T10:00`, `${day}T12:00`),
        event('b', `${day}T11:00`, `${day}T13:00`),
        event('c', `${day}T12:00`, `${day}T12:30`),
        event('d', `${day}T15:00`, null),
      ],
      day
    );
    expect(timed.map((t) => [t.event.id, t.lane, t.lanes])).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 0, 2],
      ['d', 0, 1],
    ]);
    // 終わりがなければ 1 時間
    expect(timed[3].to - timed[3].from).toBe(60);
  });

  it('終日と、前の日から続くものは表の上に出す。次の日へ続くものは 24 時まで', () => {
    const events = [
      event('allday', `${day}T00:00`, null),
      event('camp', '2027-01-09T18:00', `${day}T09:00`),
      event('night', `${day}T22:00`, '2027-01-11T06:00'),
      event('late', `${day}T23:50`, `${day}T23:55`),
    ];
    const { untimed, timed } = layoutDay(events, day);
    expect(untimed.map((e) => e.id)).toEqual(['camp', 'allday']);
    expect(timed.map((t) => [t.event.id, t.from, t.to])).toEqual([
      ['night', 1320, 1440],
      ['late', 1410, 1440],
    ]);
  });

  it('ふだんは 8 時から 21 時。早い・遅い予定があれば広げる', () => {
    expect(hourRange([])).toEqual([8, 21]);
    const { timed } = layoutDay(
      [
        event('a', `${day}T06:30`, `${day}T07:00`),
        event('b', `${day}T21:00`, `${day}T22:15`),
      ],
      day
    );
    expect(hourRange(timed)).toEqual([6, 23]);
  });
});
