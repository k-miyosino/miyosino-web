// @vitest-environment jsdom
/**
 * 来客用・臨時駐車場の予約の入力（ParkingReservationForm）: 住戸から予約者が入ること、外部の人の予約、
 * 料金の見込み、変更・取り消しで送る内容。office Worker への通信は差し替える
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfficeUnit, ParkingReservation, ParkingSpace } from '@/types/office';

const createMock = vi.fn();
const updateMock = vi.fn();
const cancelMock = vi.fn();

vi.mock('@/repositories/office/officeRepository', () => {
  class OfficeInputError extends Error {
    constructor(readonly messages: string[]) {
      super(messages.join(' / '));
    }
  }
  return {
    OfficeInputError,
    createParkingReservation: (input: unknown) => createMock(input),
    updateParkingReservation: (id: string, input: unknown) =>
      updateMock(id, input),
    cancelParkingReservation: (id: string) => cancelMock(id),
  };
});

import ParkingReservationForm from './ParkingReservationForm';
import { OfficeInputError } from '@/repositories/office/officeRepository';

const spaces: ParkingSpace[] = [
  {
    id: '1',
    code: '来客-1',
    section: '広場',
    number: '1',
    name: '来客-1',
    usage: '来客用',
    availability: '使用可',
    pricePerNight: 300,
    periods: [],
  },
];

const units: OfficeUnit[] = [
  {
    id: '1',
    name: '01-101',
    building: '01',
    room: '101',
    owner: {
      display: '01-101山田',
      userCode: '01101yamada',
      startDate: '2020-04-01',
      fullName: '山田 太郎',
    },
    ownerConflict: false,
  },
  {
    id: '2',
    name: '01-102',
    building: '01',
    room: '102',
    owner: null,
    ownerConflict: false,
  },
];

const existing: ParkingReservation = {
  id: '9',
  revision: '4',
  parking: '来客-1',
  section: '広場',
  parkingName: '来客-1',
  usage: '来客用',
  start: '2026-12-20T17:00',
  end: '2026-12-20T19:00',
  property: '01-101',
  reserver: '01101yamada',
  reserverName: '山田 太郎',
  proxy: false,
  guestName: '山田 花子',
  carNumber: '',
  amount: 300,
  payment: '未収',
  paidOn: '',
  status: '予約中',
  clerk: 'clerk-a',
  note: '',
};

const onDone = vi.fn();

function renderCreate() {
  render(
    <ParkingReservationForm
      target={{
        mode: 'create',
        parking: '来客-1',
        start: '2026-12-20T17:00',
        end: '2026-12-20T19:00',
      }}
      spaces={spaces}
      units={units}
      onDone={onDone}
      onClose={() => {}}
    />
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('予約の入力', () => {
  it('住戸を選ぶと所有中の組合員が予約者になり、料金の見込みを付けて送る', async () => {
    createMock.mockResolvedValue({ id: '77', amount: 300 });
    renderCreate();
    fireEvent.change(screen.getByLabelText('号棟'), {
      target: { value: '01' },
    });
    fireEvent.change(screen.getByLabelText('部屋'), {
      target: { value: '01-101' },
    });
    expect(screen.getByText('山田 太郎')).toBeTruthy();
    expect(screen.getByText(/見込み: 300 円（1 晩/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '予約する' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        parking: '来客-1',
        start: '2026-12-20T17:00',
        end: '2026-12-20T19:00',
        property: '01-101',
        reserver: '01101yamada',
        proxy: false,
        amount: 300,
        payment: '未収',
      })
    );
    expect(onDone.mock.calls[0][0]).toContain('予約番号 77');
  });

  it('所有中の組合員がいない住戸では、予約者が入らないことを知らせる', () => {
    renderCreate();
    fireEvent.change(screen.getByLabelText('号棟'), {
      target: { value: '01' },
    });
    fireEvent.change(screen.getByLabelText('部屋'), {
      target: { value: '01-102' },
    });
    expect(screen.getByText('所有中の組合員がいません')).toBeTruthy();
  });

  it('外部の人の予約では、事務局長のログイン名を予約者にし、この端末に覚える', async () => {
    createMock.mockResolvedValue({ id: '78', amount: 300 });
    renderCreate();
    fireEvent.click(screen.getByLabelText('外部の人（事務局長が代理）'));
    fireEvent.change(screen.getByLabelText(/事務局長の kintone ログイン名/), {
      target: { value: 'jimukyokucho' },
    });
    fireEvent.change(screen.getByLabelText('外部の人の氏名（必須）'), {
      target: { value: '外部 一郎' },
    });
    fireEvent.click(screen.getByRole('button', { name: '予約する' }));
    await waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock.mock.calls[0][0]).toMatchObject({
      proxy: true,
      property: '',
      reserver: 'jimukyokucho',
      guestName: '外部 一郎',
    });
    expect(window.localStorage.getItem('office.parking.proxyReserver')).toBe(
      'jimukyokucho'
    );
  });

  it('料金を手で直せば、その料金で送る。見込みに戻すこともできる', async () => {
    createMock.mockResolvedValue({ id: '79', amount: 0 });
    renderCreate();
    fireEvent.change(screen.getByLabelText('料金（円）'), {
      target: { value: '0' },
    });
    expect(screen.getByRole('button', { name: '見込みに戻す' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '予約する' }));
    await waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock.mock.calls[0][0].amount).toBe(0);
  });

  it('Worker が断れば、その理由を出す', async () => {
    createMock.mockRejectedValue(
      new OfficeInputError(['来客-1 は、その時間にほかの予約があります'])
    );
    renderCreate();
    fireEvent.click(screen.getByRole('button', { name: '予約する' }));
    expect(
      await screen.findByText('来客-1 は、その時間にほかの予約があります')
    ).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('予約の変更・取り消し', () => {
  function renderEdit() {
    render(
      <ParkingReservationForm
        target={{ mode: 'edit', reservation: existing }}
        spaces={spaces}
        units={units}
        onDone={onDone}
        onClose={() => {}}
      />
    );
  }

  it('受領済みにすると、版と今の料金を付けて送る', async () => {
    updateMock.mockResolvedValue({ id: '9', revision: '5', amount: 300 });
    renderEdit();
    fireEvent.click(screen.getByLabelText('受領済み'));
    fireEvent.click(screen.getByRole('button', { name: '変更を保存する' }));
    await waitFor(() => expect(updateMock).toHaveBeenCalled());
    expect(updateMock).toHaveBeenCalledWith(
      '9',
      expect.objectContaining({
        revision: '4',
        payment: '受領済み',
        amount: 300,
        reserver: '01101yamada',
      })
    );
  });

  it('取り消しは 2 回押して確かめる', async () => {
    cancelMock.mockResolvedValue(undefined);
    renderEdit();
    fireEvent.click(screen.getByRole('button', { name: '予約を取り消す' }));
    expect(cancelMock).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'もう一度押すと取り消します' })
    );
    await waitFor(() => expect(cancelMock).toHaveBeenCalledWith('9'));
    expect(onDone.mock.calls[0][0]).toContain('取り消しました');
  });
});
