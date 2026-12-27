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
  memberLabel,
  memberName,
  personName,
  ownerName,
  parkingQueryLabel,
  parkingStateLabel,
  searchParkings,
  splitPropertyName,
  roomFloors,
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

describe('splitPropertyName', () => {
  it('物件名を号棟（先頭の 0 を除く）と部屋に分け、形が違えば空にする', () => {
    expect(splitPropertyName('01-101')).toEqual({ building: '1', room: '101' });
    expect(splitPropertyName('12-1203')).toEqual({
      building: '12',
      room: '1203',
    });
    expect(splitPropertyName('')).toEqual({ building: '', room: '' });
  });
});

describe('searchParkings', () => {
  const list = [
    { id: 'a', propertyName: '01-101', member: '01-101田中 太郎' },
    { id: 'b', propertyName: '01-205', member: '01-205 山田 花子' },
    { id: 'c', propertyName: '11-101', member: '11-101 田中 一郎' },
    { id: 'd', propertyName: '', member: '名前だけ' },
  ];
  const ids = (q: Partial<Parameters<typeof searchParkings>[1]>) =>
    searchParkings(list, { building: '', room: '', name: '', ...q }).map(
      (p) => p.id
    );

  it('条件が空ならすべて', () => {
    expect(ids({})).toEqual(['a', 'b', 'c', 'd']);
  });
  it('号棟で絞る（1 号棟に 11 号棟は入らない）', () => {
    expect(ids({ building: '1' })).toEqual(['a', 'b']);
  });
  it('部屋の番号はちょうど合うものだけ', () => {
    expect(ids({ room: '101' })).toEqual(['a', 'c']);
    expect(ids({ room: '10' })).toEqual([]);
  });
  it('氏名は一部が合えばよく、空白は無視し、物件名には合わせない', () => {
    expect(ids({ name: '田中' })).toEqual(['a', 'c']);
    expect(ids({ name: '山田　花子' })).toEqual(['b']);
    expect(ids({ name: '101' })).toEqual([]);
  });
  it('条件を重ねる', () => {
    expect(ids({ building: '11', name: '田中' })).toEqual(['c']);
  });
});

describe('parkingQueryLabel', () => {
  it('入っている条件だけをことばにする', () => {
    expect(parkingQueryLabel({ building: '', room: '', name: ' ' })).toBe('');
    expect(parkingQueryLabel({ building: '3', room: '101', name: '' })).toBe(
      '3号棟 101号室'
    );
    expect(parkingQueryLabel({ building: '3', room: '', name: '田中' })).toBe(
      '3号棟・氏名に「田中」'
    );
  });
});

describe('memberLabel', () => {
  it('組合員の表示を「号棟 号室 名前」にする', () => {
    expect(memberLabel('03-104則村')).toBe('3号棟 104号室 則村');
    expect(memberLabel('12-1203 田中 太郎')).toBe('12号棟 1203号室 田中 太郎');
    expect(memberLabel('03-104')).toBe('3号棟 104号室');
    expect(memberLabel('名前だけ')).toBe('名前だけ');
    expect(memberLabel('')).toBe('');
  });
});

describe('氏名（full_name）を優先する', () => {
  it('personName は氏名があればそれ、なければ表示から物件名を除いたもの', () => {
    expect(personName('03-104則村', '03-104', '則村 太郎')).toBe('則村 太郎');
    expect(personName('03-104則村', '03-104', ' ')).toBe('則村');
    expect(personName('03-104則村', '03-104')).toBe('則村');
  });
  it('memberLabel は氏名があれば名前に使う', () => {
    expect(memberLabel('03-104則村', '則村 太郎')).toBe(
      '3号棟 104号室 則村 太郎'
    );
    expect(memberLabel('', '則村 太郎')).toBe('則村 太郎');
  });
  it('駐車場の氏名の絞り込みは、氏名（名）でも合う', () => {
    const list = [
      {
        id: 'a',
        propertyName: '03-104',
        member: '03-104則村',
        fullName: '則村 太郎',
      },
    ];
    expect(
      searchParkings(list, { building: '', room: '', name: '太郎' })
    ).toHaveLength(1);
  });
});

describe('roomFloors', () => {
  const room = (r: string) =>
    ({
      id: r,
      name: `01-${r}`,
      building: '1',
      room: r,
      owner: null,
      ownerConflict: false,
    }) as OfficeUnit;

  it('上の行が上の階、列は下 2 桁の横の位置。ない位置は null', () => {
    const floors = roomFloors(
      ['101', '102', '103', '201', '203', '301'].map(room)
    );
    expect(floors?.map((f) => f.floor)).toEqual(['3', '2', '1']);
    expect(floors?.[1].cells.map((u) => u?.room ?? null)).toEqual([
      '201',
      null,
      '203',
    ]);
    expect(floors?.[0].cells.map((u) => u?.room ?? null)).toEqual([
      '301',
      null,
      null,
    ]);
  });

  it('4 桁の部屋番号は上 2 桁を階にする', () => {
    const floors = roomFloors(['1001', '902'].map(room));
    expect(floors?.map((f) => f.floor)).toEqual(['10', '9']);
    expect(floors?.[1].cells.map((u) => u?.room ?? null)).toEqual([
      null,
      '902',
    ]);
  });

  it('形の違う部屋番号があれば null（並べ替えない）', () => {
    expect(roomFloors(['101', '集会所'].map(room))).toBeNull();
    expect(roomFloors(['100'].map(room))).toBeNull();
    expect(roomFloors([])).toBeNull();
  });
});
