// @vitest-environment jsdom
/**
 * 予定のカレンダーの計算（eventDraft.ts）: 送る日時の形、前の予定の写し方、重なりの知らせ
 */

import { describe, expect, it } from 'vitest';
import { KohoEvent } from '@/types/koho';
import {
  copyDraft,
  copySuggestions,
  draftErrors,
  draftOf,
  eventsOnDay,
  hasFormatting,
  htmlToText,
  moveStart,
  newDraft,
  overlappingEvents,
  renewTitle,
  toInput,
  whenLabel,
  withLength,
} from './eventDraft';

const event = (overrides: Partial<KohoEvent> = {}): KohoEvent => ({
  id: '1',
  revision: '1',
  title: '夏まつり2025',
  start: '2025-08-02T10:00',
  end: '2025-08-02T15:00',
  venue: '広場',
  category: '行事',
  owners: [{ code: 'jichikai', name: '自治会' }],
  description: '<div>雨天中止</div>',
  ...overrides,
});

describe('日時の形', () => {
  it('時刻あり・終日・何日か続くもの', () => {
    const draft = newDraft('2027-01-10');
    expect(toInput(draft)).toMatchObject({
      start: '2027-01-10T10:00',
      end: '2027-01-10T11:00',
    });
    expect(toInput({ ...draft, endTime: '' }).end).toBeNull();
    const allDay = { ...draft, allDay: true };
    expect(toInput(allDay)).toMatchObject({
      start: '2027-01-10T00:00',
      end: null,
    });
    expect(toInput({ ...allDay, endDate: '2027-01-12' }).end).toBe(
      '2027-01-12T00:00'
    );
  });

  it('開いてそのまま保存しても、日時も説明も変わらない', () => {
    for (const times of [
      { start: '2025-08-02T10:00', end: '2025-08-02T15:00' },
      { start: '2025-08-02T10:00', end: null },
      { start: '2025-08-02T00:00', end: null },
      { start: '2025-08-02T00:00', end: '2025-08-04T00:00' },
      { start: '2025-08-02T00:00', end: '2025-08-02T15:00' },
      { start: '2025-08-02T10:00', end: '2025-08-03T00:00' },
    ]) {
      const input = toInput(draftOf(event(times)));
      expect(input).toMatchObject(times);
      expect(input).not.toHaveProperty('description');
    }
  });

  it('始まりを動かすと、同じ長さで終わりも動く。長さからも決められる', () => {
    const draft = draftOf(event());
    expect(moveStart(draft, { startTime: '13:00' }).endTime).toBe('18:00');
    expect(moveStart(draft, { date: '2025-08-09' }).endDate).toBe('2025-08-09');
    expect(withLength({ ...draft, startTime: '23:30' }, 60)).toMatchObject({
      endDate: '2025-08-03',
      endTime: '00:30',
    });
    // 消して入れ直している途中でも壊れない
    expect(moveStart(draft, { date: '' }).date).toBe('');
    const cleared = moveStart(draft, { startTime: '' });
    expect(moveStart(cleared, { startTime: '09:00' }).endTime).toBe('15:00');
  });

  it('その日にかかる予定と、日時の書き方', () => {
    const camp = event({ start: '2025-08-01T00:00', end: '2025-08-03T00:00' });
    expect(eventsOnDay([camp], '2025-08-03')).toHaveLength(1);
    expect(eventsOnDay([camp], '2025-08-04')).toHaveLength(0);
    expect(whenLabel(event({ start: '2025-08-02T09:00' }))).toBe('9:00〜15:00');
    expect(whenLabel(camp)).toBe('8月1日（金）〜8月3日（日）');
    expect(whenLabel(event({ start: '2025-08-02T00:00', end: null }))).toBe(
      '終日'
    );
  });
});

describe('前の予定を写す', () => {
  it('名前の年と月を、新しい日に合わせる', () => {
    const next = (title: string) =>
      renewTitle(title, '2026-02-10', '2027-03-10');
    expect(next('夏まつり2026')).toBe('夏まつり2027');
    expect(next('２０２６年 総会')).toBe('２０２７年 総会');
    expect(next('2025年度 総会')).toBe('2026年度 総会');
    expect(next('令和8年2月 理事会')).toBe('令和9年3月 理事会');
    expect(next('12月の会')).toBe('12月の会');
    expect(next('第26回 運動会 1000円')).toBe('第26回 運動会 1000円');
  });

  it('続く日数・場所・主催・説明を写す', () => {
    const camp = event({ end: '2025-08-04T12:00' });
    expect(copyDraft(camp, '2026-08-01')).toMatchObject({
      title: '夏まつり2026',
      date: '2026-08-01',
      endDate: '2026-08-03',
      endTime: '12:00',
      venue: '広場',
      owners: ['jichikai'],
      description: '雨天中止',
      descriptionChanged: true,
    });
  });

  it('名前がなければ去年までの同じ時期、書けば似た名前。同じ行事は新しい 1 つだけ', () => {
    const events = [
      event({ id: '24', title: '夏まつり2024', start: '2024-08-03T10:00' }),
      event({ id: '25' }),
      event({ id: 'w', title: 'もちつき2025', start: '2025-12-20T10:00' }),
      event({ id: 'y', title: '新年会2025', start: '2025-01-04T10:00' }),
    ];
    const ids = (title: string, date: string) =>
      copySuggestions(events, title, date).map((e) => e.id);
    expect(ids('', '2026-08-01')).toEqual(['25']);
    expect(ids('もち', '2026-08-01')).toEqual(['w']);
    // 年をまたいでも、近い時期とみなす
    expect(ids('', '2026-12-25')).toEqual(['w', 'y']);
  });
});

describe('確かめ', () => {
  it('同じ名前・逆の順・kintone の必須を知らせる。自分の名前は重なりとみなさない', () => {
    const draft = draftOf(event());
    expect(draftErrors(draft, [event()], '1', [])).toEqual([]);
    expect(draftErrors(draft, [event()], null, [])[0]).toContain(
      'もうあります'
    );
    expect(
      draftErrors({ ...draft, endTime: '09:00' }, [], null, [])
    ).toHaveLength(1);
    expect(
      draftErrors({ ...draft, venue: '', owners: [] }, [], null, [
        'venue',
        'owners',
      ])
    ).toHaveLength(2);
  });

  it('同じ場所で時間が重なるものだけを出す', () => {
    const at = (startTime: string, endTime: string) =>
      overlappingEvents(
        { ...draftOf(event()), startTime, endTime },
        [event()],
        null
      ).length;
    expect(at('14:00', '16:00')).toBe(1);
    expect(at('15:00', '16:00')).toBe(0);
    expect(overlappingEvents(draftOf(event()), [event()], '1')).toEqual([]);
    expect(
      overlappingEvents(
        { ...draftOf(event()), venue: '集会所' },
        [event()],
        null
      )
    ).toEqual([]);
  });
});

describe('説明', () => {
  it('HTML を文章にし、書き直すと消える書式に気づく', () => {
    expect(
      htmlToText('<div>雨天中止</div><div><br></div><div>A &amp; B</div>')
    ).toBe('雨天中止\n\nA & B');
    expect(hasFormatting('<div>雨天中止<br></div>')).toBe(false);
    expect(hasFormatting('<b>雨天</b>')).toBe(true);
    expect(hasFormatting('<div style="color:red">雨天</div>')).toBe(true);
  });
});
