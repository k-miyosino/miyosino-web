// @vitest-environment jsdom
/**
 * 駐車場 × 時間の表（ParkingReservationGrid）: 空いている時・予約の帯を押したときに返すもの、予約できない日の行
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParkingReservation, ParkingSpace } from '@/types/office';
import ParkingReservationGrid from './ParkingReservationGrid';

const space: ParkingSpace = {
  id: '1',
  code: 'A-1',
  section: 'A',
  number: '1',
  name: 'A-1',
  usage: '来客用',
  availability: '使用可',
  pricePerNight: 300,
  periods: [],
};
const office: ParkingSpace = {
  ...space,
  id: '2',
  code: 'A-A',
  name: 'A-A',
  usage: '事務所用',
  periods: [{ label: '年末年始', start: '2026-12-29', end: '2027-01-03' }],
};
const reservation: ParkingReservation = {
  id: '90',
  revision: '1',
  parking: 'A-1',
  section: 'A',
  parkingName: 'A-1',
  usage: '来客用',
  start: '2026-12-20T18:00',
  end: '2026-12-21T09:00',
  property: '01-101',
  reserver: 'u',
  reserverName: '練習 太郎',
  proxy: false,
  guestName: '',
  carNumber: '',
  amount: 300,
  payment: '未収',
  paidOn: '',
  status: '予約中',
  clerk: '',
  note: '',
};

afterEach(() => {
  cleanup();
});

describe('駐車場 × 時間の表', () => {
  it('空いている時を押すと、その駐車場と時を返す。予約の帯を押すと、その予約を返す', () => {
    const onPickFree = vi.fn();
    const onPickReservation = vi.fn();
    render(
      <ParkingReservationGrid
        date="2026-12-20"
        spaces={[space]}
        reservations={[reservation]}
        onPickFree={onPickFree}
        onPickReservation={onPickReservation}
      />
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'A-1 9時から予約する' })
    );
    expect(onPickFree).toHaveBeenCalledWith(space, 9);
    // 予約のある 18 時からは押せない
    expect(
      screen.queryByRole('button', { name: 'A-1 18時から予約する' })
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^予約 .*練習 太郎/ }));
    expect(onPickReservation).toHaveBeenCalledWith(reservation);
  });

  it('予約できない日の行には、時のボタンを出さない', () => {
    render(
      <ParkingReservationGrid
        date="2026-12-20"
        spaces={[office]}
        reservations={[]}
        onPickFree={() => {}}
        onPickReservation={() => {}}
      />
    );
    expect(screen.getByText(/予約できません/)).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
