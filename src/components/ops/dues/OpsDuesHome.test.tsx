// @vitest-environment jsdom
/** 引落の状況（/ops/dues/）: 今月の進み具合、未入金の一覧と絞り込み、準備がまだのとき・失敗したとき */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DuesMonth, DuesStatus } from '@/types/office';

const duesMock = vi.fn();
vi.mock('@/repositories/office/officeRepository', () => ({
  fetchOfficeDues: () => duesMock(),
  officeLoadErrorMessage: (_: unknown, fallback: string) => fallback,
}));

import OpsDuesHome from './OpsDuesHome';

afterEach(cleanup);

const june: DuesMonth = {
  month: '2027-06',
  count: 500,
  billed: 1000000,
  createdOn: '2027-06-05',
  hasResult: true,
  transferDate: '2027-06-30',
  paid: 940000,
  transferCount: 496,
  counterCount: 1,
  unpaidCount: 3,
  unpaid: 60000,
};
const july: DuesMonth = {
  ...june,
  month: '2027-07',
  createdOn: '2027-07-05',
  hasResult: false,
  transferDate: null,
  paid: 0,
  transferCount: 0,
  counterCount: 0,
  unpaidCount: 500,
  unpaid: 1000000,
};
const unit = (propertyName: string, months: string[], result = '資金不足') => ({
  key: propertyName,
  propertyName,
  member: `${propertyName}見本`,
  fullName: '',
  months,
  amount: 20000 * months.length,
  result,
});
const status: DuesStatus = {
  available: true,
  currentMonth: '2027-07',
  months: [june, july],
  unpaid: [
    unit('03-201', ['2027-04', '2027-05', '2027-06']),
    unit('01-402', ['2027-06'], ''),
  ],
  trend: [{ month: '2027-06', one: 1, two: 0, threeOrMore: 1 }],
};

describe('OpsDuesHome', () => {
  it('今月の請求は済み、引落は結果待ちと出し、前の月の入金額を出す', async () => {
    duesMock.mockResolvedValue(status);
    render(<OpsDuesHome />);
    expect(await screen.findByText('今月（2027年7月分）')).toBeTruthy();
    expect(screen.getByText('請求データを作りました')).toBeTruthy();
    expect(screen.getByText('引落の結果を待っています')).toBeTruthy();
    expect(screen.getByText('2027年6月分の入金')).toBeTruthy();
    expect(screen.getByText('940,000円')).toBeTruthy();
  });

  it('今月の請求データがまだなら、そう出す', async () => {
    duesMock.mockResolvedValue({
      ...status,
      months: [june, { ...july, count: 0, billed: 0, createdOn: null }],
    });
    render(<OpsDuesHome />);
    expect(
      await screen.findByText('請求データは、まだありません')
    ).toBeTruthy();
  });

  it('未入金の住戸を並べ、月数で絞り込める', async () => {
    duesMock.mockResolvedValue(status);
    render(<OpsDuesHome />);
    fireEvent.click(
      await screen.findByRole('button', { name: '未入金（2戸）' })
    );
    expect(screen.getByText('3号棟 201号室')).toBeTruthy();
    expect(screen.getByText('4月〜6月分')).toBeTruthy();
    expect(screen.getByText('振替の記録なし')).toBeTruthy();
    expect(screen.getByText(/7月分は結果待ち/)).toBeTruthy();

    const filter = within(
      screen.getByRole('group', { name: '未入金の月数で絞り込む' })
    );
    fireEvent.click(filter.getByRole('button', { name: /3か月分以上/ }));
    expect(screen.queryByText('1号棟 402号室')).toBeNull();
    expect(screen.getByText('3号棟 201号室')).toBeTruthy();
    fireEvent.click(filter.getByRole('button', { name: /2か月分/ }));
    expect(screen.getByText('この月数の住戸はありません')).toBeTruthy();
  });

  it('設定がまだのときと、読めなかったときは、案内を出す', async () => {
    duesMock.mockResolvedValueOnce({ available: false });
    render(<OpsDuesHome />);
    expect(await screen.findByText(/準備がまだできていません/)).toBeTruthy();
    cleanup();
    duesMock.mockRejectedValueOnce(new Error('500'));
    render(<OpsDuesHome />);
    expect(
      await screen.findByText(/引落の状況を読み込めませんでした/)
    ).toBeTruthy();
  });
});
