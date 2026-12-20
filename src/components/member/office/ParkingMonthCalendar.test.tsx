// @vitest-environment jsdom
/**
 * 月のカレンダー（ParkingMonthCalendar）: 日ごとの予約の数・空き、予約できない日、月の移動、日を押したとき
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParkingReservation, ParkingSpace } from '@/types/office';
import ParkingMonthCalendar, { selectableYears } from './ParkingMonthCalendar';

afterEach(cleanup);

function space(patch: Partial<ParkingSpace>): ParkingSpace {
  return {
    id: '1',
    code: '広場-1',
    section: '広場',
    number: '1',
    name: '広場-1',
    usage: '来客用',
    availability: '使用可',
    pricePerNight: 300,
    periods: [],
    ...patch,
  };
}

const spaces = [
  space({ code: '広場-1' }),
  space({ code: '広場-2' }),
  space({
    code: 'A-A',
    usage: '事務所用',
    periods: [{ label: '年末年始', start: '2026-12-29', end: '2027-01-03' }],
  }),
];

const reservations: ParkingReservation[] = [
  {
    id: '1',
    revision: '1',
    parking: '広場-1',
    section: '広場',
    parkingName: '広場-1',
    usage: '来客用',
    start: '2026-12-24T18:00',
    end: '2026-12-25T09:00',
    property: '01-101',
    reserver: 'u',
    reserverName: '山田',
    proxy: false,
    guestName: '',
    carNumber: '',
    amount: 300,
    payment: '未収',
    paidOn: '',
    status: '予約中',
    clerk: '',
    note: '',
  },
];

function renderCalendar(
  props: Partial<Parameters<typeof ParkingMonthCalendar>[0]> = {}
) {
  const onPickDay = vi.fn();
  const onChangeMonth = vi.fn();
  render(
    <ParkingMonthCalendar
      month="2026-12"
      today="2026-12-20"
      selected="2026-12-20"
      spaces={spaces}
      reservations={reservations}
      onChangeMonth={onChangeMonth}
      onPickDay={onPickDay}
      {...props}
    />
  );
  return { onPickDay, onChangeMonth };
}

describe('ParkingMonthCalendar', () => {
  it('日ごとに予約の数と空きの台数を出す（期間の外の駐車場は数えない）', () => {
    renderCalendar();
    expect(
      screen.getByRole('button', { name: '12月24日 予約 1 件、空き 1 台' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '12月26日 予約 0 件、空き 2 台' })
    ).toBeTruthy();
    // 年末年始は事務所用も予約できる
    expect(
      screen.getByRole('button', { name: '12月30日 予約 0 件、空き 3 台' })
    ).toBeTruthy();
  });

  it('予約できる駐車場がない日は「予約できません」', () => {
    renderCalendar({ spaces: [spaces[2]] });
    expect(
      screen.getByRole('button', { name: '12月20日 予約できません' })
    ).toBeTruthy();
  });

  it('日を押すと、その日を知らせる', () => {
    const { onPickDay } = renderCalendar();
    fireEvent.click(screen.getByRole('button', { name: /^12月24日/ }));
    expect(onPickDay).toHaveBeenCalledWith('2026-12-24');
  });

  it('前の月・次の月で動かす。今月でなければ「今月」で戻る', () => {
    const { onChangeMonth } = renderCalendar({ month: '2027-01' });
    fireEvent.click(screen.getByRole('button', { name: '← 前の月' }));
    fireEvent.click(screen.getByRole('button', { name: '次の月 →' }));
    fireEvent.click(screen.getByRole('button', { name: '今月' }));
    expect(onChangeMonth.mock.calls).toEqual([
      ['2026-12'],
      ['2027-02'],
      ['2026-12'],
    ]);
  });

  it('今月を表示しているときは「今月」を出さない。今日に印を付ける', () => {
    renderCalendar();
    expect(screen.queryByRole('button', { name: '今月' })).toBeNull();
    expect(
      screen
        .getByRole('button', { name: /^12月20日/ })
        .getAttribute('aria-current')
    ).toBe('date');
  });

  it('読み込み中は数を出さない', () => {
    renderCalendar({ reservations: null });
    expect(
      screen.getByRole('button', { name: '12月24日 読み込み中' })
    ).toBeTruthy();
  });

  it('年と月をプルダウンで選んで動かす', () => {
    const { onChangeMonth } = renderCalendar();
    const yearSelect = screen.getByRole('combobox', { name: '年' });
    const monthSelect = screen.getByRole('combobox', { name: '月' });
    expect((yearSelect as HTMLSelectElement).value).toBe('2026');
    expect((monthSelect as HTMLSelectElement).value).toBe('12');
    fireEvent.change(monthSelect, { target: { value: '8' } });
    fireEvent.change(yearSelect, { target: { value: '2028' } });
    expect(onChangeMonth.mock.calls).toEqual([['2026-08'], ['2028-12']]);
  });
});

describe('selectableYears', () => {
  it('今日の年の前の年から 2 年後まで', () => {
    expect(selectableYears('2026-12', '2026-12-20')).toEqual([
      2025, 2026, 2027, 2028,
    ]);
  });

  it('表示中の年がその外なら、そこまで広げる', () => {
    expect(selectableYears('2030-01', '2026-12-20')).toEqual([
      2025, 2026, 2027, 2028, 2029, 2030,
    ]);
    expect(selectableYears('2023-05', '2026-12-20')[0]).toBe(2023);
  });
});
