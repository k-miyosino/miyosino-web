/**
 * ダッシュボードの「発信の状況」の行（publishStatus.ts）
 */

import { describe, expect, it } from 'vitest';
import { Announcement } from '@/components/member/data';
import { Circular } from '@/types/circulars';
import { Meeting } from '@/types/minutes';
import { announcementRows, circularRows, meetingRows } from './publishStatus';

describe('発信の状況の行', () => {
  it('お知らせは新しい順に 5 件まで', () => {
    const items = [1, 7, 3, 4, 5, 6].map(
      (day) =>
        ({
          id: String(day),
          title: `${day}日`,
          importance: 1,
          date: new Date(`2026-12-0${day}`),
        }) as Announcement
    );
    const rows = announcementRows(items);
    expect(rows.map((r) => r.id)).toEqual(['7', '6', '5', '4', '3']);
    expect(rows[0]).toMatchObject({ date: '2026/12/7', note: '必須' });
  });

  it('配布資料は、ファイルがないものを目立たせる', () => {
    const base = { distributionDate: '2026-12-01', category: 'ニュース' };
    const rows = circularRows([
      { ...base, id: 'a', title: 'あり', file: { url: '' } },
      { ...base, id: 'b', title: 'なし' },
    ] as Circular[]);
    expect(rows.map((r) => [r.note, r.pending])).toEqual([
      ['ニュース', false],
      ['ファイルがありません', true],
    ]);
  });

  it('会議は開いたものだけ。議事録がまだなら目立たせ、日付は日本時間で出す', () => {
    const meeting = (id: string, start: string, extra = {}) =>
      ({ id, title: id, StartDateTime: start, ...extra }) as Meeting;
    const rows = meetingRows(
      [
        meeting('先', '2027-01-10T01:00:00Z'),
        meeting('済', '2026-12-01T01:00:00Z', { minutes: { fileKey: 'k' } }),
        meeting('録音', '2026-12-19T16:00:00Z', { audios: [{ fileKey: 'k' }] }),
      ],
      new Date('2026-12-27T00:00:00Z')
    );
    expect(rows).toEqual([
      {
        id: '録音',
        date: '2026/12/20',
        title: '録音',
        note: '議事録はまだ（録音あり）',
        pending: true,
      },
      {
        id: '済',
        date: '2026/12/1',
        title: '済',
        note: '議事録あり',
        pending: false,
      },
    ]);
  });
});
