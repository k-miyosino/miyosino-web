// @vitest-environment jsdom
/**
 * 駐車場の切り替え（ParkingUsageSwitch。OFFICE.md 0-9-1-2）: 区画と番号で選ぶと状態と予約が出ること、
 * 来客用にする・来客用を終えるで送る内容、断られたときの理由。office Worker への通信は差し替える
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ParkingUsageDetail,
  ParkingUsageList,
  ParkingUsageSpace,
} from '@/types/office';

const listMock = vi.fn();
const detailMock = vi.fn();
const switchMock = vi.fn();

vi.mock('@/repositories/office/officeRepository', () => {
  class OfficeInputError extends Error {
    constructor(readonly messages: string[]) {
      super(messages.join(' / '));
    }
  }
  return {
    OfficeInputError,
    officeLoadErrorMessage: (_e: unknown, fallback: string) => fallback,
    fetchParkingUsageSpaces: () => listMock(),
    fetchParkingUsageDetail: (id: string) => detailMock(id),
    switchParkingUsage: (id: string, input: unknown) => switchMock(id, input),
  };
});

import ParkingUsageSwitch from './ParkingUsageSwitch';
import { OfficeInputError } from '@/repositories/office/officeRepository';

const TODAY = '2026-10-20';

const contract: ParkingUsageSpace = {
  id: '7',
  revision: '3',
  code: 'B-7',
  section: 'B',
  number: '7',
  name: 'B-7',
  usage: '契約',
  availability: '使用可',
  periods: [],
  mode: 'start',
  current: null,
  reason: '',
};

const visiting: ParkingUsageSpace = {
  ...contract,
  id: '8',
  code: 'B-8',
  number: '8',
  name: 'B-8',
  usage: '来客用',
  periods: [{ label: '契約の空き', start: '2026-10-01', end: '' }],
  mode: 'end',
  current: { label: '契約の空き', start: '2026-10-01', end: '' },
};

const list: ParkingUsageList = {
  date: TODAY,
  sections: [
    { section: 'A', order: 1, map: null, note: '' },
    { section: 'B', order: 2, map: null, note: '' },
  ],
  spaces: [contract, visiting],
};

function detailOf(space: ParkingUsageSpace): ParkingUsageDetail {
  return { date: TODAY, space: { ...space, note: '' }, reservations: [] };
}

async function pick(name: string | RegExp) {
  render(<ParkingUsageSwitch />);
  fireEvent.click(await screen.findByRole('button', { name: 'B' }));
  fireEvent.click(screen.getByRole('button', { name }));
}

beforeEach(() => {
  listMock.mockResolvedValue(list);
  detailMock.mockImplementation((id: string) =>
    Promise.resolve(detailOf(id === '8' ? visiting : contract))
  );
  switchMock.mockResolvedValue({ id: '7', revision: '4', usage: '来客用' });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('駐車場の切り替え', () => {
  it('番号のボタンに、来客用の期間が出る。駐車場のない区画（A）は出さない', async () => {
    render(<ParkingUsageSwitch />);
    fireEvent.click(await screen.findByRole('button', { name: 'B' }));
    expect(screen.queryByRole('button', { name: 'A' })).toBeNull();
    expect(screen.getByRole('button', { name: '7' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '8 来客用 10/1〜終わり未定' })
    ).toBeTruthy();
  });

  it('契約の駐車場を来客用にする（はじめは終わり未定）', async () => {
    const onChanged = vi.fn();
    render(<ParkingUsageSwitch onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole('button', { name: 'B' }));
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    fireEvent.change(await screen.findByLabelText('来客用にする最初の日'), {
      target: { value: '2026-11-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: '来客用にする' }));
    await waitFor(() =>
      expect(switchMock).toHaveBeenCalledWith('7', {
        action: 'start',
        start: '2026-11-01',
        end: '',
        revision: '3',
      })
    );
    expect(
      await screen.findByText('B-7 を来客用にしました（11/1〜終わり未定）。')
    ).toBeTruthy();
    expect(onChanged).toHaveBeenCalled();
  });

  it('最後の日を決めて来客用にする', async () => {
    await pick('7');
    fireEvent.change(await screen.findByLabelText('来客用にする最初の日'), {
      target: { value: '2026-11-01' },
    });
    fireEvent.click(screen.getByLabelText('終わりは未定'));
    fireEvent.change(screen.getByLabelText('来客用の最後の日'), {
      target: { value: '2026-11-30' },
    });
    fireEvent.click(screen.getByRole('button', { name: '来客用にする' }));
    await waitFor(() =>
      expect(switchMock).toHaveBeenCalledWith('7', {
        action: 'start',
        start: '2026-11-01',
        end: '2026-11-30',
        revision: '3',
      })
    );
  });

  it('来客用を終える。予約が残っていれば Worker の理由を出す', async () => {
    switchMock.mockRejectedValue(
      new OfficeInputError(['最後の日より後に予約が残っています: 予約番号 90'])
    );
    await pick(/^8 /);
    expect(
      await screen.findByText(/いまの来客用の期間は 10\/1〜終わり未定/)
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('来客用の最後の日'), {
      target: { value: '2026-11-30' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'この日で来客用を終える' })
    );
    await waitFor(() =>
      expect(switchMock).toHaveBeenCalledWith('8', {
        action: 'end',
        lastDay: '2026-11-30',
        revision: '3',
      })
    );
    expect((await screen.findByRole('alert')).textContent).toContain(
      '予約番号 90'
    );
  });

  it('いつでも予約できる来客用（有効期間なし）を、すぐに契約に戻す', async () => {
    detailMock.mockResolvedValue(
      detailOf({ ...visiting, periods: [], current: null })
    );
    switchMock.mockResolvedValue({ id: '8', revision: '4', usage: '契約' });
    await pick(/^8 /);
    expect(
      await screen.findByText(/いつでも予約できる来客用です/)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'すぐに契約に戻す' }));
    expect(await screen.findByText('B-8 を契約に戻しました。')).toBeTruthy();
    expect(switchMock).toHaveBeenCalledWith('8', {
      action: 'end',
      lastDay: '2026-10-19',
      revision: '3',
    });
  });

  it('まだ始まっていない来客用は、最初の日の前の日で取りやめる。もとからの期間には「契約に戻す」を出さない', async () => {
    const future = { label: '契約の空き', start: '2026-11-01', end: '' };
    detailMock.mockResolvedValue(
      detailOf({ ...visiting, periods: [future], current: future })
    );
    await pick(/^8 /);
    fireEvent.click(
      await screen.findByRole('button', { name: 'すぐに契約に戻す' })
    );
    await waitFor(() =>
      expect(switchMock).toHaveBeenCalledWith(
        '8',
        expect.objectContaining({ lastDay: '2026-10-31' })
      )
    );
    cleanup();
    const other = { ...future, label: '工事明け' };
    detailMock.mockResolvedValue(
      detailOf({ ...visiting, periods: [other], current: other })
    );
    await pick(/^8 /);
    await screen.findByRole('button', { name: 'この日で来客用を終える' });
    expect(screen.queryByRole('button', { name: /契約に戻す/ })).toBeNull();
  });

  it('これからの予約を出す', async () => {
    detailMock.mockResolvedValue({
      ...detailOf(visiting),
      reservations: [
        {
          id: '90',
          start: '2026-11-03T10:00',
          end: '2026-11-03T12:00',
        },
      ],
    });
    await pick(/^8 /);
    expect(
      await screen.findByText('11/3 10:00〜12:00（予約番号 90）')
    ).toBeTruthy();
  });

  it('切り替えられない駐車場は理由だけを出す', async () => {
    detailMock.mockResolvedValue(
      detailOf({
        ...contract,
        usage: '来客用',
        mode: 'none',
        reason: 'この駐車場は切り替えられません',
      })
    );
    await pick('7');
    expect(
      await screen.findByText('この駐車場は切り替えられません')
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /来客用に/ })).toBeNull();
  });
});
