/** 引落の状況のことばと数（duesView.ts） */

import { describe, expect, it } from 'vitest';
import { DuesMonth } from '@/types/office';
import {
  guidelineStep,
  inManYen,
  monthsInProgress,
  paidRate,
  unpaidMonthsLabel,
} from './duesView';

const month = (
  name: string,
  overrides: Partial<DuesMonth> = {}
): DuesMonth => ({
  month: name,
  count: 10,
  billed: 100000,
  createdOn: `${name}-05`,
  hasResult: true,
  transferDate: `${name}-28`,
  paid: 100000,
  transferCount: 10,
  counterCount: 0,
  unpaidCount: 0,
  unpaid: 0,
  ...overrides,
});

describe('unpaidMonthsLabel', () => {
  it('続いていれば「〜」、とびとびなら「・」。年が違えば年を付ける', () => {
    expect(unpaidMonthsLabel(['2027-06'], '2027-07')).toBe('6月分');
    expect(
      unpaidMonthsLabel(['2027-04', '2027-05', '2027-06'], '2027-07')
    ).toBe('4月〜6月分');
    expect(unpaidMonthsLabel(['2027-02', '2027-05'], '2027-07')).toBe(
      '2月・5月分'
    );
    expect(unpaidMonthsLabel(['2026-12', '2027-01'], '2027-02')).toBe(
      '2026年12月〜1月分'
    );
  });
});

describe('monthsInProgress', () => {
  it('今月と、結果がまだの前の月を出す', () => {
    const waiting = { hasResult: false, paid: 0 };
    const months = [
      month('2027-05'),
      month('2027-06', waiting),
      month('2027-07', { ...waiting, count: 0 }),
    ];
    expect(monthsInProgress(months, '2027-07').map((m) => m.month)).toEqual([
      '2027-06',
      '2027-07',
    ]);
    expect(
      monthsInProgress([month('2027-06'), month('2027-07')], '2027-07').map(
        (m) => m.month
      )
    ).toEqual(['2027-07']);
  });
});

describe('数の出し方', () => {
  it('1 円でも足りなければ 100% にしない。請求がなければ 0%', () => {
    expect(paidRate(month('2027-06', { paid: 99999 }))).toBe(99.9);
    expect(paidRate(month('2027-06'))).toBe(100);
    expect(paidRate(month('2027-06', { billed: 0 }))).toBe(0);
  });

  it('万円の単位と、督促の目安', () => {
    expect(inManYen(12444000)).toBe('1,244');
    expect(inManYen(28500)).toBe('2.9');
    expect(guidelineStep(3)).toBe('電話・催告書');
    expect(guidelineStep(6)).toBe('法的な対応を理事会で相談');
  });
});
