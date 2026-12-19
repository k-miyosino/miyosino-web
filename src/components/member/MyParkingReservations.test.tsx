// @vitest-environment jsdom
/**
 * 組合員が見る自分の駐車場の予約（MyParkingReservations）: これからの予約と終わった予約、状態の札、読み込めないとき
 */

import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemberParkingReservation } from '@/types/office';

const fetchMock = vi.fn();

vi.mock('@/repositories/office/officeRepository', () => ({
  fetchMyParkingReservations: () => fetchMock(),
}));

import MyParkingReservations, {
  isFinished,
  yearPrefix,
} from './MyParkingReservations';

function reservation(
  id: string,
  start: string,
  end: string,
  patch: Partial<MemberParkingReservation> = {}
): MemberParkingReservation {
  return {
    id,
    parkingName: '来客-1',
    section: '広場',
    usage: '来客用',
    start,
    end,
    property: '01-101',
    reserverName: '山田 太郎',
    amount: 300,
    payment: '未収',
    paidOn: '',
    status: '予約中',
    ...patch,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('自分の駐車場の予約', () => {
  it('終わったかは日本時間で比べる', () => {
    const r = reservation('1', '2026-12-20T17:00', '2026-12-20T19:00');
    expect(isFinished(r, new Date('2026-12-20T09:59:00Z'))).toBe(false);
    expect(isFinished(r, new Date('2026-12-20T10:00:00Z'))).toBe(true);
  });

  it('今年でない予約には年を付け、料金が 0 円なら「無料」の札にする', async () => {
    const now = new Date('2026-12-19T03:00:00Z');
    expect(yearPrefix('2026-08-13T10:00', now)).toBe('');
    expect(yearPrefix('2027-01-02T10:00', now)).toBe('2027年 ');
    fetchMock.mockResolvedValue([
      reservation('6', '2099-12-29T10:00', '2099-12-29T15:00', { amount: 0 }),
    ]);
    render(<MyParkingReservations />);
    expect(await screen.findByText('無料')).toBeTruthy();
  });

  it('これからの予約を出し、終わった予約はたたんで出す。状態の札を付ける', async () => {
    fetchMock.mockResolvedValue([
      reservation('5', '2099-12-20T17:00', '2099-12-20T19:00'),
      reservation('4', '2099-12-10T10:00', '2099-12-10T12:00', {
        payment: '受領済み',
        paidOn: '2099-12-10',
      }),
      reservation('3', '2099-12-01T10:00', '2099-12-01T12:00', {
        status: '取り消し',
      }),
      reservation('1', '2020-01-01T10:00', '2020-01-01T12:00'),
    ]);
    render(<MyParkingReservations />);
    const upcoming = await screen.findByRole('list', {
      name: 'これからの予約',
    });
    expect(upcoming.querySelectorAll('li')).toHaveLength(3);
    expect(within(upcoming).getByText('未払い')).toBeTruthy();
    expect(
      within(upcoming).getByText('お支払い済み（2099-12-10）')
    ).toBeTruthy();
    expect(within(upcoming).getByText('取り消し')).toBeTruthy();
    expect(screen.getByText('終わった予約（1 件。この 1 年）')).toBeTruthy();
  });

  it('予約がなければそう出す', async () => {
    fetchMock.mockResolvedValue([]);
    render(<MyParkingReservations />);
    expect(
      await screen.findByText('この 1 年の予約はありません。')
    ).toBeTruthy();
  });

  it('予約のアプリをまだ設定していなければ、欄ごと出さない', async () => {
    fetchMock.mockResolvedValue(null);
    const { container } = render(<MyParkingReservations />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(container.innerHTML).toBe(''));
  });

  it('読み込めなければ知らせる', async () => {
    fetchMock.mockRejectedValue(new Error('500'));
    render(<MyParkingReservations />);
    expect(
      await screen.findByText(
        '予約を読み込めませんでした。時間をおいて、もう一度開いてください。'
      )
    ).toBeTruthy();
  });
});
