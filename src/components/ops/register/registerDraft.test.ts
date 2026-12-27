/** 回覧板・会議情報の登録画面の計算: 前回からの候補・断る理由・議事録を待つ会議 */

import { describe, expect, it } from 'vitest';
import { KohoCircular, KohoMeeting } from '@/types/koho';
import {
  AUDIO_TYPES,
  DOCUMENT_TYPES,
  EMPTY_MEETING,
  MAX_FILE_BYTES,
  circularErrors,
  eventChoices,
  fileProblem,
  meetingErrors,
  meetingsWaitingFiles,
  proposeMeeting,
  sizeLabel,
  suggestCircularTitle,
} from './registerDraft';

const file = (name: string, size = 10) => {
  const made = new File(['x'], name);
  Object.defineProperty(made, 'size', { value: size });
  return made;
};
const circular = (title: string, date: string): KohoCircular => ({
  id: title,
  title,
  date,
  category: '回覧板',
  distributor: '事務局',
});
const meeting = (overrides: Partial<KohoMeeting> = {}): KohoMeeting => ({
  id: '1',
  title: '2026年12月度　街区班長会議（管理組合）',
  category: '管理組合',
  start: '2026-12-13T11:00',
  venue: '集会所ホール',
  hasAudio: true,
  hasMinutes: false,
  noAudio: false,
  noMinutes: false,
  ...overrides,
});

describe('fileProblem', () => {
  it('種類と大きさを確かめる', () => {
    expect(fileProblem(file('議事録.PDF'), DOCUMENT_TYPES)).toBeNull();
    expect(fileProblem(file('a.exe'), DOCUMENT_TYPES)).toMatch(/種類/);
    expect(fileProblem(file('a.mp3', MAX_FILE_BYTES), AUDIO_TYPES)).toBeNull();
    expect(fileProblem(file('a.mp3', MAX_FILE_BYTES + 1), AUDIO_TYPES)).toMatch(
      /大きすぎます/
    );
    expect(fileProblem(file('a.pdf', 0), DOCUMENT_TYPES)).toMatch(/空/);
    expect(sizeLabel(12_340_000)).toBe('12.3 MB');
  });
});

describe('suggestCircularTitle', () => {
  it('前回の題名の年と月を、今回に直す', () => {
    expect(
      suggestCircularTitle(
        [circular('回覧板　令和8年12月', '2026-12-01')],
        '回覧板',
        '2027-01-05'
      )
    ).toBe('回覧板　令和9年1月');
  });

  it('月の前に配る「1月号」は、前回と同じだけずらす', () => {
    expect(
      suggestCircularTitle(
        [circular('管理だより2027年1月号', '2026-12-28')],
        '回覧板',
        '2027-01-28'
      )
    ).toBe('管理だより2027年2月号');
  });

  it('同じ題名になるときと、前回がないときは出さない', () => {
    const items = [circular('ごみの出し方', '2026-12-01')];
    expect(suggestCircularTitle(items, '回覧板', '2027-01-05')).toBeNull();
    expect(suggestCircularTitle(items, 'その他', '2027-01-05')).toBeNull();
  });
});

describe('circularErrors', () => {
  it('同じ題名は断る', () => {
    const data = {
      circulars: [circular('回覧板1月', '2027-01-01')],
      categories: ['回覧板'],
    };
    const draft = {
      title: ' 回覧板1月 ',
      date: '2027-01-05',
      category: '回覧板',
      distributor: '事務局',
      file: file('a.pdf'),
    };
    expect(circularErrors(draft, data)).toHaveLength(1);
    expect(circularErrors({ ...draft, title: '回覧板2月' }, data)).toEqual([]);
  });
});

describe('会議情報', () => {
  const events = [
    {
      title: '令和9年1月度　街区班長会議',
      start: '2027-01-10T10:00',
      venue: '集会所',
    },
  ];

  it('予定とカテゴリから、前回にならった候補を作る', () => {
    expect(
      proposeMeeting(events[0].title, '管理組合', {
        events,
        meetings: [meeting()],
      })
    ).toEqual({
      title: '2027年1月度　街区班長会議（管理組合）',
      date: '2027-01-10',
      time: '11:00',
      venue: '集会所ホール',
      publishDate: '2027-01-10',
    });
  });

  it('前回がなければ、予定の内容を入れる', () => {
    expect(
      proposeMeeting(events[0].title, '自治会', { events, meetings: [] })
    ).toMatchObject({
      title: events[0].title,
      time: '10:00',
      venue: '集会所',
    });
  });

  it('同じカテゴリの同じ会議名は断る', () => {
    const draft = {
      ...EMPTY_MEETING,
      event: 'x',
      category: '管理組合',
      title: meeting().title,
      date: '2026-12-13',
      time: '11:00',
      venue: '集会所ホール',
      publishDate: '2026-12-13',
    };
    const data = { meetings: [meeting()] };
    expect(meetingErrors(draft, data)).toHaveLength(1);
    expect(meetingErrors({ ...draft, category: '自治会' }, data)).toEqual([]);
  });

  it('予定は 1 年前から 60 日先まで。議事録を待つのは 120 日以内の会議', () => {
    const at = (start: string) => ({ title: start, start, venue: '' });
    expect(
      eventChoices(
        [
          at('2027-04-01T10:00'),
          at('2027-02-01T10:00'),
          at('2025-12-01T10:00'),
        ],
        '2027-01-05'
      ).map(({ start }) => start)
    ).toEqual(['2027-02-01T10:00']);
    expect(
      meetingsWaitingFiles(
        [
          meeting({ id: 'future', start: '2027-01-10T10:00' }),
          meeting({ id: 'waiting' }),
          meeting({ id: 'done', hasMinutes: true }),
          meeting({ id: 'none', noMinutes: true }),
          meeting({ id: 'old', start: '2026-06-01T10:00' }),
        ],
        '2027-01-05'
      ).map(({ id }) => id)
    ).toEqual(['waiting']);
  });
});
