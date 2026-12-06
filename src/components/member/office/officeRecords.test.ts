/**
 * 所有状況・駐車場の契約の登録・更新の、画面で使う計算（officeRecords.ts）
 */

import { describe, expect, it } from 'vitest';
import { OfficeOwnership, OfficeParking } from '@/types/office';
import {
  canEditOwnership,
  canEditParking,
  latestFee,
  monthLabel,
  monthOptions,
  parseFeeInput,
} from './officeRecords';

const TODAY = '2026-12-06';

function parking(overrides: Partial<OfficeParking> = {}): OfficeParking {
  return {
    id: '1',
    member: '01-101山田',
    propertyName: '01-101',
    userCode: 'u',
    startDate: '2020-04-01',
    endDate: null,
    fee: 3000,
    status: '有効',
    current: true,
    ...overrides,
  };
}

function ownership(overrides: Partial<OfficeOwnership> = {}): OfficeOwnership {
  return {
    id: '1',
    member: '01-101山田',
    userCode: 'u',
    startDate: '2010-04-01',
    endDate: null,
    status: '所有中',
    managementFee: null,
    repairReserveFee: null,
    current: true,
    ...overrides,
  };
}

describe('monthOptions', () => {
  it('今月から並べ、年をまたぐ', () => {
    expect(monthOptions(TODAY, 3)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(monthLabel('2027-01')).toBe('2027年1月');
  });

  it('今の値が範囲の外（過去の月）なら先頭に足す', () => {
    expect(monthOptions(TODAY, 2, '2020-04')).toEqual([
      '2020-04',
      '2026-12',
      '2027-01',
    ]);
    expect(monthOptions(TODAY, 2, '2027-01')).toEqual(['2026-12', '2027-01']);
  });
});

describe('canEditParking・canEditOwnership', () => {
  it('続いている・今月以降に終わる契約は直せる。無効・先月までに終わった契約は直せない', () => {
    expect(canEditParking(parking(), TODAY)).toBe(true);
    expect(canEditParking(parking({ endDate: '2026-12-31' }), TODAY)).toBe(
      true
    );
    expect(canEditParking(parking({ endDate: '2026-11-30' }), TODAY)).toBe(
      false
    );
    expect(canEditParking(parking({ status: '無効' }), TODAY)).toBe(false);
  });

  it('取り消した所有の記録（終了日が開始日より前）と、先月までに終わった記録は直せない', () => {
    expect(canEditOwnership(ownership(), TODAY)).toBe(true);
    expect(canEditOwnership(ownership({ endDate: '2015-03-31' }), TODAY)).toBe(
      false
    );
    expect(
      canEditOwnership(
        ownership({ startDate: '2027-01-01', endDate: '2026-12-31' }),
        TODAY
      )
    ).toBe(false);
  });
});

describe('parseFeeInput', () => {
  it('全角の数字・カンマ・「円」を受ける', () => {
    expect(parseFeeInput('3000')).toBe(3000);
    expect(parseFeeInput('３，５００円')).toBe(3500);
    expect(parseFeeInput(' 4,500 ')).toBe(4500);
  });

  it('数でなければ null', () => {
    expect(parseFeeInput('')).toBeNull();
    expect(parseFeeInput('三千')).toBeNull();
    expect(parseFeeInput('-100')).toBeNull();
  });
});

describe('latestFee', () => {
  it('並びの先頭（新しい契約）の月額。なければ空', () => {
    expect(latestFee([parking({ fee: 3500 }), parking({ fee: 3000 })])).toBe(
      '3500'
    );
    expect(latestFee([])).toBe('');
    expect(latestFee(null)).toBe('');
  });
});
