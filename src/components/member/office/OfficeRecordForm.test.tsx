// @vitest-environment jsdom
/**
 * 所有状況・駐車場の契約の登録・更新の画面（OfficeRecordForm）: 入力 → 確かめる → 反映 の流れと、送る内容。
 * office Worker への通信は差し替える
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfficeUnitDetail } from '@/types/office';

const previewMock = vi.fn();
const applyMock = vi.fn();

vi.mock('@/repositories/office/officeRepository', () => {
  class OfficeInputError extends Error {
    constructor(readonly messages: string[]) {
      super(messages.join(' / '));
    }
  }
  return {
    OfficeInputError,
    previewOfficeRecord: (input: unknown) => previewMock(input),
    applyOfficeRecord: (input: unknown) => applyMock(input),
  };
});

import OfficeRecordForm from './OfficeRecordForm';
import { OfficeInputError } from '@/repositories/office/officeRepository';

const parking = {
  id: '7',
  member: '01-101山田',
  propertyName: '01-101',
  userCode: 'u1',
  startDate: '2020-04-01',
  endDate: null,
  fee: 3000,
  status: '有効',
  current: true,
};

const detail: OfficeUnitDetail = {
  date: '2026-12-06',
  unit: {
    id: '1',
    name: '01-101',
    building: '1',
    room: '101',
    managementFee: 9000,
    repairReserveFee: 6000,
  },
  ownerships: [
    {
      id: '10',
      member: '01-101山田',
      userCode: 'u1',
      startDate: '2010-04-01',
      endDate: null,
      status: '所有中',
      managementFee: 9000,
      repairReserveFee: 6000,
      current: true,
    },
  ],
  parkings: [parking],
};

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

beforeEach(() => {
  previewMock.mockResolvedValue({
    summary: ['01-101山田 様の駐車場の契約を登録します'],
    warnings: [],
    notices: ['会計担当へ: 2027年1月分から請求に入ります'],
    proration: null,
  });
  applyMock.mockResolvedValue({ logId: '42', duplicate: false });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('OfficeRecordForm', () => {
  it('駐車場の登録: 来月と、いちばん新しい契約の月額が初めから入り、確かめてから反映する', async () => {
    const onClose = vi.fn();
    render(
      <OfficeRecordForm
        mode={{ type: '駐車場の登録' }}
        detail={detail}
        onClose={onClose}
      />
    );
    expect(screen.getByText('山田 様')).toBeTruthy();
    click('確かめる →');
    await screen.findByText('01-101山田 様の駐車場の契約を登録します');
    expect(previewMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: '駐車場の登録',
        propertyName: '01-101',
        startMonth: '2027-01',
        fee: 3000,
      })
    );

    click('台帳に反映する');
    await screen.findByText('台帳に反映しました');
    // 確かめたときと同じ送信キーで反映する（二重に反映されない）
    expect(applyMock.mock.calls[0][0].submitKey).toBe(
      previewMock.mock.calls[0][0].submitKey
    );
    expect(
      screen.getByText('会計担当へ: 2027年1月分から請求に入ります')
    ).toBeTruthy();
    click('住戸の画面に戻る');
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it('月額が数字でなければ、Worker に送らずに知らせる', () => {
    render(
      <OfficeRecordForm
        mode={{ type: '駐車場の変更', parking }}
        detail={detail}
        onClose={() => {}}
      />
    );
    fireEvent.change(screen.getByLabelText('月額（円）'), {
      target: { value: '三千' },
    });
    click('確かめる →');
    expect(screen.getByRole('alert').textContent).toContain('月額');
    expect(previewMock).not.toHaveBeenCalled();
  });

  it('駐車場の終了: 選んだ月を送る。Worker の断りのことばをそのまま出す', async () => {
    previewMock.mockRejectedValue(
      new OfficeInputError(['この契約は、もうその月で終わることになっています'])
    );
    render(
      <OfficeRecordForm
        mode={{ type: '駐車場の終了', parking }}
        detail={detail}
        onClose={() => {}}
      />
    );
    fireEvent.change(screen.getByLabelText('何月分まで'), {
      target: { value: '2027-03' },
    });
    click('確かめる →');
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'もうその月で終わる'
      )
    );
    expect(previewMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: '駐車場の終了',
        parkingId: '7',
        endMonth: '2027-03',
      })
    );
  });

  it('所有期間の変更: 入力を変えたら、前の確認は消える。「やめる」は反映せずに戻る', async () => {
    const onClose = vi.fn();
    render(
      <OfficeRecordForm
        mode={{ type: '所有期間の変更', ownership: detail.ownerships[0] }}
        detail={detail}
        onClose={onClose}
      />
    );
    fireEvent.change(screen.getByLabelText('終了日'), {
      target: { value: '2026-12-31' },
    });
    click('確かめる →');
    await screen.findByText('台帳がこう変わります（確認）');
    expect(previewMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: '所有期間の変更',
        ownershipId: '10',
        startDate: '2010-04-01',
        endDate: '2026-12-31',
      })
    );
    click('終了日を消す（所有が続く）');
    expect(screen.queryByText('台帳がこう変わります（確認）')).toBeNull();
    click('やめる');
    expect(onClose).toHaveBeenCalledWith(false);
    expect(applyMock).not.toHaveBeenCalled();
  });
});
