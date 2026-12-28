// @vitest-environment jsdom
/** 団地の予定: はじめにカレンダーを出し、一覧へ切り替えられる */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Event } from '@/types/events';
import EventsContent from './EventsContent';

const event = (
  id: string,
  title: string,
  start: string,
  end = '',
  category = '行事'
) =>
  ({
    id,
    title,
    startDateTime: start,
    endDateTime: end,
    category,
    owner: '自治会',
    description: '',
    venue: '',
  }) as unknown as Event;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 9) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('はじめにカレンダーを出し、この月のイベントを日付の順に並べる', () => {
  render(
    <EventsContent
      upcomingEvents={[
        event('3', '新年会', '2027-01-10T10:00:00'),
        event(
          '2',
          '年末夜警',
          '2026-12-29T19:00:00',
          '2026-12-30T21:00:00',
          'その他'
        ),
      ]}
      pastEvents={[event('1', 'もちつき大会', '2026-12-13T09:00:00')]}
    />
  );
  expect(
    screen.getByRole('heading', { name: '予定のカレンダー' })
  ).toBeTruthy();
  const month = screen.getByRole('heading', { name: '12月の予定' });
  const items = within(month.parentElement!).getAllByRole('listitem');
  // 2 日続くイベントも 1 回だけ。次の月のものは出さない
  expect(items).toHaveLength(2);
  expect(items[0].textContent).toMatch(/12月13日（日）.*もちつき大会/);
  expect(items[1].textContent).toMatch(/12月29日（火）.*年末夜警/);

  // 升目にはカテゴリを出す。「その他」は種類が伝わらないので、名前だけにする
  const cell = screen.getByRole('button', {
    name: '09:00 行事 もちつき大会',
  });
  expect(within(cell).getAllByText('行事')).toHaveLength(2);
  expect(within(cell).getAllByText('もちつき大会')).toHaveLength(1);
  const other = screen.getByRole('button', { name: '21:00 まで 年末夜警' });
  expect(within(other).getAllByText('年末夜警')).toHaveLength(2);
  expect(items[0].textContent).toContain('行事');
  expect(items[1].textContent).not.toContain('その他');
  // 12 月は 5 週。次の月だけの週（1月3日〜9日）は出さない
  expect(screen.getAllByText('2')).toHaveLength(2);
  expect(screen.getAllByText('9')).toHaveLength(1);

  fireEvent.click(screen.getByRole('button', { name: '一覧' }));
  expect(screen.getByRole('heading', { name: '予定の一覧' })).toBeTruthy();
});
