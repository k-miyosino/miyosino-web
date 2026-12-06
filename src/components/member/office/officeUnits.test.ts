/**
 * 事務員専用ページの住戸の一覧の整理（officeUnits.ts）
 */

import { describe, expect, it } from 'vitest';
import { OfficeUnit } from '@/types/office';
import {
  filterParkings,
  formatPeriod,
  formatYen,
  groupUnitsByBuilding,
  memberName,
  ownerName,
  parkingStateLabel,
} from './officeUnits';

function unit(
  name: string,
  building: string,
  owner: string | null,
  ownerConflict = false
): OfficeUnit {
  return {
    id: name,
    name,
    building,
    room: name.split('-')[1],
    owner: owner ? { display: owner, userCode: 'u', startDate: null } : null,
    ownerConflict,
  };
}

describe('groupUnitsByBuilding', () => {
  it('号棟ごとにまとめ、号棟を数字の順に並べる', () => {
    const groups = groupUnitsByBuilding([
      unit('10-101', '10', '10-101 A'),
      unit('2-101', '2', '2-101 B'),
      unit('2-102', '2', null),
    ]);
    expect(groups.map((g) => g.building)).toEqual(['2', '10']);
    expect(groups[0].units.map((u) => u.name)).toEqual(['2-101', '2-102']);
  });

  it('組合員のいない住戸と、所有が重なっている住戸を数える', () => {
    const [group] = groupUnitsByBuilding([
      unit('1-101', '1', null),
      unit('1-102', '1', '1-102 A', true),
      unit('1-103', '1', '1-103 B'),
    ]);
    expect(group.vacantCount).toBe(1);
    expect(group.conflictCount).toBe(1);
  });
});

describe('ownerName', () => {
  it('表示の先頭の物件名を除く', () => {
    expect(ownerName(unit('01-101', '1', '01-101 山田 太郎'))).toBe(
      '山田 太郎'
    );
  });

  it('物件名で始まらない表示は、そのまま返す', () => {
    expect(ownerName(unit('01-101', '1', '山田'))).toBe('山田');
  });

  it('組合員がいなければ空', () => {
    expect(ownerName(unit('01-101', '1', null))).toBe('');
  });
});

describe('memberName', () => {
  it('組合員の表示から、先頭の物件名と空白を除く（空白があってもなくても）', () => {
    expect(memberName('01-101田中 太郎', '01-101')).toBe('田中 太郎');
    expect(memberName('01-101 山田', '01-101')).toBe('山田');
  });

  it('物件名で始まらない・物件名が分からないときは、表示のまま', () => {
    expect(memberName('02-101田中', '01-101')).toBe('02-101田中');
    expect(memberName('田中', '')).toBe('田中');
  });
});

describe('formatPeriod・formatYen', () => {
  it('終了日が空なら「〜」で止める', () => {
    expect(formatPeriod('2020-04-01', null)).toBe('2020-04-01 〜');
    expect(formatPeriod('2020-04-01', '2026-03-31')).toBe(
      '2020-04-01 〜 2026-03-31'
    );
    expect(formatPeriod(null, null)).toBe('（開始日なし） 〜');
    expect(formatPeriod('2027-01-01', '2026-12-31')).toBe('（取り消したもの）');
  });

  it('金額は 3 桁ごとに区切り、空なら「—」', () => {
    expect(formatYen(12000)).toBe('12,000 円');
    expect(formatYen(0)).toBe('0 円');
    expect(formatYen(null)).toBe('—');
  });
});

describe('filterParkings', () => {
  const list = [
    { id: '1', current: true },
    { id: '2', current: false },
  ];
  it('current は今続いている契約だけ、all はすべて', () => {
    expect(filterParkings(list, 'current').map((p) => p.id)).toEqual(['1']);
    expect(filterParkings(list, 'all').map((p) => p.id)).toEqual(['1', '2']);
  });
});

describe('parkingStateLabel', () => {
  const base = { current: false, status: '有効', endDate: null };
  it('続いていれば契約中、無効なら無効、終了日を過ぎていれば終了、それ以外は開始前', () => {
    expect(parkingStateLabel({ ...base, current: true }, '2026-12-06')).toBe(
      '契約中'
    );
    expect(parkingStateLabel({ ...base, status: '無効' }, '2026-12-06')).toBe(
      '無効'
    );
    expect(
      parkingStateLabel({ ...base, endDate: '2026-12-05' }, '2026-12-06')
    ).toBe('終了');
    expect(parkingStateLabel(base, '2026-12-06')).toBe('開始前');
  });
});
