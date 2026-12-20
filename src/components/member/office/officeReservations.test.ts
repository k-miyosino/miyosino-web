/**
 * 来客用・臨時駐車場の予約の画面の計算（officeReservations.ts）: 料金の見込み・表の帯・予約できる日
 */

import { describe, expect, it } from 'vitest';
import { ParkingReservation, ParkingSpace } from '@/types/office';
import {
  addDays,
  addMonths,
  atHour,
  closedReason,
  countNights,
  daySegments,
  daySummary,
  defaultEnd,
  estimateFee,
  formatPeriodRange,
  formatSpan,
  isHourFree,
  monthCalendarDays,
  periodLabel,
  reservationToInput,
  spacesInSection,
  todayJst,
  weekday,
} from './officeReservations';

function space(patch: Partial<ParkingSpace> = {}): ParkingSpace {
  return {
    id: '1',
    code: '来客-1',
    section: '広場',
    number: '1',
    name: '来客-1',
    usage: '来客用',
    availability: '使用可',
    pricePerNight: 300,
    periods: [],
    ...patch,
  };
}

function reservation(
  id: string,
  start: string,
  end: string,
  patch: Partial<ParkingReservation> = {}
): ParkingReservation {
  return {
    id,
    revision: '1',
    parking: '来客-1',
    section: '広場',
    parkingName: '来客-1',
    usage: '来客用',
    start,
    end,
    property: '01-101',
    reserver: '01101yamada',
    reserverName: '山田 太郎',
    proxy: false,
    guestName: '',
    carNumber: '',
    amount: 300,
    payment: '未収',
    paidOn: '',
    status: '予約中',
    clerk: 'clerk-a',
    note: '',
    ...patch,
  };
}

describe('時刻の計算', () => {
  it('日付と時から日時を作り、24 時は翌日の 0 時にする', () => {
    expect(atHour('2026-12-31', 17)).toBe('2026-12-31T17:00');
    expect(atHour('2026-12-31', 24)).toBe('2027-01-01T00:00');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('今日は日本時間で数える（UTC の 15 時は翌日）', () => {
    expect(todayJst(new Date('2026-12-19T14:59:00Z'))).toBe('2026-12-19');
    expect(todayJst(new Date('2026-12-19T15:00:00Z'))).toBe('2026-12-20');
  });
});

describe('料金の見込み（Worker と同じルール）', () => {
  it('午後 6 時〜翌午前 9 時に 1 時間でもかかれば 1 晩', () => {
    expect(countNights('2026-12-20T13:00', '2026-12-20T17:00')).toBe(0);
    expect(countNights('2026-12-20T17:00', '2026-12-20T19:00')).toBe(1);
    expect(countNights('2026-12-20T08:00', '2026-12-20T10:00')).toBe(1);
    expect(countNights('2026-12-20T20:00', '2026-12-21T20:00')).toBe(2);
    expect(estimateFee('2026-12-20T20:00', '2026-12-21T20:00', 300)).toBe(600);
    expect(estimateFee('2026-12-20T20:00', '2026-12-21T20:00', 0)).toBe(0);
  });
});

describe('予約できる日', () => {
  it('来客用で期間がなければいつでも。使用停止ならできない', () => {
    expect(closedReason(space(), '2026-12-20')).toBeNull();
    expect(
      closedReason(space({ availability: '使用停止' }), '2026-12-20')
    ).toBe('使用停止');
  });

  it('臨時は期間の日だけ（両端を含む）', () => {
    const plaza = space({
      usage: '臨時',
      periods: [{ label: '年末年始', start: '2026-12-29', end: '2027-01-03' }],
    });
    expect(closedReason(plaza, '2026-12-29')).toBeNull();
    expect(closedReason(plaza, '2027-01-03')).toBeNull();
    expect(closedReason(plaza, '2026-12-28')).toBe('予約できる期間の外');
    expect(closedReason(space({ usage: '臨時' }), '2026-12-29')).toBe(
      '予約できる期間の外'
    );
  });

  it('終了日が空の期間は、開始日からずっと（終わり未定）', () => {
    const openEnded = space({
      periods: [{ label: '契約が空いた', start: '2027-01-01', end: '' }],
    });
    expect(closedReason(openEnded, '2026-12-31')).toBe('予約できる期間の外');
    expect(closedReason(openEnded, '2027-01-01')).toBeNull();
    expect(closedReason(openEnded, '2030-06-01')).toBeNull();
  });
});

describe('有効期間の表示', () => {
  it('同じ年なら月/日、違えば年も付ける。終了日が空なら終わり未定', () => {
    expect(
      formatPeriodRange(
        { label: '', start: '2026-11-01', end: '2026-11-30' },
        '2026-11-15'
      )
    ).toBe('11/1〜11/30');
    expect(
      formatPeriodRange(
        { label: '', start: '2026-12-29', end: '2027-01-03' },
        '2026-12-30'
      )
    ).toBe('12/29〜2027/1/3');
    expect(
      formatPeriodRange(
        { label: '', start: '2026-11-01', end: '' },
        '2026-11-15'
      )
    ).toBe('11/1〜終わり未定');
  });

  it('表に出すのは、その日を含む期間、なければ次の期間、なければ最後の期間', () => {
    const periods = [
      { label: '夏', start: '2026-08-13', end: '2026-08-16' },
      { label: '冬', start: '2026-12-29', end: '2027-01-03' },
    ];
    expect(periodLabel(space({ periods }), '2026-08-14')).toBe(
      '期間 8/13〜8/16'
    );
    expect(periodLabel(space({ periods }), '2026-10-01')).toBe(
      '期間 12/29〜2027/1/3'
    );
    expect(periodLabel(space({ periods }), '2027-02-01')).toBe(
      '期間 2026/12/29〜1/3'
    );
    expect(periodLabel(space(), '2026-10-01')).toBe('');
  });
});

describe('表の帯', () => {
  const list = [
    reservation('1', '2026-12-20T10:00', '2026-12-20T12:00'),
    reservation('2', '2026-12-19T20:00', '2026-12-20T08:00'),
    reservation('3', '2026-12-20T22:00', '2026-12-21T09:00'),
    reservation('4', '2026-12-20T14:00', '2026-12-20T16:00', {
      status: '取り消し',
    }),
    reservation('5', '2026-12-20T14:00', '2026-12-20T16:00', {
      parking: '来客-2',
    }),
  ];

  it('その日の中に切り、取り消し・ほかの駐車場は除いて時間の順に並べる', () => {
    const segments = daySegments(list, '来客-1', '2026-12-20');
    expect(
      segments.map((s) => [
        s.reservation.id,
        s.startHour,
        s.endHour,
        s.continuesFromBefore,
        s.continuesAfter,
      ])
    ).toEqual([
      ['2', 0, 8, true, false],
      ['1', 10, 12, false, false],
      ['3', 22, 24, false, true],
    ]);
  });

  it('空いている時と、押したときの終了の初めの値（2 時間後。次の予約より後にはしない）', () => {
    const segments = daySegments(list, '来客-1', '2026-12-20');
    expect(isHourFree(segments, 7)).toBe(false);
    expect(isHourFree(segments, 8)).toBe(true);
    expect(isHourFree(segments, 12)).toBe(true);
    expect(defaultEnd('2026-12-20', 9, segments)).toBe('2026-12-20T10:00');
    expect(defaultEnd('2026-12-20', 14, segments)).toBe('2026-12-20T16:00');
    expect(defaultEnd('2026-12-20', 23, [])).toBe('2026-12-21T00:00');
  });
});

describe('表示と入力', () => {
  it('予約の時間を、同じ日なら終わりの時刻だけで出す', () => {
    expect(formatSpan('2026-12-20T17:00', '2026-12-20T19:00')).toBe(
      '12/20 17:00〜19:00'
    );
    expect(formatSpan('2026-12-20T20:00', '2026-12-21T10:00')).toBe(
      '12/20 20:00〜12/21 10:00'
    );
  });

  it('予約を変更の入力にする（版を付ける）', () => {
    const input = reservationToInput(
      reservation('1', '2026-12-20T10:00', '2026-12-20T12:00', {
        payment: '受領済み',
        paidOn: '2026-12-20',
      })
    );
    expect(input).toMatchObject({
      parking: '来客-1',
      reserver: '01101yamada',
      amount: 300,
      payment: '受領済み',
      paidOn: '2026-12-20',
      revision: '1',
    });
  });

  it('区画を選べばその区画の駐車場だけ', () => {
    const spaces = [space(), space({ code: 'A-A', section: 'A' })];
    expect(spacesInSection(spaces, null)).toHaveLength(2);
    expect(spacesInSection(spaces, 'A').map((s) => s.code)).toEqual(['A-A']);
  });
});

describe('月のカレンダー', () => {
  it('addMonths は年をまたぐ', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-05', 12)).toBe('2027-05');
  });

  it('日曜始まりで、1 日の週から末日の週まで並べる', () => {
    // 2026-12-01 は火曜、12-31 は木曜
    const days = monthCalendarDays('2026-12');
    expect(days[0]).toBe('2026-11-29');
    expect(days.at(-1)).toBe('2027-01-02');
    expect(days).toHaveLength(35);
    expect(weekday(days[0])).toBe(0);
  });

  it('6 週になる月もある', () => {
    // 2026-08-01 は土曜、08-31 は月曜
    const days = monthCalendarDays('2026-08');
    expect(days[0]).toBe('2026-07-26');
    expect(days).toHaveLength(42);
  });

  it('daySummary は予約の数・予約できる台数・空きの台数を数える', () => {
    const spaces = [
      space({ code: 'A' }),
      space({ code: 'B' }),
      space({ code: 'C', availability: '使用停止' }),
      space({
        code: 'D',
        usage: '臨時',
        periods: [
          { label: '年末年始', start: '2026-12-29', end: '2027-01-03' },
        ],
      }),
    ];
    const list = [
      reservation('1', '2026-12-20T09:00', '2026-12-20T11:00', {
        parking: 'A',
      }),
      reservation('2', '2026-12-20T13:00', '2026-12-20T15:00', {
        parking: 'A',
      }),
      reservation('3', '2026-12-19T20:00', '2026-12-20T08:00', {
        parking: 'B',
      }),
      reservation('4', '2026-12-20T10:00', '2026-12-20T12:00', {
        parking: 'B',
        status: '取り消し',
      }),
    ];
    expect(daySummary(spaces, list, '2026-12-20')).toEqual({
      reservations: 3,
      open: 2,
      free: 0,
    });
    expect(daySummary(spaces, list, '2026-12-21')).toEqual({
      reservations: 0,
      open: 2,
      free: 2,
    });
    expect(daySummary(spaces, list, '2026-12-30')).toEqual({
      reservations: 0,
      open: 3,
      free: 3,
    });
  });
});
